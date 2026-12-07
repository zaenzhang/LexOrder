import { basename, join } from "node:path";
import { z } from "zod";
import { announceSyncChange } from "../../app-sync-events.js";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import type { ServerConfig } from "../../types.js";
import { readJson, writeJson } from "../json-store.js";
import { lexorderSettingsPath } from "../settings-path.js";
import { WatchAuthorizationUpdateSchema, WatchGrantsSchema, type WatchAuthorizationUpdate } from "./authorization-schema.js";

const schema = z.strictObject({ version: z.literal(1), revision: z.number().int().nonnegative().safe(), grants: WatchGrantsSchema });
const pathFor = (config: Pick<ServerConfig, "configPath">) => join(lexorderSettingsPath(config, "watch-authorization"), basename(config.configPath || "default") + ".json");

export async function readWatchAuthorization(config: Pick<ServerConfig, "configPath">) {
  try {
    const saved = await readJson(pathFor(config));
    return schema.parse(saved ?? { version: 1, revision: 0, grants: { kdniao: [], kuaidi100: [], yuandian: [] } });
  } catch { throw new ApiError(503, "lexorder_watch_authorization", "无法读取外部查询授权，本次不会自动查询。请检查服务器存储后重试。"); }
}

export async function updateWatchAuthorization(config: ServerConfig, input: WatchAuthorizationUpdate, available: readonly string[]) {
  if (config.readOnly) throw new ApiError(403, "read_only", "服务器为只读，无法保存外部查询授权。");
  const parsed = WatchAuthorizationUpdateSchema.parse(input);
  if (parsed.workspaceIds.some(id => !available.includes(id))) throw new ApiError(403, "lexorder_watch_case", "仅可授权当前可访问的案件。");
  return withFileWriteLock(pathFor(config), async () => {
    const current = await readWatchAuthorization(config);
    if (parsed.expectedRevision !== current.revision) throw new ApiError(409, "lexorder_watch_authorization_changed", "案件授权已在另一窗口更改，请刷新后再保存。");
    const ids = [...parsed.workspaceIds].sort();
    if (JSON.stringify([...current.grants[parsed.service]].sort()) === JSON.stringify(ids)) return current;
    const next = { ...current, revision: current.revision + 1, grants: { ...current.grants, [parsed.service]: ids } };
    await writeJson(pathFor(config), next);
    announceSyncChange(config, "policy");
    return next;
  });
}
