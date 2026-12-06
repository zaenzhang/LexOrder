import { randomUUID } from "node:crypto";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import type { WorkspaceInfo } from "../../types.js";
import { projectLexorderPath, writeJson } from "../json-store.js";
import { ledgerCaseNumberKey, ledgerInternalNumberKey } from "../ledger/matters.js";
import { readMatterFacts } from "../matter/store.js";
import { MatterFactsSchema, type MatterFacts } from "../schema.js";
import { decodeOaPage, encodeOaRecord, listOaMappings, readOaMapping, readRemoteId, type OaDecodedRecord } from "./mapping.js";
import { mergeOaFacts, oaValue, putOaValue, sameOaValue } from "./merge.js";
import { requireOaRemoteId } from "./remote-id.js";
import {
  OaBindInputSchema, OaResolveInputSchema,
  type OaBindInput, type OaMapping, type OaMatterField,
  type OaResolveInput, type OaSettingsInput, type OaSyncRecord, type OaSyncResult,
} from "./schema.js";
import { getOaSettings, oaEndpoint, readOaSettings, requireOaWritable, saveOaSettings, type OaConfig, type OaSettings } from "./settings.js";
import {
  digestOaValue, oaConnectionKey, oaOperationPath, readOaHistory, readOaState, recordOaSync,
  writeOaState, type OaBinding, type OaPushJob, type OaState,
} from "./store.js";
import { OaTransportError, requestOa } from "./transport.js";

type Options = {
  config: OaConfig;
  /** Resolve the current owner's permitted case metadata roots, including managed project homes. */
  listWorkspaces: () => readonly WorkspaceInfo[] | Promise<readonly WorkspaceInfo[]>;
  onMatterChanged?: () => void;
};
type Context = { settings: OaSettings; mapping: OaMapping; key: string; state: OaState; ambiguousWorkspaceIds: Set<string> };
type PushTrigger = "manual" | "change";
type PullTrigger = "manual" | "scheduled";
const maxPullPages = 50;
const maxPullRecords = 10000;
const defaultSignal = () => new AbortController().signal;

function safeMessage(error: unknown): string {
  return error instanceof OaTransportError || (error instanceof ApiError && error.code.startsWith("lexorder_oa_"))
    ? error.message : "OA 同步未完成，请检查接口配置和案件目录后重试。";
}
function mappedFingerprint(mapping: OaMapping, facts: MatterFacts) {
  return digestOaValue(mapping.fields.filter(rule => rule.direction !== "pull").map(rule => [rule.target, oaValue(facts, rule.target)]));
}
function openConflicts(state: OaState, workspaceId?: string) {
  return state.conflicts.filter(item => item.state === "open" && (workspaceId === undefined || item.workspaceId === workspaceId));
}
function bindingFor(state: OaState, workspaceId: string): OaBinding {
  const existing = state.bindings.find(item => item.workspaceId === workspaceId);
  if (existing) return existing;
  const binding: OaBinding = { workspaceId, base: {} };
  state.bindings.push(binding);
  return binding;
}

/** One server adapter owns all manual and scheduled operations; no background timer is created here. */
export function createOaAdapter(options: Options) {
  const { config } = options;
  let operationGeneration = 0;
  let activeOperation: AbortController | undefined;
  async function context(): Promise<Context> {
    const settings = await readOaSettings(config);
    const mapping = await readOaMapping(config, settings.mappingId);
    const key = oaConnectionKey(settings, mapping);
    return { settings, mapping, key, state: await readOaState(config, key), ambiguousWorkspaceIds: new Set() };
  }
  async function serial<T>(action: (ctx: Context, operationSignal: AbortSignal) => Promise<T>, signal: AbortSignal): Promise<T> {
    const generation = operationGeneration;
    return withFileWriteLock(oaOperationPath(config), async () => {
      if (generation !== operationGeneration) throw new ApiError(409, "lexorder_oa_changed", "OA 设置正在更新，请刷新后重试。");
      signal.throwIfAborted();
      requireOaWritable(config);
      const controller = new AbortController();
      activeOperation = controller;
      try { return await action(await context(), AbortSignal.any([signal, controller.signal])); }
      finally { if (activeOperation === controller) activeOperation = undefined; }
    });
  }
  async function fresh(ctx: Context, signal: AbortSignal, direction?: "push" | "pull") {
    signal.throwIfAborted();
    requireOaWritable(config);
    const current = await readOaSettings(config);
    if (current.revision !== ctx.settings.revision) throw new ApiError(409, "lexorder_oa_changed", "OA 设置在同步期间已变化，请刷新后重试。");
    const mapping = await readOaMapping(config, current.mappingId);
    if (oaConnectionKey(current, mapping) !== ctx.key) throw new ApiError(409, "lexorder_oa_changed", "OA 映射在同步期间已变化，请刷新后重试。");
    if (direction && (!current.enabled || (direction === "push" && !current.pushEnabled))) {
      throw new ApiError(409, "lexorder_oa_disabled", direction === "push" ? "请先启用 OA 连接和推送。" : "请先启用 OA 连接。");
    }
  }
  async function workspace(id: string): Promise<WorkspaceInfo> {
    const selected = (await options.listWorkspaces()).find(item => item.id === id);
    if (!selected) throw new ApiError(404, "lexorder_oa_workspace", "找不到可同步的案件，请刷新案件清单。");
    return selected;
  }
  async function sameWorkspace(selected: WorkspaceInfo) {
    if ((await workspace(selected.id)).path !== selected.path) {
      throw new ApiError(409, "lexorder_oa_workspace", "案件目录在同步期间已变化，请刷新后重试。");
    }
  }
  async function persist(ctx: Context) {
    try { await writeOaState(config, ctx.key, ctx.state); }
    catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(500, "lexorder_oa_state", "OA 同步进度未能保存，请检查服务器配置目录。");
    }
  }
  function changed() {
    try { options.onMatterChanged?.(); } catch { /* Notification failure must not roll back saved facts. */ }
  }
  async function log(fields: Omit<OaSyncRecord, "id" | "at">): Promise<OaSyncResult> {
    return { record: await recordOaSync(config, fields) };
  }
  function discardJob(ctx: Context, job: OaPushJob) { ctx.state.jobs = ctx.state.jobs.filter(item => item.id !== job.id); }
  async function saveWithBaseline(input: OaSettingsInput) {
    // Let Stop/Save interrupt an outstanding HTTP request instead of waiting for a long batch.
    operationGeneration += 1;
    activeOperation?.abort();
    return withFileWriteLock(oaOperationPath(config), async () => {
      requireOaWritable(config);
      // Capture existing cases before enabling, so edits/new cases after Save are not swallowed.
      const initial = input.enabled && input.pushEnabled
        ? await Promise.all((await options.listWorkspaces()).map(async selected => ({
          selected, facts: await readMatterFacts(selected.path).catch(() => undefined),
        }))) : [];
      const view = await saveOaSettings(config, input);
      if (view.enabled && view.pushEnabled) {
        const ctx = await context();
        if (!ctx.state.baselineReady) {
          for (const { selected, facts } of initial) {
            if (facts) bindingFor(ctx.state, selected.id).observedFingerprint = mappedFingerprint(ctx.mapping, facts);
          }
          ctx.state.baselineReady = true;
          await persist(ctx);
        }
      }
      return view;
    });
  }
  function enqueue(ctx: Context, selected: WorkspaceInfo, facts: MatterFacts, trigger: PushTrigger): OaPushJob {
    if (ctx.state.jobs.length >= 1000 && !ctx.state.jobs.some(item => item.workspaceId === selected.id)) {
      throw new ApiError(409, "lexorder_oa_queue", "OA 待推送队列已满，已有任务处理后将继续检查案件变更。");
    }
    const binding = bindingFor(ctx.state, selected.id);
    const remoteId = requireOaRemoteId(binding.remoteId ?? selected.id);
    if (ctx.state.bindings.some(item => item.workspaceId !== selected.id && item.remoteId === remoteId)) {
      throw new ApiError(409, "lexorder_oa_binding", "OA 编号已关联其他案件，请先核对关联。");
    }
    const fingerprint = mappedFingerprint(ctx.mapping, facts);
    const pending = ctx.state.jobs.find(item => item.workspaceId === selected.id && item.remoteId === remoteId && item.fingerprint === fingerprint);
    if (pending && pending.attempt < ctx.settings.maxAttempts) return pending;
    const job: OaPushJob = { id: randomUUID(), workspaceId: selected.id, remoteId, facts, fingerprint,
      trigger, attempt: 0, nextAttemptAt: new Date().toISOString() };
    // A newer case snapshot supersedes an unsent/retry snapshot, not another case's work.
    ctx.state.jobs = ctx.state.jobs.filter(item => item.workspaceId !== selected.id);
    ctx.state.jobs.push(job);
    binding.observedFingerprint = fingerprint;
    binding.failedFingerprint = undefined;
    binding.needsPush = false;
    return job;
  }

  async function send(ctx: Context, original: OaPushJob, signal: AbortSignal): Promise<OaSyncResult> {
    let job = original;
    let httpStatus: number | undefined;
    try {
      await fresh(ctx, signal, "push");
      const selected = await workspace(job.workspaceId);
      const selectedBinding = bindingFor(ctx.state, selected.id);
      if (!selectedBinding.remoteId && ctx.ambiguousWorkspaceIds.has(selected.id)) {
        discardJob(ctx, job);
        selectedBinding.needsPush = true;
        await persist(ctx);
        return log({ direction: "push", trigger: job.attempt ? "retry" : job.trigger, status: "skipped",
          workspaceId: selected.id, attempt: job.attempt, changedFields: [], conflictCount: 0,
          message: "该案件对应的 OA 记录不唯一，未创建重复记录；请在待关联记录中选择对应案件。" });
      }
      const conflicts = openConflicts(ctx.state, selected.id);
      if (conflicts.length) {
        discardJob(ctx, job);
        bindingFor(ctx.state, selected.id).needsPush = true;
        await persist(ctx);
        return log({ direction: "push", trigger: job.attempt ? "retry" : job.trigger, status: "skipped",
          workspaceId: selected.id, attempt: job.attempt, changedFields: [], conflictCount: conflicts.length,
          message: "该案件有未处理的字段冲突，已保留双方值；处理后再推送。" });
      }
      const current = await readMatterFacts(selected.path);
      const currentBinding = bindingFor(ctx.state, selected.id);
      if (mappedFingerprint(ctx.mapping, current) !== job.fingerprint ||
        (currentBinding.remoteId !== undefined && currentBinding.remoteId !== job.remoteId)) {
        job = enqueue(ctx, selected, current, job.trigger);
      }
      const payload = encodeOaRecord(ctx.mapping, job.facts, job.remoteId);
      if (job.attempt >= ctx.settings.maxAttempts) {
        throw new OaTransportError("OA 推送已达到最大尝试次数，请手动重试。", false);
      }
      job.attempt += 1;
      // Persist the attempt and retry deadline before HTTP; a restart reuses the idempotency key.
      job.nextAttemptAt = new Date(Date.now() + Math.min(60, 2 ** (job.attempt - 1)) * 60000).toISOString();
      await persist(ctx);
      await fresh(ctx, signal, "push");
      await sameWorkspace(selected);
      const result = await requestOa(ctx.settings, oaEndpoint(ctx.settings, "push", job.remoteId),
        ctx.settings.pushMethod, payload, job.id, signal);
      httpStatus = result.status;
      await fresh(ctx, signal, "push");
      const remoteId = readRemoteId(ctx.mapping, result.body) ?? job.remoteId;
      const binding = bindingFor(ctx.state, job.workspaceId);
      if (ctx.state.bindings.some(item => item.workspaceId !== job.workspaceId && item.remoteId === remoteId)
        || (binding.remoteId && binding.remoteId !== remoteId)) {
        throw new ApiError(409, "lexorder_oa_binding", "OA 推送响应的编号与已有案件关联冲突，未更改关联；请拉取后核对。");
      }
      binding.remoteId = remoteId;
      for (const rule of ctx.mapping.fields.filter(item => item.direction !== "pull")) {
        binding.base = putOaValue(binding.base, rule.target, oaValue(job.facts, rule.target));
      }
      binding.observedFingerprint = job.fingerprint;
      binding.failedFingerprint = undefined;
      discardJob(ctx, job);
      await persist(ctx);
      return log({ direction: "push", trigger: job.attempt > 1 ? "retry" : job.trigger, status: "success",
        workspaceId: job.workspaceId, attempt: job.attempt, message: "案件信息已推送到 OA。",
        changedFields: ctx.mapping.fields.filter(item => item.direction !== "pull").map(item => item.target),
        conflictCount: 0, httpStatus });
    } catch (error) {
      // Cancellation leaves the persisted job eligible; it never becomes a silent success.
      const retryable = signal.aborted || (error instanceof OaTransportError && error.retryable);
      const retry = retryable && job.attempt < ctx.settings.maxAttempts;
      if (retry && error instanceof OaTransportError && error.retryAfterMs) {
        job.nextAttemptAt = new Date(Date.now() + Math.max(error.retryAfterMs,
          Math.min(60, 2 ** Math.max(0, job.attempt - 1)) * 60000)).toISOString();
      }
      if (!retry) {
        discardJob(ctx, job);
        bindingFor(ctx.state, job.workspaceId).failedFingerprint = job.fingerprint;
      }
      await persist(ctx);
      return log({ direction: "push", trigger: job.attempt > 1 ? "retry" : job.trigger,
        status: retry ? "retrying" : "failed", workspaceId: job.workspaceId,
        attempt: job.attempt, message: signal.aborted ? "OA 推送已中断；请求可能已到达对方，请结合同步记录核对。" : safeMessage(error),
        changedFields: [], conflictCount: openConflicts(ctx.state, job.workspaceId).length,
        httpStatus: error instanceof OaTransportError ? error.httpStatus : httpStatus,
        nextRetryAt: retry ? job.nextAttemptAt : undefined });
    }
  }

  async function merge(ctx: Context, selected: WorkspaceInfo, incoming: OaDecodedRecord, signal: AbortSignal): Promise<OaMatterField[]> {
    requireOaRemoteId(incoming.remoteId);
    const path = await projectLexorderPath(selected.path, "lexorder", "matter-facts.json");
    return withFileWriteLock(path, async () => {
      await fresh(ctx, signal);
      await sameWorkspace(selected);
      const current = await readMatterFacts(selected.path);
      const binding = bindingFor(ctx.state, selected.id);
      if ((binding.remoteId && binding.remoteId !== incoming.remoteId) || ctx.state.bindings.some(item =>
        item.workspaceId !== selected.id && item.remoteId === incoming.remoteId)) {
        throw new ApiError(409, "lexorder_oa_binding", "OA 编号或律迹案件已关联其他记录，请核对后重试。");
      }
      binding.remoteId = incoming.remoteId;
      const before = mappedFingerprint(ctx.mapping, current);
      const result = mergeOaFacts(current, incoming.facts, binding, ctx.state.conflicts);
      binding.base = result.base;
      ctx.state.conflicts = result.conflicts;
      if (binding.observedFingerprint === undefined || binding.observedFingerprint === before) {
        binding.observedFingerprint = mappedFingerprint(ctx.mapping, result.facts);
      }
      ctx.state.unmatched = ctx.state.unmatched.filter(item => item.remoteId !== incoming.remoteId);
      // Case file first: after a crash, equality on the next pull reconstructs the baseline.
      if (result.changedFields.length) await writeJson(path, result.facts);
      await persist(ctx);
      if (result.changedFields.length) changed();
      return result.changedFields;
    });
  }

  async function pull(ctx: Context, trigger: PullTrigger, signal: AbortSignal): Promise<OaSyncResult & { complete: boolean }> {
    let httpStatus: number | undefined;
    let changedCount = 0;
    let matchedCount = 0;
    let failedCount = 0;
    const changedFields = new Set<OaMatterField>();
    try {
      await fresh(ctx, signal, "pull");
      const all: OaDecodedRecord[] = [];
      const seenIds = new Set<string>();
      const seenCursors = new Set<string>();
      let totalBytes = 0;
      let cursor: string | undefined;
      for (let page = 0; page < maxPullPages; page += 1) {
        await fresh(ctx, signal, "pull");
        const url = oaEndpoint(ctx.settings, "pull");
        if (cursor && ctx.mapping.pagination) url.searchParams.set(ctx.mapping.pagination.cursorParameter, cursor);
        const response = await requestOa(ctx.settings, url, "GET", undefined, undefined, signal);
        httpStatus = response.status;
        totalBytes += Buffer.byteLength(JSON.stringify(response.body), "utf8");
        if (totalBytes > 32 * 1024 * 1024) throw new ApiError(502, "lexorder_oa_limit", "OA 本次清单超过 32 MB，请在接口侧缩小同步范围。");
        const decoded = decodeOaPage(ctx.mapping, response.body);
        for (const record of decoded.records) {
          if (seenIds.has(record.remoteId)) throw new ApiError(502, "lexorder_oa_duplicate", "OA 清单跨页出现重复记录编号，未合并本次清单。");
          seenIds.add(record.remoteId); all.push(record);
          if (all.length > maxPullRecords) throw new ApiError(502, "lexorder_oa_limit", "OA 清单超过 10000 条，请在接口侧缩小同步范围。");
        }
        if (!decoded.nextCursor) break;
        if (seenCursors.has(decoded.nextCursor) || page === maxPullPages - 1) {
          throw new ApiError(502, "lexorder_oa_pagination", "OA 分页游标重复或超过 50 页，未合并本次清单。");
        }
        seenCursors.add(decoded.nextCursor); cursor = decoded.nextCursor;
      }
      await fresh(ctx, signal, "pull");
      const cases = await Promise.all((await options.listWorkspaces()).map(async selected => ({
        selected, facts: await readMatterFacts(selected.path).catch(() => undefined),
      })));
      const unreadableCases = cases.filter(item => item.facts === undefined).length;
      const destinations = new Map<string, number>();
      const planned: { incoming: OaDecodedRecord; selected?: WorkspaceInfo; reason: string }[] = [];
      for (const incoming of all) {
        const bound = ctx.state.bindings.find(item => item.remoteId === incoming.remoteId);
        if (bound) {
          const selected = cases.find(item => item.selected.id === bound.workspaceId)?.selected;
          planned.push({ incoming, selected, reason: "原关联案件目前不可访问，请恢复案件或核对关联。" });
          if (selected) destinations.set(selected.id, (destinations.get(selected.id) ?? 0) + 1);
          continue;
        }
        const number = incoming.facts.caseNumber ? ledgerCaseNumberKey(incoming.facts.caseNumber) : "";
        const internal = incoming.facts.internalNumber ? ledgerInternalNumberKey(incoming.facts.internalNumber) : "";
        const groups = [
          number ? cases.filter(item => item.facts && ledgerCaseNumberKey(item.facts.caseNumber) === number) : [],
          internal ? cases.filter(item => item.facts && ledgerInternalNumberKey(item.facts.internalNumber ?? "") === internal) : [],
        ].filter(group => group.length > 0);
        const matches = groups.length ? groups[0].filter(item => groups.every(group => group.includes(item))) : [];
        if (groups.length && matches.length !== 1) {
          for (const candidate of groups.flat()) ctx.ambiguousWorkspaceIds.add(candidate.selected.id);
        }
        const selected = matches.length === 1 ? matches[0].selected : undefined;
        const alreadyBound = selected && ctx.state.bindings.some(item => item.workspaceId === selected.id && item.remoteId && item.remoteId !== incoming.remoteId);
        planned.push({ incoming, selected: alreadyBound ? undefined : selected,
          reason: alreadyBound ? "匹配到的案件已关联其他 OA 记录。" : "未能用案号或内部编号唯一匹配案件，请选择关联的律迹案件。" });
        if (selected && !alreadyBound) destinations.set(selected.id, (destinations.get(selected.id) ?? 0) + 1);
      }
      // Detect the entire batch's ambiguous joins before updating any case.
      for (const item of planned) {
        await fresh(ctx, signal, "pull");
        if (!item.selected || (destinations.get(item.selected.id) ?? 0) > 1) {
          if (item.selected) ctx.ambiguousWorkspaceIds.add(item.selected.id);
          const record = { remoteId: item.incoming.remoteId, facts: item.incoming.facts,
            reason: item.selected ? "同一律迹案件匹配了多条 OA 记录，请分别核对关联。" : item.reason,
            updatedAt: new Date().toISOString() };
          ctx.state.unmatched = ctx.state.unmatched.filter(entry => entry.remoteId !== record.remoteId);
          ctx.state.unmatched.push(record);
          await persist(ctx);
          continue;
        }
        try {
          const fields = await merge(ctx, item.selected, item.incoming, signal);
          fields.forEach(field => changedFields.add(field));
          matchedCount += 1;
          if (fields.length) changedCount += 1;
        } catch (error) {
          if (signal.aborted || config.readOnly || config.projectStorageMigrating ||
            (error instanceof ApiError && ["lexorder_oa_changed", "lexorder_oa_disabled", "lexorder_oa_state",
              "lexorder_oa_capacity", "lexorder_oa_mapping", "lexorder_oa_settings"].includes(error.code))) throw error;
          // A case-level failure must not starve valid records after it. Discard its uncommitted state.
          ctx.state = await readOaState(config, ctx.key);
          ctx.state.unmatched = ctx.state.unmatched.filter(entry => entry.remoteId !== item.incoming.remoteId);
          ctx.state.unmatched.push({ remoteId: item.incoming.remoteId, facts: item.incoming.facts,
            reason: `对应案件（${item.selected.id}）未能合并，请检查案件目录和案情文件后重新拉取。`,
            updatedAt: new Date().toISOString() });
          await persist(ctx);
          failedCount += 1;
        }
      }
      const conflictCount = openConflicts(ctx.state).length;
      const unmatched = ctx.state.unmatched.length;
      const result = await log({ direction: "pull", trigger, status: conflictCount || unmatched || failedCount || unreadableCases ? "partial" : "success", attempt: 1,
        message: `已读取 ${all.length} 条 OA 记录，匹配 ${matchedCount} 件、更新 ${changedCount} 件；待关联 ${unmatched} 条、未处理冲突 ${conflictCount} 项。`
          + (failedCount || unreadableCases ? ` 本次合并失败 ${failedCount} 条、本地不可读案件 ${unreadableCases} 件；其他记录已继续处理。` : ""),
        changedFields: [...changedFields], conflictCount, httpStatus });
      return { ...result, complete: failedCount === 0 && unreadableCases === 0 };
    } catch (error) {
      const result = await log({ direction: "pull", trigger, status: changedCount || matchedCount ? "partial" : "failed", attempt: 1,
        message: (signal.aborted ? "OA 拉取已中断。" : safeMessage(error))
          + (matchedCount ? ` 已处理 ${matchedCount} 件；后续记录尚未处理，可再次拉取。` : "")
          + (ctx.settings.pullEnabled ? "将按已保存的拉取间隔继续尝试。" : "可再次点击拉取一次重试。"),
        changedFields: [...changedFields], conflictCount: openConflicts(ctx.state).length,
        httpStatus: error instanceof OaTransportError ? error.httpStatus : httpStatus });
      return { ...result, complete: false };
    }
  }

  return {
    getSettings: () => getOaSettings(config),
    saveSettings: saveWithBaseline,
    mappings: async () => ({ mappings: await listOaMappings(config) }),
    history: async () => ({ records: await readOaHistory(config) }),
    conflicts: async () => ({ conflicts: (await context()).state.conflicts }),
    unmatched: async () => ({ records: (await context()).state.unmatched }),
    readSchedule: async () => {
      const { revision, enabled, pullEnabled, intervalMinutes } = await readOaSettings(config);
      return { revision, enabled, pullEnabled, intervalMinutes };
    },
    push: (workspaceId: string, signal = defaultSignal()) => serial(async (ctx, signal) => {
      await fresh(ctx, signal, "push");
      await workspace(workspaceId);
      const checked = await pull(ctx, "manual", signal);
      if (!checked.complete) return log({ direction: "push", trigger: "manual", status: "failed", workspaceId,
        attempt: 0, message: "推送前未能完整核对 OA 清单，未发送案件信息；请查看拉取记录后重试。",
        changedFields: [], conflictCount: openConflicts(ctx.state, workspaceId).length });
      const selected = await workspace(workspaceId);
      const job = enqueue(ctx, selected, await readMatterFacts(selected.path), "manual");
      await persist(ctx);
      return send(ctx, job, signal);
    }, signal),
    pull: (signal = defaultSignal(), trigger: PullTrigger = "manual") => serial(async (ctx, signal) => {
      const { record } = await pull(ctx, trigger, signal);
      return { record };
    }, signal),
    pushChanges: (signal = defaultSignal()) => serial(async (ctx, signal) => {
      if (!ctx.settings.enabled || !ctx.settings.pushEnabled) return;
      for (const selected of await options.listWorkspaces()) {
        await fresh(ctx, signal, "push");
        try {
          const facts = await readMatterFacts(selected.path);
          const fingerprint = mappedFingerprint(ctx.mapping, facts);
          const binding = bindingFor(ctx.state, selected.id);
          if (!ctx.state.baselineReady && binding.observedFingerprint === undefined && !binding.needsPush) {
            binding.observedFingerprint = fingerprint; // First observation is a baseline, not a bulk export.
          } else if ((binding.needsPush || binding.observedFingerprint !== fingerprint)
            && binding.failedFingerprint !== fingerprint && !openConflicts(ctx.state, selected.id).length) {
            enqueue(ctx, selected, facts, "change");
          }
        } catch (error) {
          await log({ direction: "push", trigger: "change", status: "failed", workspaceId: selected.id,
            attempt: 0, message: safeMessage(error), changedFields: [], conflictCount: 0 });
        }
      }
      ctx.state.baselineReady = true;
      await persist(ctx);
      if (!ctx.state.jobs.some(item => Date.parse(item.nextAttemptAt) <= Date.now())) return;
      // Check remote changes before sending local changes, including when periodic pulls are off.
      // A generic OA without conditional writes still has a small GET-to-write race (documented).
      const checked = await pull(ctx, "scheduled", signal);
      if (!checked.complete) return;
      // Bound the minute callback; remaining due jobs continue on the next existing heartbeat.
      for (const job of ctx.state.jobs.filter(item => Date.parse(item.nextAttemptAt) <= Date.now()).slice(0, 20)) {
        if (signal.aborted) break;
        await send(ctx, job, signal);
      }
    }, signal),
    bind: (input: OaBindInput, signal = defaultSignal()) => serial(async (ctx, signal) => {
      const { remoteId, workspaceId } = OaBindInputSchema.parse(input);
      requireOaRemoteId(remoteId);
      const record = ctx.state.unmatched.find(item => item.remoteId === remoteId);
      if (!record) throw new ApiError(409, "lexorder_oa_unmatched", "待关联记录已变化，请刷新后重试。");
      const selected = await workspace(workspaceId);
      const fields = await merge(ctx, selected, { remoteId, facts: record.facts }, signal);
      const conflictCount = openConflicts(ctx.state, workspaceId).length;
      return log({ direction: "pull", trigger: "manual", status: conflictCount ? "partial" : "success", workspaceId,
        attempt: 0, message: conflictCount ? "案件关联已保存；不同字段保留为待处理冲突。" : "案件关联和信息合并已保存。",
        changedFields: fields, conflictCount });
    }, signal),
    resolve: (id: string, input: OaResolveInput, signal = defaultSignal()) => serial(async (ctx, signal) => {
      const parsed = OaResolveInputSchema.parse(input);
      const conflict = ctx.state.conflicts.find(item => item.id === id);
      if (!conflict || conflict.state !== "open" || conflict.revision !== parsed.expectedRevision) {
        throw new ApiError(409, "lexorder_oa_conflict", "冲突记录已变化，请刷新后重试。");
      }
      requireOaRemoteId(conflict.remoteId);
      const selected = await workspace(conflict.workspaceId);
      const path = await projectLexorderPath(selected.path, "lexorder", "matter-facts.json");
      return withFileWriteLock(path, async () => {
        await fresh(ctx, signal);
        await sameWorkspace(selected);
        const facts = await readMatterFacts(selected.path);
        if (!sameOaValue(oaValue(facts, conflict.field), conflict.local)) {
          conflict.local = oaValue(facts, conflict.field); conflict.revision += 1;
          conflict.updatedAt = new Date().toISOString(); await persist(ctx);
          throw new ApiError(409, "lexorder_oa_conflict", "案件字段刚被编辑，已刷新冲突中的本地值，请重新选择。");
        }
        const binding = bindingFor(ctx.state, selected.id);
        if (binding.remoteId !== conflict.remoteId) throw new ApiError(409, "lexorder_oa_binding", "案件关联已变化，请刷新后重试。");
        if (parsed.choice === "remote") {
          const next = MatterFactsSchema.parse({ ...facts, [conflict.field]: conflict.remote });
          await writeJson(path, next);
          if (binding.observedFingerprint === mappedFingerprint(ctx.mapping, facts)) {
            binding.observedFingerprint = mappedFingerprint(ctx.mapping, next);
          }
          changed();
        } else {
          binding.needsPush = true;
          binding.failedFingerprint = undefined;
        }
        binding.base = putOaValue(binding.base, conflict.field, conflict.remote);
        conflict.state = "resolved"; conflict.resolution = parsed.choice;
        conflict.revision += 1; conflict.updatedAt = new Date().toISOString();
        await persist(ctx);
        return { conflict };
      });
    }, signal),
  };
}

export type OaAdapter = ReturnType<typeof createOaAdapter>;
