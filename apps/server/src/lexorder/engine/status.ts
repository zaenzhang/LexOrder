import type {
  EngineBindingState,
  LexorderEngineInstallation,
  LexorderEngineSettings,
  LexorderEngineStatus,
} from "@legalwork/types/lexorder-engine";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { readJson, writeJson } from "../json-store.js";
import { lexorderSettingsPath } from "../settings-path.js";

type SettingsLocation = { configPath?: string };

/** No file is written merely by opening settings. A missing preference means on. */
export async function readEngineSettings(config: SettingsLocation): Promise<LexorderEngineSettings> {
  let saved: unknown;
  try { saved = await readJson(lexorderSettingsPath(config, "engine-settings.json")); }
  catch { throw new ApiError(503, "lexorder_engine_settings_unreadable", "引擎设置无法读取，请检查配置文件。"); }
  if (saved === undefined) return { version: 1, enabled: true };
  if (!saved || typeof saved !== "object" || Array.isArray(saved)
    || !("version" in saved) || saved.version !== 1
    || !("enabled" in saved) || typeof saved.enabled !== "boolean") {
    throw new ApiError(400, "lexorder_engine_settings_invalid", "引擎设置无法读取，请检查配置文件。");
  }
  return { version: 1, enabled: saved.enabled };
}

/** This preference is independent of package installation and case materials. */
export async function writeEngineSettings(config: SettingsLocation, enabled: unknown): Promise<LexorderEngineSettings> {
  if (typeof enabled !== "boolean") {
    throw new ApiError(400, "lexorder_engine_settings_invalid", "引擎开关必须为开启或关闭。");
  }
  const path = lexorderSettingsPath(config, "engine-settings.json");
  return withFileWriteLock(path, async () => {
    const settings: LexorderEngineSettings = { version: 1, enabled };
    await writeJson(path, settings);
    return settings;
  });
}

/** These observations come from the existing workspace-scoped MCP connection. */
export type EngineConnectionObservation = {
  workspaceId: string;
  configurationFingerprint: string;
  /** A fresh identity for every stdio process, including reconnects. */
  connectionId: string;
  connectedAt: string;
};

export type EngineQueryObservation = {
  workspaceId: string;
  configurationFingerprint: string;
  connectionId: string;
  succeededAt: string;
  /** Only record after a tools/call returned a successful business result. */
  toolName: string;
};

export type EngineStatusObservation = {
  workspaceId: string;
  enabled: boolean;
  installation: LexorderEngineInstallation | null;
  bindingState: EngineBindingState;
  /** Must change with package, target, roots, case binding or host config. */
  configuration: { fingerprint: string } | null;
  connection: EngineConnectionObservation | null;
  lastQuery: EngineQueryObservation | null;
  configurationError?: string;
  /** Connection readiness is independent of the optional model runtime. */
  executionConfigured?: boolean;
};

const connectionOnlyTools = new Set([
  "initialize", "server/discover", "ping", "tools/list", "case.info", "case.open", "case.create", "request.status",
]);

export function isEngineBusinessQuery(toolName: string): boolean {
  return Boolean(toolName.trim()) && !connectionOnlyTools.has(toolName);
}

/** A handshake or a saved timestamp alone is never evidence of a real query. */
export function deriveEngineStatus(input: EngineStatusObservation): LexorderEngineStatus {
  const localCaseAvailable = input.bindingState === "ready" || input.bindingState === "unbound";
  const configured = input.installation !== null && localCaseAvailable
    && Boolean(input.configuration?.fingerprint) && !input.configurationError;
  const connected = input.enabled && configured && input.connection !== null
    && input.connection.workspaceId === input.workspaceId
    && Boolean(input.connection.connectionId)
    && input.connection.configurationFingerprint === input.configuration?.fingerprint
    && Number.isFinite(Date.parse(input.connection.connectedAt));
  const querySucceeded = connected && input.lastQuery !== null && input.connection !== null
    && input.lastQuery.workspaceId === input.workspaceId
    && input.lastQuery.configurationFingerprint === input.configuration?.fingerprint
    && input.lastQuery.connectionId === input.connection.connectionId
    && isEngineBusinessQuery(input.lastQuery.toolName)
    && Number.isFinite(Date.parse(input.lastQuery.succeededAt))
    && Date.parse(input.lastQuery.succeededAt) >= Date.parse(input.connection.connectedAt);
  const needsConfiguration = Boolean(input.configurationError) || !localCaseAvailable
    || (input.enabled && input.configuration !== null && !connected);
  const phase = input.installation === null ? "not-installed"
    : querySucceeded ? "query-succeeded"
    : connected ? "connected"
    : needsConfiguration ? "needs-configuration"
    : "installed";

  let message = "首次使用引擎工具时，将为本案件准备独立配置。";
  if (input.installation === null) message = "未安装引擎包，其他功能可以照常使用。";
  else if (!input.enabled) message = "引擎已关闭，已有绑定和材料保留。";
  else if (input.bindingState === "missing-local-case") message = "引擎案卷不在本机，可在本机重建。";
  else if (input.bindingState === "case-mismatch") message = "引擎案件编号与绑定不一致，请检查当前案件的配置。";
  else if (input.bindingState === "invalid-binding") message = "案件的引擎绑定无法读取，请检查绑定文件。";
  else if (input.configurationError) message = input.configurationError;
  else if (querySucceeded) message = "本案件已通过当前连接完成实际查询。";
  else if (connected) message = "引擎已连接，尚未完成实际查询。";
  else if (configured) message = "本案件已配置，等待引擎连接。";

  if (input.enabled && input.installation && localCaseAvailable && !input.configurationError
    && input.executionConfigured === false) {
    message += " 模型执行未配置，可使用无需模型的操作；模型运行前需配置真实目标和 Goose。";
  }

  return {
    workspaceId: input.workspaceId, enabled: input.enabled, phase,
    installation: input.installation, bindingState: input.bindingState,
    configured, connected, querySucceeded,
    connectedAt: connected && input.connection ? input.connection.connectedAt : null,
    lastQueryAt: querySucceeded && input.lastQuery ? input.lastQuery.succeededAt : null,
    lastQueryTool: querySucceeded && input.lastQuery ? input.lastQuery.toolName : null,
    message,
  };
}

