import { MAINLAND_JURISDICTION } from "../mainland.js";
import type { CnTranscriptionChunk, CnTranscriptionProviderId, CnTranscriptionResult, CnTranscriptionService,
  CnTranscriptionStatus } from "@legalwork/types/lexorder-transcription";
import { providerBaseURL, readStoredProviderApiKey } from "../../custom-provider-model-refresh.js";
import { ApiError } from "../../errors.js";
import { readRuntimeOpencodeConfig } from "../../runtime-opencode-config-store.js";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import { DASHSCOPE_TRANSCRIPTION_MODEL_ID, dashscopeEndpoint, dashscopeRegion, transcribeDashscope,
  type DashscopeConnection } from "./dashscope.js";

const PROVIDER_ID = "lexorder-dashscope";

export type CnTranscriptionAdapter = {
  id: CnTranscriptionProviderId;
  status: () => Promise<CnTranscriptionService>;
  transcribe: (input: CnTranscriptionChunk, signal?: AbortSignal) => Promise<CnTranscriptionResult>;
};

export type CnTranscriptionSettingsReader = {
  /** The integration supplies the same merged definition used by model settings. */
  readProviders?: (workspace: WorkspaceInfo) => Promise<Record<string, unknown>>;
};

function unimplemented(id: "iflytek" | "tencent"): CnTranscriptionService {
  return { id, modelId: `lexorder-${id}-asr`, name: id === "iflytek" ? "讯飞转写" : "腾讯云转写",
    endpoint: null, domain: null, region: "unknown", configured: false, available: false, reason: "适配位已预留，尚未接入。" };
}

async function savedDashscope(config: ServerConfig, reader: CnTranscriptionSettingsReader) {
  // Recorder and voice are host-scoped. Match the existing host voice default,
  // instead of selecting an arbitrary case's credential or resurrecting auth.json.
  const workspace = config.workspaces[0];
  if (!workspace) return null;
  const providers = reader.readProviders ? await reader.readProviders(workspace)
    : (await readRuntimeOpencodeConfig(config, workspace.id)).providers ?? {};
  const provider: unknown = providers[PROVIDER_ID];
  const baseURL = providerBaseURL(provider);
  if (!baseURL) return null;
  return { workspace, provider, baseURL };
}

/** Local configuration only: no upstream status request and no audio sent. */
export async function readCnTranscriptionDestination(config: ServerConfig, reader: CnTranscriptionSettingsReader = {}): Promise<{
  providerId: string; endpoint: string | null; domain: string | null; region: typeof MAINLAND_JURISDICTION | "unknown"; configured: boolean;
}> {
  const saved = await savedDashscope(config, reader);
  if (!saved) return { providerId: PROVIDER_ID, endpoint: null, domain: null, region: "unknown", configured: false };
  try {
    const url = dashscopeEndpoint(saved.baseURL);
    return { providerId: PROVIDER_ID, endpoint: url.toString(), domain: url.hostname, region: dashscopeRegion(url.hostname), configured: true };
  } catch {
    return { providerId: PROVIDER_ID, endpoint: null, domain: null, region: "unknown", configured: true };
  }
}

/** A registry allows future Tencent/Xunfei adapters without changing callers. */
export function createCnTranscriptionRegistry(config: ServerConfig, reader: CnTranscriptionSettingsReader = {}) {
  const adapters = new Map<CnTranscriptionProviderId, CnTranscriptionAdapter>();
  const connection = async (): Promise<DashscopeConnection> => {
    const saved = await savedDashscope(config, reader);
    if (!saved) throw new ApiError(409, "transcription_not_configured", "请先在模型连接中添加阿里云百炼预设。");
    // Validate before reading a secret; a request never supplies an endpoint/key.
    dashscopeEndpoint(saved.baseURL);
    const apiKey = await readStoredProviderApiKey(config, PROVIDER_ID, saved.provider, saved.workspace);
    if (!apiKey.trim()) throw new ApiError(409, "transcription_key_missing", "请在阿里云百炼模型连接中填写 API 密钥。");
    return { baseURL: saved.baseURL, apiKey };
  };
  const register = (adapter: CnTranscriptionAdapter) => {
    if (adapters.has(adapter.id)) throw new Error(`重复的转写适配器：${adapter.id}`);
    adapters.set(adapter.id, adapter);
  };
  register({
    id: "dashscope",
    status: async () => {
      const base: CnTranscriptionService = { id: "dashscope", modelId: DASHSCOPE_TRANSCRIPTION_MODEL_ID,
        name: "阿里云百炼", endpoint: null, domain: null, region: "unknown", configured: false, available: false, reason: null };
      try {
        const saved = await savedDashscope(config, reader);
        if (!saved) throw new ApiError(409, "transcription_not_configured", "请先在模型连接中添加阿里云百炼预设。");
        base.configured = true;
        const url = dashscopeEndpoint(saved.baseURL);
        base.endpoint = url.toString();
        base.domain = url.hostname;
        base.region = dashscopeRegion(url.hostname);
        const apiKey = await readStoredProviderApiKey(config, PROVIDER_ID, saved.provider, saved.workspace);
        if (!apiKey.trim()) throw new ApiError(409, "transcription_key_missing", "请在阿里云百炼模型连接中填写 API 密钥。");
        return { ...base, available: true };
      } catch (error) {
        return { ...base, reason: error instanceof ApiError ? error.message : "无法读取百炼模型连接，请检查模型设置。" };
      }
    },
    transcribe: async (input, signal) => {
      signal?.throwIfAborted();
      return transcribeDashscope(await connection(), input, signal);
    },
  });
  return {
    register,
    status: async (): Promise<CnTranscriptionStatus> => ({ services: await Promise.all([
      adapters.get("dashscope")?.status(), adapters.get("iflytek")?.status() ?? unimplemented("iflytek"),
      adapters.get("tencent")?.status() ?? unimplemented("tencent"),
    ]).then(items => items.filter((item): item is CnTranscriptionService => item !== undefined)), error: null }),
    transcribe: async (input: CnTranscriptionChunk, signal?: AbortSignal): Promise<CnTranscriptionResult> => {
      const adapter = adapters.get(input.provider);
      if (!adapter) throw new ApiError(400, "transcription_adapter_unavailable", "此转写服务尚未接入，请选择已可用的服务。");
      return adapter.transcribe(input, signal);
    },
  };
}

export function readCnTranscriptionStatus(config: ServerConfig): Promise<CnTranscriptionStatus> {
  return createCnTranscriptionRegistry(config).status();
}
