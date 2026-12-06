import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import type { ServerConfig } from "../../types.js";
import { readJson, writeJson } from "../json-store.js";
import { MatterFactsPatchSchema, MatterFactsSchema } from "../schema.js";
import { lexorderSettingsPath } from "../settings-path.js";
import { OaConflictSchema, OaSyncRecordSchema, OaUnmatchedSchema, type OaMapping, type OaSyncRecord } from "./schema.js";
import type { OaSettings } from "./settings.js";

const fingerprint = z.string().regex(/^[a-f0-9]{64}$/);
const bindingSchema = z.strictObject({
  workspaceId: z.string().min(1).max(200), remoteId: z.string().min(1).max(500).optional(),
  base: MatterFactsPatchSchema,
  observedFingerprint: fingerprint.optional(), failedFingerprint: fingerprint.optional(),
  needsPush: z.boolean().optional(),
});
export type OaBinding = z.infer<typeof bindingSchema>;
const pushJobSchema = z.strictObject({
  id: z.uuid(), workspaceId: z.string().min(1).max(200), remoteId: z.string().min(1).max(500),
  facts: MatterFactsSchema, fingerprint,
  attempt: z.number().int().nonnegative(), nextAttemptAt: z.iso.datetime(),
  trigger: z.enum(["manual", "change"]),
});
export type OaPushJob = z.infer<typeof pushJobSchema>;
const stateSchema = z.strictObject({
  version: z.literal(1),
  baselineReady: z.boolean().default(false),
  bindings: z.array(bindingSchema).max(10000),
  conflicts: z.array(OaConflictSchema).max(10000),
  unmatched: z.array(OaUnmatchedSchema).max(10000),
  jobs: z.array(pushJobSchema).max(1000),
});
export type OaState = z.infer<typeof stateSchema>;
type SettingsConfig = Pick<ServerConfig, "configPath">;

export const digestOaValue = (value: unknown) => createHash("sha256").update(JSON.stringify(value), "utf8").digest("hex");
/** Changing server, endpoint or mapping never reuses another system's case identifiers/baselines. */
export function oaConnectionKey(settings: OaSettings, mapping: OaMapping): string {
  return digestOaValue([settings.baseUrl, settings.pushPath, settings.pullPath, settings.pushMethod, settings.auth, mapping]);
}
export const oaStatePath = (config: SettingsConfig, key: string) => {
  fingerprint.parse(key);
  return lexorderSettingsPath(config, `oa-state-${key}.json`);
};
export const oaOperationPath = (config: SettingsConfig) => lexorderSettingsPath(config, "oa-operation");
const oaHistoryPath = (config: SettingsConfig) => lexorderSettingsPath(config, "oa-history.json");

export async function readOaState(config: SettingsConfig, key: string): Promise<OaState> {
  const saved = await readJson(oaStatePath(config, key)).catch(() => {
    throw new ApiError(500, "lexorder_oa_state", "OA 同步进度无法读取，请检查服务器配置文件。");
  });
  if (saved === undefined) return { version: 1, baselineReady: false, bindings: [], conflicts: [], unmatched: [], jobs: [] };
  const parsed = stateSchema.safeParse(saved);
  if (!parsed.success) throw new ApiError(500, "lexorder_oa_state", "OA 同步进度格式不正确，未重置已保存的关联或冲突。");
  return parsed.data;
}

/** Caller holds oaOperationPath. Open conflicts are never pruned to make room. */
export async function writeOaState(config: SettingsConfig, key: string, state: OaState): Promise<void> {
  const resolved = state.conflicts.filter(item => item.state === "resolved").slice(-200);
  const open = state.conflicts.filter(item => item.state === "open");
  const parsed = stateSchema.safeParse({ ...state, conflicts: [...resolved, ...open] });
  if (!parsed.success) throw new ApiError(409, "lexorder_oa_capacity", "OA 待同步记录或未处理冲突过多，请处理后继续。");
  await writeJson(oaStatePath(config, key), parsed.data);
}

export async function readOaHistory(config: SettingsConfig): Promise<OaSyncRecord[]> {
  const saved = await readJson(oaHistoryPath(config)).catch(() => {
    throw new ApiError(500, "lexorder_oa_history", "OA 同步记录无法读取，请检查服务器配置文件。");
  });
  if (saved === undefined) return [];
  const parsed = z.array(OaSyncRecordSchema).max(20).safeParse(saved);
  if (!parsed.success) throw new ApiError(500, "lexorder_oa_history", "OA 同步记录格式不正确。");
  return parsed.data;
}

export async function recordOaSync(config: SettingsConfig, fields: Omit<OaSyncRecord, "id" | "at">): Promise<OaSyncRecord> {
  return withFileWriteLock(oaHistoryPath(config), async () => {
    const record = OaSyncRecordSchema.parse({ ...fields, id: randomUUID(), at: new Date().toISOString() });
    const history = await readOaHistory(config);
    await writeJson(oaHistoryPath(config), [record, ...history].slice(0, 20));
    return record;
  });
}
