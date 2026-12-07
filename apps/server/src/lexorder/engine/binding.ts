import { randomUUID } from "node:crypto";
import { lstat, mkdir, readdir, rename } from "node:fs/promises";
import { isAbsolute, join, posix, resolve, win32 } from "node:path";
import { z } from "zod";
import type { EngineBindingState, LexorderEngineBinding } from "@legalwork/types/lexorder-engine";
import { ApiError } from "../../errors.js";
import { canonicalFilePath, withFileWriteLocks } from "../../file-write-lock.js";
import { isMissingFile, projectLexorderPath, readJson, writeJson } from "../json-store.js";
import { readLegalContext } from "../legal-context-store.js";
import { readMatterFacts } from "../matter/store.js";
import { normalizeJurisdictionCode } from "../multi-jurisdiction-schema.js";
import { enginePaths, prepareEngineHostConfig, validateEngineStoragePaths, type EngineConfiguration, type EngineWorkspace } from "./host-config.js";
import type { EngineConnection, EngineConnectionFactory } from "./stdio.js";

const bindingSchema = z.object({
  version: z.literal(1), workspaceId: z.string().min(1), engineCaseId: z.string().regex(/^c[0-9a-f]{32}$/),
  engineCaseDir: z.string().refine(path => posix.isAbsolute(path) || win32.isAbsolute(path)),
  createdAt: z.string().datetime(), profileVersion: z.string().min(1),
}).strict();
const createRequestSchema = z.object({
  selectionId: z.string().min(1), requestId: z.string().uuid(), notAfter: z.string().datetime(),
  title: z.string().min(1), internalCode: z.string(), causeOfAction: z.string().min(1),
  primaryJurisdiction: z.string().min(1), relatedJurisdictions: z.array(z.string()),
}).strict();
const pendingSchema = z.object({
  version: z.literal(1), workspaceId: z.string(), workspaceRoot: z.string(), engineCaseDir: z.string(),
  createdAt: z.string().datetime(), actor: z.string(), profileVersion: z.string().nullable(),
  replacesCaseId: z.string().nullable(), request: createRequestSchema,
}).strict();
type PendingCreation = z.infer<typeof pendingSchema>;

export type EngineBindingInspection = {
  state: EngineBindingState;
  binding: LexorderEngineBinding | null;
  message?: string;
};

const bindingPath = (workspace: EngineWorkspace) => projectLexorderPath(workspace.path, "lexorder", "engine-binding.json");

const engineJurisdictions = new Map([
  ["cn-mainland", "cn-mainland"], ["cn-hk", "cn-hk"], ["DE", "de"], ["GB-EW", "uk-ew"],
  ["EU", "eu"], ["FR", "fr"], ["JP", "jp"], ["SG", "sg"], ["US", "us"], ["US-FED", "us"],
  ["US-CA", "us-ca"], ["US-NY", "us-ny"], ["US-DE", "us-de"],
]);

function engineJurisdiction(value: string): string {
  const mapped = engineJurisdictions.get(normalizeJurisdictionCode(value));
  if (!mapped) throw new ApiError(422, "lexorder_engine_jurisdiction_unsupported", `本版引擎没有与 ${value} 对应的法域档案，案件原件与历史仍可阅读。`);
  return mapped;
}

async function currentEngineJurisdictions(workspace: EngineWorkspace) {
  const context = await readLegalContext(workspace.path);
  if (!context.forum) throw new ApiError(422, "lexorder_engine_forum_missing", "本案尚未确认法院地或程序所属地区，不能默认按中国内地建立引擎案卷。请先核对案件资料。");
  const primaryJurisdiction = engineJurisdiction(context.forum);
  return { primaryJurisdiction, relatedJurisdictions: [...new Set([...context.governingLaw, ...context.comparative].map(engineJurisdiction))]
    .filter(id => id !== primaryJurisdiction).sort() };
}

/** A status read never writes a binding, creates a vault, or starts an engine. */
export async function inspectEngineBinding(workspace: EngineWorkspace, appDataDir: string): Promise<EngineBindingInspection> {
  let binding: LexorderEngineBinding;
  try {
    const value = await readJson(await bindingPath(workspace));
    if (value === undefined) return { state: "unbound", binding: null };
    const parsed = bindingSchema.safeParse(value);
    if (!parsed.success) return { state: "invalid-binding", binding: null, message: "案件的引擎绑定无法读取。" };
    binding = parsed.data;
  } catch {
    return { state: "invalid-binding", binding: null, message: "案件的引擎绑定无法读取，请检查文件内容和访问权限。" };
  }
  const expected = enginePaths(appDataDir, workspace.id).caseDir;
  // A copied binding is a record, not authority to open its old absolute path.
  // Re-registering a moved case may allocate a new workspace ID; it can rebuild explicitly.
  const nativeAbsolute = isAbsolute(binding.engineCaseDir)
    && (process.platform !== "win32" || win32.parse(binding.engineCaseDir).root.length > 1);
  if (binding.workspaceId !== workspace.id || !nativeAbsolute || resolve(binding.engineCaseDir) !== resolve(expected)) {
    return { state: "missing-local-case", binding, message: "引擎案卷不在本机" };
  }
  try {
    await validateEngineStoragePaths(workspace, appDataDir);
    const directory = await lstat(expected);
    const metadata = await lstat(join(expected, ".lexorder"));
    const manifest = await lstat(join(expected, ".lexorder", "case.json"));
    if (!directory.isDirectory() || directory.isSymbolicLink() || !metadata.isDirectory()
      || metadata.isSymbolicLink() || !manifest.isFile() || manifest.isSymbolicLink()) {
      return { state: "invalid-binding", binding, message: "本机引擎案卷目录无法读取。" };
    }
    try {
      const current = await currentEngineJurisdictions(workspace);
      const recorded = z.object({ primaryJurisdiction: z.string().min(1), relatedJurisdictions: z.array(z.string()).default([]) })
        .safeParse(await readJson(join(expected, ".lexorder", "case.json")));
      if (!recorded.success || recorded.data.primaryJurisdiction !== current.primaryJurisdiction
        || JSON.stringify([...new Set(recorded.data.relatedJurisdictions)].sort()) !== JSON.stringify(current.relatedJurisdictions)) {
        return { state: "case-mismatch", binding, message: "当前案件法域与原引擎案卷不一致，须先复核；原案卷与绑定均已保留，不会自动重建。" };
      }
    } catch (error) {
      return { state: "case-mismatch", binding, message: error instanceof ApiError ? error.message : "案件法域暂不可读取，请核对后继续使用原引擎案卷。" };
    }
    return { state: "ready", binding };
  } catch (error) {
    if (isMissingFile(error)) return { state: "missing-local-case", binding, message: "引擎案卷不在本机" };
    throw error;
  }
}

function caseId(value: unknown): string {
  const parsed = z.object({ caseId: z.string().regex(/^c[0-9a-f]{32}$/) }).safeParse(value);
  if (!parsed.success) throw new ApiError(502, "lexorder_engine_case_response", "引擎未返回有效的案件编号。");
  return parsed.data.caseId;
}

/** Call once on EVERY new case-mode stdio connection, before exposing tools. */
export async function verifyEngineBinding(binding: LexorderEngineBinding, connection: EngineConnection): Promise<void> {
  const actual = caseId(await connection.callTool("case.info", { caseId: binding.engineCaseId }));
  if (actual !== binding.engineCaseId) {
    throw new ApiError(409, "lexorder_engine_case_mismatch", "引擎案件编号与绑定不一致。", { expected: binding.engineCaseId, actual });
  }
}

async function exists(path: string): Promise<boolean> {
  try { await lstat(path); return true; }
  catch (error) { if (isMissingFile(error)) return false; throw error; }
}

async function newPending(workspace: EngineWorkspace, caseDir: string, replacesCaseId: string | null): Promise<PendingCreation> {
  const [facts, jurisdictions] = await Promise.all([readMatterFacts(workspace.path), currentEngineJurisdictions(workspace)]);
  const createdAt = new Date().toISOString();
  return {
    version: 1, workspaceId: workspace.id, workspaceRoot: await canonicalFilePath(workspace.path),
    engineCaseDir: caseDir, createdAt, actor: `lexorder:workspace:${workspace.id}`, profileVersion: null, replacesCaseId,
    request: {
      selectionId: randomUUID(), requestId: randomUUID(), notAfter: new Date(Date.now() + 90_000).toISOString(),
      title: workspace.name.trim() || "律迹案件", internalCode: facts.internalNumber?.trim() || facts.caseNumber, causeOfAction: facts.cause.trim() || "待补充",
      ...jurisdictions,
    },
  };
}

const requestStatusSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("committed"), result: z.unknown() }),
  z.object({ status: z.literal("in-flight") }),
  z.object({ status: z.literal("rejected"), error: z.unknown() }),
  z.object({ status: z.literal("unknown") }),
]);

/**
 * Called only immediately before the first case-scoped tool, or an explicit local rebuild.
 * Only case.create creates a Rust vault. The workspace itself can remain non-empty.
 */
export async function ensureEngineBinding(input: {
  workspace: EngineWorkspace;
  configuration: EngineConfiguration;
  openConnection: EngineConnectionFactory;
  rebuild?: boolean;
}): Promise<LexorderEngineBinding> {
  const { workspace, configuration, openConnection } = input;
  await validateEngineStoragePaths(workspace, configuration.roots.appDataDir);
  const paths = enginePaths(configuration.roots.appDataDir, workspace.id);
  const path = await bindingPath(workspace);
  return withFileWriteLocks([path, paths.requestPath], async () => {
    const inspection = await inspectEngineBinding(workspace, configuration.roots.appDataDir);
    if (inspection.state === "ready" && inspection.binding) return inspection.binding;
    if (inspection.state === "invalid-binding" || inspection.state === "case-mismatch") {
      throw new ApiError(409, "lexorder_engine_binding_invalid", inspection.message ?? "请检查引擎绑定。");
    }
    if (inspection.state === "missing-local-case" && !input.rebuild) {
      throw new ApiError(409, "lexorder_engine_case_not_local", "引擎案卷不在本机", { rebuildAvailable: true });
    }
    const previous = inspection.binding;
    let pending: PendingCreation | undefined;
    const saved = await readJson(paths.requestPath);
    if (saved !== undefined) {
      const parsed = pendingSchema.safeParse(saved);
      if (!parsed.success) throw new ApiError(409, "lexorder_engine_request_invalid", "建案恢复记录无法读取，请保留该文件后检查。");
      pending = parsed.data;
      const current = await currentEngineJurisdictions(workspace);
      if (current.primaryJurisdiction !== pending.request.primaryJurisdiction
        || JSON.stringify(current.relatedJurisdictions) !== JSON.stringify([...pending.request.relatedJurisdictions].sort())) {
        throw new ApiError(409, "lexorder_engine_context_changed", "本案法域在原建案请求后已改变，请先复核；恢复请求和已有案卷已保留，不会按旧资料新建。");
      }
      if (pending.workspaceId !== workspace.id || pending.engineCaseDir !== paths.caseDir
        || pending.workspaceRoot !== await canonicalFilePath(workspace.path)) {
        // A case folder move on the same host is safe only while the original request is unchanged.
        if (pending.workspaceId !== workspace.id || pending.engineCaseDir !== paths.caseDir) {
          throw new ApiError(409, "lexorder_engine_request_mismatch", "本机建案记录属于另一案件。");
        }
      }
    }
    // A previous completed request must not be replayed as a new local rebuild.
    if (input.rebuild && previous && pending?.replacesCaseId !== previous.engineCaseId) {
      if (pending) await writeJson(join(paths.configDir, "creation-history", pending.request.requestId + ".json"), pending);
      pending = undefined;
      if (await exists(paths.caseDir)) {
        // Keep incomplete local data; never clear a non-empty vault to satisfy Rust creation.
        const archive = join(paths.engineRoot, "recovery", workspace.id + "-" + randomUUID());
        await mkdir(join(paths.engineRoot, "recovery"), { recursive: true, mode: 0o700 });
        await rename(paths.caseDir, archive);
      }
    }
    if (!pending) {
      if (await exists(paths.caseDir) && (await readdir(paths.caseDir)).length > 0) {
        throw new ApiError(409, "lexorder_engine_unclaimed_case", "本机引擎目录已有内容且没有对应建案记录；已保留原内容。");
      }
      pending = await newPending(workspace, paths.caseDir, previous?.engineCaseId ?? null);
      // The recovery request is saved outside caseDir BEFORE any engine dispatch.
      await writeJson(paths.requestPath, pending);
    }
    await mkdir(paths.caseDir, { recursive: true, mode: 0o700 });
    const launch = await prepareEngineHostConfig({
      workspace, configuration, mode: { kind: "create", selectionId: pending.request.selectionId, actor: pending.actor },
    });
    const connection = await openConnection(launch);
    let created: unknown;
    try {
      const status = requestStatusSchema.parse(await connection.callTool("request.status", {
        selectionId: pending.request.selectionId, requestId: pending.request.requestId,
      }));
      if (status.status === "committed") created = status.result;
      else if (status.status === "rejected") {
        throw new ApiError(409, "lexorder_engine_creation_rejected", "引擎未完成原建案请求；恢复记录和已有内容均已保留。", status.error);
      } else {
        // A request may be renewed only when Rust reports unknown AND its target is empty.
        // Accepted/in-flight requests keep their full payload, actor and deadline unchanged.
        if (status.status === "unknown" && Date.parse(pending.request.notAfter) <= Date.now()) {
          if ((await readdir(paths.caseDir)).length !== 0) {
            throw new ApiError(409, "lexorder_engine_creation_uncertain", "建案结果尚不明确，原请求及目录已保留，请重试恢复。");
          }
          pending.request = { ...pending.request, requestId: randomUUID(), notAfter: new Date(Date.now() + 90_000).toISOString() };
          pending.profileVersion = null;
        }
        if (pending.profileVersion === null || status.status === "unknown") {
          let profile: { version: string };
          try { profile = z.object({ version: z.string().min(1) }).parse(await connection.callTool("jurisdiction.get", {
            id: pending.request.primaryJurisdiction,
          })); }
          catch { throw new ApiError(422, "lexorder_engine_profile_unavailable", "引擎未提供本案所选法域的可读档案，请核对安装包与法域配置；原请求已保留。"); }
          pending.profileVersion = profile.version;
        }
        await writeJson(paths.requestPath, pending);
        try { created = await connection.callTool("case.create", { ...pending.request }); }
        catch (error) {
          // A lost response is not a failed create. Recover before permitting another attempt.
          if (connection.isAlive()) {
            const recovered = requestStatusSchema.safeParse(await connection.callTool("request.status", {
              selectionId: pending.request.selectionId, requestId: pending.request.requestId,
            }).catch(() => undefined));
            if (recovered.success && recovered.data.status === "committed") created = recovered.data.result;
          }
          if (created === undefined) throw error;
        }
      }
      if (!pending.profileVersion) throw new ApiError(409, "lexorder_engine_profile_unknown", "建案记录缺少当时的法域版本，请保留记录并核对。");
      const current = await currentEngineJurisdictions(workspace);
      if (current.primaryJurisdiction !== pending.request.primaryJurisdiction
        || JSON.stringify(current.relatedJurisdictions) !== JSON.stringify([...pending.request.relatedJurisdictions].sort())) {
        throw new ApiError(409, "lexorder_engine_context_changed", "本案法域在建卷期间已改变，原请求及已生成案卷保留，请先复核后再连接。");
      }
      const binding: LexorderEngineBinding = {
        version: 1, workspaceId: workspace.id, engineCaseId: caseId(created), engineCaseDir: paths.caseDir,
        createdAt: pending.createdAt, profileVersion: pending.profileVersion,
      };
      if (previous && previous.engineCaseId !== binding.engineCaseId) {
        await writeJson(await projectLexorderPath(workspace.path, "lexorder", "engine-binding-history", previous.engineCaseId + ".json"), previous);
      }
      await writeJson(path, binding);
      return binding;
    } finally {
      // The ordinary per-case connection can start only after creation has ended.
      await connection.close();
    }
  });
}
