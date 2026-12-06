import { unlink } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { OAuthVault, oauthVaultPath } from "../../file-storage/oauth/vault.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import type { ServerConfig } from "../../types.js";
import { isMissingFile, readJson } from "../json-store.js";
import { lexorderSettingsPath } from "../settings-path.js";
import { readOaMapping } from "./mapping.js";
import { requireOaRemoteId } from "./remote-id.js";
import {
  OaAuthInputSchema, OaSettingsFieldsSchema, OaSettingsInputSchema,
  type OaSettingsInput, type OaSettingsView,
} from "./schema.js";

export type OaConfig = Pick<ServerConfig, "configPath" | "readOnly" | "projectStorageMigrating">;
const StoredSettingsSchema = OaSettingsFieldsSchema.extend({
  version: z.literal(1), revision: z.number().int().nonnegative(),
  auth: OaAuthInputSchema.extend({ secret: z.string().max(8192) }),
});
export type OaSettings = z.infer<typeof StoredSettingsSchema>;
export const oaSettingsPath = (config: Pick<ServerConfig, "configPath">) => lexorderSettingsPath(config, "oa-settings.json");
const oaSettingsEntry = "lexorder.oa.settings.v1";
const settingsUnreadable = () => new ApiError(500, "lexorder_oa_settings",
  "OA 设置无法读取或迁移，请检查服务器保管库与原有加密密钥；原设置不会被重置。");

export function requireOaWritable(config: OaConfig) {
  if (config.readOnly || config.projectStorageMigrating) {
    throw new ApiError(403, "lexorder_oa_read_only", "当前服务只读或正在迁移案件，暂时无法同步 OA。");
  }
}

function emptySettings(): OaSettings {
  return {
    version: 1, revision: 0, enabled: false, baseUrl: "", pushPath: "/api/cases", pullPath: "/api/cases",
    pushMethod: "PUT", pushEnabled: false, pullEnabled: false, intervalMinutes: 30,
    mappingId: "generic-rest", timeoutSeconds: 30, maxAttempts: 3,
    auth: { kind: "none", username: "", headerName: "X-API-Key", keyId: "",
      signatureHeader: "X-OA-Signature", timestampHeader: "X-OA-Timestamp", secret: "" },
  };
}

/** Caller holds oaSettingsPath's lock; migration and updates must share that lock. */
async function readOaSettingsLocked(config: Pick<ServerConfig, "configPath">): Promise<OaSettings> {
  try {
    const vault = new OAuthVault(oauthVaultPath(config));
    await vault.ready();
    const stored = await vault.getEntry(oaSettingsEntry, StoredSettingsSchema);
    const legacy = await readJson(oaSettingsPath(config));
    if (legacy === undefined) return stored ?? emptySettings();

    const parsed = StoredSettingsSchema.parse(legacy);
    // Recover a crash between encryption and removal only when both copies agree.
    // A different plaintext copy may be a restored backup or an older app's write.
    if (stored && !isDeepStrictEqual(stored, parsed)) throw settingsUnreadable();
    if (!stored) await vault.setEntry(oaSettingsEntry, StoredSettingsSchema, parsed);
    const verified = await vault.getEntry(oaSettingsEntry, StoredSettingsSchema);
    if (!verified || !isDeepStrictEqual(verified, parsed)) throw settingsUnreadable();
    await unlink(oaSettingsPath(config)).catch((error: unknown) => {
      if (!isMissingFile(error)) throw error;
    });
    return verified;
  } catch {
    // Never return raw schema input, credential values or decryption errors.
    throw settingsUnreadable();
  }
}

/** The JSON path is now only the legacy migration source and logical lock key. */
export function readOaSettings(config: Pick<ServerConfig, "configPath">): Promise<OaSettings> {
  return withFileWriteLock(oaSettingsPath(config), () => readOaSettingsLocked(config));
}

export function oaSettingsView(settings: OaSettings): OaSettingsView {
  const { version: _version, auth, ...view } = settings;
  const { secret, ...publicAuth } = auth;
  return { ...view, auth: { ...publicAuth, configured: auth.kind === "none" || secret.length > 0 } };
}
export async function getOaSettings(config: Pick<ServerConfig, "configPath">): Promise<OaSettingsView> {
  return oaSettingsView(await readOaSettings(config));
}

/** Base path follows URL rules: leading / is origin-relative; a relative path uses baseUrl/. */
export function oaEndpoint(settings: Pick<OaSettings, "baseUrl" | "pushPath" | "pullPath">, direction: "push" | "pull", remoteId?: string): URL {
  try {
    const base = new URL(settings.baseUrl);
    if (!["http:", "https:"].includes(base.protocol) || base.username || base.password || base.search || base.hash) throw new Error();
    const path = direction === "push" ? settings.pushPath : settings.pullPath;
    if (!path || (direction === "pull" && path.includes("{id}"))) throw new Error();
    const url = new URL(path.replaceAll("{id}", encodeURIComponent(requireOaRemoteId(remoteId ?? "case-id"))), base.href.replace(/\/?$/, "/"));
    if (url.origin !== base.origin || url.username || url.password || url.hash || /[{}]/.test(url.href)) throw new Error();
    return url;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "lexorder_oa_endpoint", "请填写完整的 HTTP 或 HTTPS 基础地址及同一服务内的接口路径；拉取路径不能含 {id}。");
  }
}

function validateAuth(settings: OaSettings) {
  const auth = settings.auth;
  if (/[\r\n]/.test(auth.secret + auth.username + auth.keyId)) {
    throw new ApiError(400, "lexorder_oa_auth", "鉴权字段不能包含换行。");
  }
  if (auth.kind === "basic" && (auth.username.includes(":") || !auth.username.trim())) {
    throw new ApiError(400, "lexorder_oa_auth", "Basic 鉴权需要用户名，用户名不能包含冒号。");
  }
  if ((["bearer", "header"].includes(auth.kind) && /[^\u0020-\u00ff]/.test(auth.secret)) ||
    (auth.kind === "signature" && /[^\u0020-\u00ff]/.test(auth.keyId))) {
    throw new ApiError(400, "lexorder_oa_auth", "请求头中的令牌、请求头值或密钥标识含有不支持的字符，请核对 OA 提供的凭据。");
  }
  const reserved = new Set(["host", "content-length", "content-type", "transfer-encoding", "connection", "accept", "idempotency-key"]);
  const names = auth.kind === "header" ? [auth.headerName] : auth.kind === "signature"
    ? [auth.signatureHeader, auth.timestampHeader, "X-OA-Key-Id"] : [];
  if (new Set(names.map(name => name.toLowerCase())).size !== names.length || names.some(name => reserved.has(name.toLowerCase()))) {
    throw new ApiError(400, "lexorder_oa_auth", "自定义鉴权头不能重复或占用 HTTP 内容、连接及幂等请求头。");
  }
  if (auth.kind !== "none" && !auth.secret) throw new ApiError(400, "lexorder_oa_auth", "请填写所选鉴权方式的凭据。");
}

export async function saveOaSettings(config: OaConfig, input: OaSettingsInput): Promise<OaSettingsView> {
  requireOaWritable(config);
  const result = OaSettingsInputSchema.safeParse(input);
  if (!result.success) throw new ApiError(400, "lexorder_oa_input", "请核对 OA 地址、鉴权、映射和同步间隔。");
  return withFileWriteLock(oaSettingsPath(config), async () => {
    const current = await readOaSettingsLocked(config);
    const { expectedRevision, auth, ...fields } = result.data;
    if (current.revision !== expectedRevision) throw new ApiError(409, "lexorder_oa_revision", "OA 设置已更新，请重新加载后保存。");
    const retained = current.auth.kind === auth.kind ? current.auth.secret : "";
    const next: OaSettings = {
      ...fields, version: 1, revision: current.revision + 1,
      auth: { ...auth, secret: auth.kind === "none" ? "" : auth.secret || retained },
    };
    if (next.baseUrl || next.enabled) {
      oaEndpoint(next, "push"); oaEndpoint(next, "pull");
    }
    if (next.enabled || next.auth.kind !== "none") validateAuth(next);
    await readOaMapping(config, next.mappingId);
    requireOaWritable(config);
    try {
      const vault = new OAuthVault(oauthVaultPath(config));
      await vault.ready();
      await vault.setEntry(oaSettingsEntry, StoredSettingsSchema, next);
    } catch {
      throw new ApiError(500, "lexorder_oa_settings", "OA 设置未能保存到保管库，请检查原有加密密钥和服务器配置目录。");
    }
    return oaSettingsView(next);
  });
}
