import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { basename, isAbsolute } from "node:path";
import type {
  EngineBindingState, LexorderEngineBinding, LexorderEngineInstallation,
  LexorderEngineSettings, LexorderEngineStatus,
} from "@legalwork/types/lexorder-engine";
import { readInstalledCloudPlugins, type CloudImportedPlugin } from "../../cloud-plugins.js";
import { ApiError } from "../../errors.js";
import { readRuntimeOpencodeConfig, runtimeStorageDir } from "../../runtime-opencode-config-store.js";
import type { ServerConfig } from "../../types.js";
import { ensureEngineBinding, inspectEngineBinding, verifyEngineBinding } from "./binding.js";
import {
  EngineModelTargetSchema, prepareEngineHostConfig,
  type EngineConfiguration, type EngineLaunch, type EngineWorkspace,
} from "./host-config.js";
import { deriveEngineStatus, isEngineBusinessQuery, readEngineSettings, writeEngineSettings, type EngineQueryObservation } from "./status.js";
import { EngineConnectionStartError, openEngineConnection, type EngineConnection, type EngineConnectionFactory, type EngineToolDescriptor } from "./stdio.js";

const connectorPrefix = "opencode.jsonc#mcp.";
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const explanation = (error: unknown) => error instanceof Error ? error.message : "引擎暂时不可用，请稍后重试。";

type Definition = { executable: string; environment: Record<string, string> };
type Candidate = { plugin: CloudImportedPlugin; connectorName: string; definition: Definition | null };
type PackageResolution = {
  installation: LexorderEngineInstallation | null;
  configuration: EngineConfiguration | null;
  configurationError?: string;
  identity: string;
  connectorNames: string[];
};
type ActiveCase = {
  identity: string;
  binding: LexorderEngineBinding;
  fingerprint: string;
  connection: EngineConnection;
  lastQuery: EngineQueryObservation | null;
};
type WorkspaceState = {
  names: Set<string>;
  packageIdentity?: string;
  owned: EngineConnection | null;
  opening?: Promise<EngineConnection>;
  active: ActiveCase | null;
  failure?: { message: string; bindingState?: EngineBindingState };
};

function definition(value: unknown): Definition | null {
  if (!record(value)) return null;
  const command = Array.isArray(value.command) ? value.command[0] : value.command;
  const sourceEnvironment = record(value.environment) ? value.environment : value.env;
  if (typeof command !== "string" || !isAbsolute(command) || !/^lexorder(?:\.exe)?$/i.test(basename(command))
    || !record(sourceEnvironment) || typeof sourceEnvironment.PLUGIN_ROOT !== "string" || !isAbsolute(sourceEnvironment.PLUGIN_ROOT)) return null;
  const environment: Record<string, string> = {};
  for (const [key, item] of Object.entries(sourceEnvironment)) {
    if (typeof item !== "string") return null;
    environment[key] = item;
  }
  return { executable: command, environment };
}

function isCaseMismatch(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  const engineCode = record(error.details) && typeof error.details.engineCode === "string" ? error.details.engineCode : "";
  return /case_(?:mismatch|response)/i.test(error.code) || /CASE_(?:MISMATCH|NOT_FOUND|INVALID)/.test(engineCode);
}

/** Only a required caseId is injected: request.status also has a library branch. */
function requiresCaseId(schema: Record<string, unknown>): boolean {
  return Array.isArray(schema.required) && schema.required.includes("caseId");
}

function assertBusinessTool(name: string): void {
  if (!/^[A-Za-z0-9_.-]{1,128}$/.test(name)) throw new ApiError(400, "lexorder_engine_tool_name", "引擎工具名称无效。");
  if (name === "case.create" || name === "case.open") {
    throw new ApiError(400, "lexorder_engine_case_lifecycle", "建案与打开案卷由当前案件绑定管理，请使用案件引擎入口；不能改为另一案卷路径。");
  }
}

/** One runtime per server configuration and one owned stdio connection per case. */
export class LexorderEngineRuntime {
  private readonly states = new Map<string, WorkspaceState>();
  private readonly pending = new Map<string, Promise<void>>();
  private readonly fileDigests = new Map<string, { identity: string; sha256: string | null }>();
  private stopRevision = 0;
  private closed = false;

  constructor(private readonly config: ServerConfig, private readonly connect: EngineConnectionFactory = openEngineConnection) {}

  private state(workspaceId: string): WorkspaceState {
    let value = this.states.get(workspaceId);
    if (!value) {
      value = { names: new Set(), owned: null, active: null };
      this.states.set(workspaceId, value);
    }
    return value;
  }

  private async locked<T>(workspaceId: string, operation: () => Promise<T>): Promise<T> {
    const previous = this.pending.get(workspaceId) ?? Promise.resolve();
    let release = () => {};
    const waiting = new Promise<void>(resolve => { release = resolve; });
    this.pending.set(workspaceId, waiting);
    await previous;
    try { return await operation(); }
    finally { release(); if (this.pending.get(workspaceId) === waiting) this.pending.delete(workspaceId); }
  }

  private async executableInfo(path: string): Promise<{ identity: string; sha256: string | null }> {
    let identity: string;
    try {
      const info = await stat(path);
      identity = `${info.dev}:${info.ino}:${info.size}:${info.mtimeMs}:${info.ctimeMs}`;
    } catch { return { identity: "unreadable", sha256: null }; }
    const previous = this.fileDigests.get(path);
    if (previous?.identity === identity) return previous;
    let sha256: string | null = null;
    try {
      const hash = createHash("sha256");
      for await (const chunk of createReadStream(path)) hash.update(chunk);
      sha256 = hash.digest("hex");
    } catch { /* Digest display must not turn into an execution gate. */ }
    const value = { identity, sha256 };
    this.fileDigests.set(path, value);
    return value;
  }

  private async resolvePackage(workspaceId: string): Promise<PackageResolution> {
    const [installed, runtime] = await Promise.all([
      readInstalledCloudPlugins(this.config, workspaceId),
      readRuntimeOpencodeConfig(this.config, workspaceId, { failOnInvalid: true }),
    ]);
    const candidates: Candidate[] = [];
    for (const plugin of Object.values(installed.plugins)) {
      if (plugin.scope === "global" || (plugin.sourceKind !== undefined && plugin.sourceKind !== "plugin")) continue;
      for (const file of plugin.files) {
        if (file.objectType !== "mcp" || !file.path.startsWith(connectorPrefix)) continue;
        const connectorName = file.path.slice(connectorPrefix.length);
        const current = definition(runtime.mcp?.servers?.[connectorName]);
        // Defaults identify this plugin's connector even if the current setup
        // was removed/edited. They are never substituted as execution settings.
        const original = definition(plugin.connectorDefaults?.[connectorName]);
        if (connectorName && (current || original)) candidates.push({ plugin, connectorName, definition: current });
      }
    }
    candidates.sort((a, b) => a.plugin.pluginId.localeCompare(b.plugin.pluginId) || a.connectorName.localeCompare(b.connectorName));
    const names = [...new Set(candidates.map(candidate => candidate.connectorName))];
    const state = this.state(workspaceId);
    for (const name of names) state.names.add(name);
    const first = candidates[0];
    if (!first) return { installation: null, configuration: null, identity: "not-installed", connectorNames: [] };
    const observed = first.definition ? await this.executableInfo(first.definition.executable) : { identity: "not-configured", sha256: null };
    const installation: LexorderEngineInstallation = {
      pluginId: first.plugin.pluginId, version: first.plugin.provenance?.version ?? null, sha256: observed.sha256,
    };
    const identity = digest(candidates.map(candidate => ({
      pluginId: candidate.plugin.pluginId, importedAt: candidate.plugin.importedAt, provenance: candidate.plugin.provenance,
      updatedAt: candidate.plugin.updatedAt, connectorName: candidate.connectorName, definition: candidate.definition,
      executableObservation: observed,
    })));
    const invalid = (message: string): PackageResolution => ({ installation, configuration: null, configurationError: message, identity, connectorNames: names });
    if (candidates.length !== 1) return invalid("当前案件有多个律迹引擎连接，请在插件设置中保留一个用于本案件的连接。");
    if (!first.definition) return invalid("引擎包的连接配置缺失或已改变，请检查项目插件的程序路径和 PLUGIN_ROOT。");
    const { executable, environment } = first.definition;
    try {
      if (!(await stat(environment.PLUGIN_ROOT)).isDirectory()) return invalid("引擎包目录不是有效的目录。");
    } catch (error) {
      if (error instanceof Error && "code" in error && (error.code === "ENOENT" || error.code === "ENOTDIR")) {
        return { installation: null, configuration: null, identity: identity + ":package-missing", connectorNames: names };
      }
      return invalid("引擎包目录暂不可读取，请检查本机路径。");
    }
    try { if (!(await stat(executable)).isFile()) return invalid("引擎包中没有有效的程序文件。"); }
    catch { return invalid("引擎包的程序文件暂不可访问，请检查安装位置。"); }
    const appDataDir = runtimeStorageDir(this.config);
    const appRoot = environment.LEXORDER_ENGINE_APP_ROOT;
    const toolsRoot = environment.LEXORDER_ENGINE_TOOLS_ROOT;
    const jurisdictionsRoot = environment.LEXORDER_ENGINE_JURISDICTIONS_ROOT;
    const libraryRoot = environment.LEXORDER_ENGINE_LIBRARY_ROOT;
    if (!isAbsolute(appDataDir) || !appRoot || !toolsRoot || !jurisdictionsRoot || !libraryRoot
      || ![appRoot, toolsRoot, jurisdictionsRoot, libraryRoot].every(path => isAbsolute(path) && !path.includes("${"))) {
      return invalid("待配置引擎的应用、工具、法域和资料库绝对路径；不能使用当前进程目录代替。");
    }
    let target: unknown;
    try { target = JSON.parse(environment.LEXORDER_ENGINE_TARGET_JSON ?? ""); }
    catch { return invalid("待配置真实的引擎模型目标（LEXORDER_ENGINE_TARGET_JSON）。"); }
    const parsed = EngineModelTargetSchema.safeParse(target);
    if (!parsed.success || parsed.data.provider.includes("${") || parsed.data.model.includes("${")) {
      return invalid("引擎模型目标不完整，请填写真实的 provider、model、local 和 crossesBorder。");
    }
    for (const [label, path] of [["应用资源", appRoot], ["工具", toolsRoot], ["法域", jurisdictionsRoot], ["引擎资料库", libraryRoot]]) {
      try { if (!(await stat(path)).isDirectory()) return invalid(`${label}目录不存在或不是目录。`); }
      catch { return invalid(`${label}目录暂不可读取，请检查本机路径。`); }
    }
    return {
      installation, identity, connectorNames: names,
      configuration: { roots: { appDataDir, appRoot, toolsRoot, jurisdictionsRoot, libraryRoot }, executable, environment, target: parsed.data, packageIdentity: identity },
    };
  }

  private async release(state: WorkspaceState): Promise<void> {
    state.active = null;
    if (state.owned) {
      await state.owned.close();
      state.owned = null;
    }
  }

  private async synchronize(state: WorkspaceState, resolved: PackageResolution): Promise<void> {
    if (state.packageIdentity !== resolved.identity) {
      await this.release(state);
      state.failure = undefined;
      state.packageIdentity = resolved.identity;
    }
    if (state.active && !state.active.connection.isAlive()) {
      await this.release(state);
      state.failure = { message: "引擎连接已结束，请重新使用当前案件的引擎工具。" };
    }
  }

  private async ownedConnection(state: WorkspaceState, launch: EngineLaunch): Promise<EngineConnection> {
    if (state.owned) await this.release(state);
    const revision = this.stopRevision;
    const opening = this.connect(launch);
    state.opening = opening;
    let raw: EngineConnection;
    try { raw = await opening; }
    catch (error) {
      if (error instanceof EngineConnectionStartError) state.owned = error.pendingConnection;
      throw error;
    }
    finally { if (state.opening === opening) state.opening = undefined; }
    const owned: EngineConnection = {
      ...raw,
      close: async () => {
        await raw.close();
        if (state.owned === owned) state.owned = null;
        if (state.active?.connection === owned) state.active = null;
      },
    };
    state.owned = owned;
    if (this.closed || revision !== this.stopRevision || !(await readEngineSettings(this.config)).enabled) {
      await owned.close();
      throw new ApiError(409, "lexorder_engine_disabled", "引擎已关闭，原有绑定和材料保留。");
    }
    return owned;
  }

  private async activeCase(workspace: EngineWorkspace, initialize: boolean, rebuild = false): Promise<ActiveCase> {
    if (this.closed) throw new ApiError(503, "lexorder_engine_stopped", "引擎服务已停止。");
    const state = this.state(workspace.id);
    const [resolved, settings] = await Promise.all([this.resolvePackage(workspace.id), readEngineSettings(this.config)]);
    await this.synchronize(state, resolved);
    if (!settings.enabled) { await this.release(state); throw new ApiError(409, "lexorder_engine_disabled", "引擎已关闭。"); }
    if (!resolved.installation) throw new ApiError(404, "lexorder_engine_not_installed", "未安装引擎包，其他功能可以照常使用。");
    if (!resolved.configuration) throw new ApiError(409, "lexorder_engine_not_configured", resolved.configurationError ?? "引擎待配置。");
    const configuration = resolved.configuration;
    let inspection = await inspectEngineBinding(workspace, configuration.roots.appDataDir);
    if (rebuild || (initialize && inspection.state === "unbound")) {
      await this.release(state);
      try {
        await ensureEngineBinding({ workspace, configuration, rebuild,
          openConnection: launch => this.ownedConnection(state, launch) });
        inspection = await inspectEngineBinding(workspace, configuration.roots.appDataDir);
      } catch (error) {
        state.failure = { message: explanation(error), ...(isCaseMismatch(error) ? { bindingState: "case-mismatch" } : {}) };
        await this.release(state);
        throw error;
      }
    }
    if (inspection.state !== "ready" || !inspection.binding) {
      await this.release(state);
      const message = inspection.state === "unbound" ? "当前案件尚未建立引擎案卷，请先使用案件引擎入口。"
        : inspection.message ?? "当前案件引擎绑定需要处理。";
      throw new ApiError(409, "lexorder_engine_binding_unavailable", message, { bindingState: inspection.state });
    }
    const binding = inspection.binding;
    const identity = digest({ package: resolved.identity, workspace, binding });
    if (state.active?.identity === identity && state.active.connection.isAlive()) return state.active;
    await this.release(state);
    try {
      const launch = await prepareEngineHostConfig({ workspace, configuration, mode: { kind: "case", binding } });
      const connection = await this.ownedConnection(state, launch);
      // Rust can return CASE_MISMATCH as a tool error, before any successful
      // case.info payload. Both paths close the owned connection below.
      await verifyEngineBinding(binding, connection);
      const active: ActiveCase = { identity, binding, fingerprint: launch.fingerprint, connection, lastQuery: null };
      state.active = active;
      state.failure = undefined;
      return active;
    } catch (error) {
      state.failure = { message: explanation(error), ...(isCaseMismatch(error) ? { bindingState: "case-mismatch" } : {}) };
      await this.release(state);
      throw error;
    }
  }

  private async status(workspace: EngineWorkspace): Promise<LexorderEngineStatus> {
    const state = this.state(workspace.id);
    const [resolved, settings, inspection] = await Promise.all([
      this.resolvePackage(workspace.id), readEngineSettings(this.config),
      inspectEngineBinding(workspace, runtimeStorageDir(this.config)),
    ]);
    await this.synchronize(state, resolved);
    const expectedIdentity = inspection.binding ? digest({ package: resolved.identity, workspace, binding: inspection.binding }) : null;
    if (!settings.enabled || inspection.state !== "ready" || (state.active && state.active.identity !== expectedIdentity)) {
      await this.release(state);
    }
    const active = state.active;
    const installation = resolved.installation && active?.connection.serverVersion
      ? { ...resolved.installation, version: active.connection.serverVersion } : resolved.installation;
    const configuration = resolved.configuration && inspection.state === "ready"
      ? { fingerprint: active?.fingerprint ?? resolved.identity } : null;
    return deriveEngineStatus({
      workspaceId: workspace.id, enabled: settings.enabled, installation,
      bindingState: inspection.state === "ready" ? state.failure?.bindingState ?? inspection.state : inspection.state,
      configuration, configurationError: resolved.configurationError ?? state.failure?.message,
      connection: active ? {
        workspaceId: workspace.id, configurationFingerprint: active.fingerprint,
        connectionId: active.connection.connectionId, connectedAt: active.connection.connectedAt,
      } : null,
      lastQuery: active?.lastQuery ?? null,
    });
  }

  /** Read-only except that obsolete processes are released. Never opens/creates a case. */
  readStatus(workspace: EngineWorkspace): Promise<LexorderEngineStatus> {
    return this.locked(workspace.id, () => this.status(workspace));
  }

  /** `stateful` is chosen by a host tool contract, never copied from HTTP input. */
  callTool(workspace: EngineWorkspace, name: string, args: Record<string, unknown>, options: { stateful: boolean }): Promise<unknown> {
    return this.locked(workspace.id, async () => {
      assertBusinessTool(name);
      if (!record(args)) throw new ApiError(400, "lexorder_engine_tool_input", "引擎参数必须为对象。");
      const active = await this.activeCase(workspace, options.stateful);
      const state = this.state(workspace.id);
      const tool = (await active.connection.listTools()).find(item => item.name === name);
      if (!tool) throw new ApiError(404, "lexorder_engine_tool_missing", "当前案件引擎没有这个工具，请刷新可用工具列表。");
      if (Object.hasOwn(args, "caseId") && args.caseId !== active.binding.engineCaseId) {
        throw new ApiError(409, "lexorder_engine_case_argument", "工具参数中的案件编号不属于当前案件。");
      }
      const scoped = requiresCaseId(tool.inputSchema);
      if (options.stateful && !scoped) throw new ApiError(400, "lexorder_engine_tool_scope", "这个工具没有必填的案件编号，请按其实际参数在已初始化案件中调用。");
      const arguments_ = scoped ? { ...args, caseId: active.binding.engineCaseId } : { ...args };
      const revision = this.stopRevision;
      try {
        const result = await active.connection.callTool(name, arguments_);
        if (state.active === active && active.connection.isAlive() && revision === this.stopRevision && isEngineBusinessQuery(name)) {
          active.lastQuery = {
            workspaceId: workspace.id, configurationFingerprint: active.fingerprint,
            connectionId: active.connection.connectionId, succeededAt: new Date().toISOString(), toolName: name,
          };
        }
        return result;
      } catch (error) {
        active.lastQuery = null;
        if (!active.connection.isAlive() || isCaseMismatch(error)) {
          state.failure = { message: explanation(error), ...(isCaseMismatch(error) ? { bindingState: "case-mismatch" } : {}) };
          await this.release(state);
        }
        throw error;
      }
    });
  }

  listTools(workspace: EngineWorkspace): Promise<EngineToolDescriptor[]> {
    return this.locked(workspace.id, async () => {
      const active = await this.activeCase(workspace, false);
      return (await active.connection.listTools()).filter(tool => tool.name !== "case.create" && tool.name !== "case.open");
    });
  }

  rebuild(workspace: EngineWorkspace): Promise<LexorderEngineStatus> {
    return this.locked(workspace.id, async () => {
      await this.activeCase(workspace, true, true);
      return this.status(workspace);
    });
  }

  private async stopConnections(): Promise<void> {
    // Interrupt active calls before waiting for their workspace locks. Opening
    // transports also see stopRevision and close before they can be published.
    const interrupted = await Promise.allSettled([...this.states.values()].map(async state => {
      if (state.owned) await state.owned.close();
      if (state.opening) await state.opening.catch(() => undefined);
    }));
    const released = await Promise.allSettled([...this.states.keys()].map(id => this.locked(id, () => this.release(this.state(id)))));
    const failure = [...interrupted, ...released].find(result => result.status === "rejected");
    if (failure?.status === "rejected") throw failure.reason;
  }

  async setEnabled(enabled: unknown): Promise<LexorderEngineSettings> {
    return this.locked("@engine-settings", async () => {
      const settings = await writeEngineSettings(this.config, enabled);
      if (!settings.enabled) { this.stopRevision += 1; await this.stopConnections(); }
      else for (const id of this.states.keys()) {
        await this.locked(id, async () => { this.state(id).failure = undefined; });
      }
      return settings;
    });
  }

  async closeAll(): Promise<void> {
    this.closed = true;
    this.stopRevision += 1;
    await this.stopConnections();
  }

  /** Removes only imported engine connectors from native OpenCode's projection. */
  projectConnectors<T>(workspaceId: string, connectors: Readonly<Record<string, T>>): Promise<Record<string, T>> {
    return this.locked(workspaceId, async () => {
      const state = this.state(workspaceId);
      const resolved = await this.resolvePackage(workspaceId);
      await this.synchronize(state, resolved);
      // Remembered names cover removal while the native projection still holds
      // an older connector. Persisted imports and other connectors are untouched.
      return Object.fromEntries(Object.entries(connectors).filter(([name]) => !state.names.has(name)));
    });
  }
}

const runtimes = new WeakMap<ServerConfig, LexorderEngineRuntime>();

export function getLexorderEngineRuntime(config: ServerConfig): LexorderEngineRuntime {
  let runtime = runtimes.get(config);
  if (!runtime) { runtime = new LexorderEngineRuntime(config); runtimes.set(config, runtime); }
  return runtime;
}

export function projectLexorderEngineConnectors<T>(
  config: ServerConfig, workspaceId: string, connectors: Readonly<Record<string, T>>,
): Promise<Record<string, T>> {
  return getLexorderEngineRuntime(config).projectConnectors(workspaceId, connectors);
}
