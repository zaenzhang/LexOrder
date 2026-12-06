import { readFileSync } from "node:fs";
import type { ServerConfig } from "../../types.js";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { isMissingFile, readJson, writeJson } from "../json-store.js";
import { lexorderSettingsPath } from "../settings-path.js";
import type { BillingSettings } from "./schema.js";

type SettingsConfig = Pick<ServerConfig, "configPath">;
let serverConfig: SettingsConfig = {};
const settingsPath = (config: SettingsConfig) => lexorderSettingsPath(config, "billing-settings.json");

/** Called once by the billing route registration, before native import/template requests. */
export function configureBillingSettings(config: SettingsConfig): void {
  serverConfig = { configPath: config.configPath };
}

export async function readBillingSettings(config: SettingsConfig): Promise<BillingSettings> {
  const { BillingSettingsSchema } = await import("./schema.js");
  return BillingSettingsSchema.parse(await readJson(settingsPath(config)) ?? {});
}

/** The two native consumers are synchronous. Read the same persisted settings file. */
export function defaultBillingCurrency(): BillingSettings["defaultCurrency"] {
  try {
    const saved: unknown = JSON.parse(readFileSync(settingsPath(serverConfig), "utf8"));
    if (typeof saved !== "object" || saved === null || Array.isArray(saved)) throw new Error("Invalid billing settings");
    if (!("defaultCurrency" in saved)) return "CNY";
    const currency = saved.defaultCurrency;
    if (currency === "CNY" || currency === "EUR" || currency === "USD" || currency === "HKD" || currency === "GBP") return currency;
    throw new Error("Unsupported billing currency");
  } catch (error) {
    if (isMissingFile(error)) return "CNY";
    throw new ApiError(503, "billing_settings_unreadable", "无法读取律所计费设置，请检查设置文件后重试。");
  }
}

export async function writeBillingSettings(config: SettingsConfig, input: unknown): Promise<BillingSettings> {
  const { BillingSettingsSchema } = await import("./schema.js");
  const settings = BillingSettingsSchema.parse(input);
  const path = settingsPath(config);
  return withFileWriteLock(path, async () => { await writeJson(path, settings); return settings; });
}

