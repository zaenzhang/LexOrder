import { z } from "zod";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import type { ServerConfig } from "../../types.js";
import type { TrackExpressOptions } from "../express/track.js";
import { readJson, writeJson } from "../json-store.js";
import { lexorderSettingsPath } from "../settings-path.js";

export const WatchCredentialsPatchSchema = z.strictObject({
  kdniaoBusinessId: z.string().trim().max(512).optional(), kdniaoApiKey: z.string().trim().max(512).optional(),
  kuaidi100Customer: z.string().trim().max(512).optional(), kuaidi100Key: z.string().trim().max(512).optional(),
  yuandianApiKey: z.string().trim().max(512).optional(),
});
const pathFor = (config: Pick<ServerConfig, "configPath">) => lexorderSettingsPath(config, "matter-watch-settings.json");

export async function readP6Settings(config: Pick<ServerConfig, "configPath">) {
  return WatchCredentialsPatchSchema.parse(await readJson(pathFor(config)) ?? {});
}

export async function patchWatchCredentials(config: ServerConfig, input: z.infer<typeof WatchCredentialsPatchSchema>) {
  if (config.readOnly) throw new ApiError(403, "read_only", "服务器为只读，无法保存服务凭据。");
  const patch = WatchCredentialsPatchSchema.parse(input);
  return withFileWriteLock(pathFor(config), async () => {
    const saved = { ...await readP6Settings(config), ...patch };
    await writeJson(pathFor(config), saved);
  });
}

export async function p6ExpressOptions(config: Pick<ServerConfig, "configPath">): Promise<Pick<TrackExpressOptions, "kdniao" | "kuaidi100">> {
  const saved = await readP6Settings(config);
  const requestType = process.env.KDNIAO_TRACK_REQUEST_TYPE?.trim();
  return {
    kdniao: saved.kdniaoBusinessId && saved.kdniaoApiKey ? {
      businessId: saved.kdniaoBusinessId, apiKey: saved.kdniaoApiKey,
      requestType: requestType === "1002" || requestType === "8001" ? requestType : "8002",
      jdCustomerCode: process.env.KDNIAO_JD_CUSTOMER_CODE?.trim(),
    } : undefined,
    kuaidi100: saved.kuaidi100Customer && saved.kuaidi100Key ? { customer: saved.kuaidi100Customer, key: saved.kuaidi100Key } : undefined,
  };
}
