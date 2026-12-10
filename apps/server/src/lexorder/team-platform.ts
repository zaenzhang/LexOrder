import { readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { z } from "zod";
import { readEigenweltConnection } from "../eigenwelt-connection-store.js";
import { eigenweltPlatformUrl, setStoredEigenweltPlatformUrl } from "../eigenwelt-endpoints.js";
import { ApiError } from "../errors.js";
import { withFileWriteLock } from "../file-write-lock.js";
import { EIGENWELT_BOOTSTRAP_PLATFORM_URL } from "../native-shared-values.js";
import { addRoute, type Route } from "../routes/registry.js";
import type { ServerConfig } from "../types.js";
import { writeJson } from "./json-store.js";
import { lexorderSettingsPath } from "./settings-path.js";

type ConfigLocation = Pick<ServerConfig, "configPath">;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const SavedSchema = z.object({ url: z.string() });
const InputSchema = z.object({ url: z.string().max(2048) });

const settingsFile = (config: ConfigLocation) => lexorderSettingsPath(config, "team-platform.json");

/** A firm platform address: https (http only on this computer), no account, query or fragment, no trailing slash. */
export function normalizeTeamPlatformUrl(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  const url = URL.parse(value.includes("://") ? value : "https://" + value);
  if (!url || url.username || url.password || url.search || url.hash) return null;
  if (url.protocol !== "https:" && !(url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname))) return null;
  return (url.origin + url.pathname).replace(/\/+$/, "");
}

/** The platform the sign-in uses; null while it is the upstream default. */
export function teamPlatformView(): { url: string | null } {
  const url = eigenweltPlatformUrl();
  return { url: url === EIGENWELT_BOOTSTRAP_PLATFORM_URL ? null : url };
}

/** Apply the saved address at start-up, before any sign-in or sync reads it. */
export function loadTeamPlatformUrl(config: ConfigLocation): void {
  let saved: unknown;
  try {
    saved = JSON.parse(readFileSync(settingsFile(config), "utf8"));
  } catch {
    saved = undefined;
  }
  const parsed = SavedSchema.safeParse(saved);
  setStoredEigenweltPlatformUrl((parsed.success && normalizeTeamPlatformUrl(parsed.data.url)) || undefined);
}

export async function writeTeamPlatformUrl(config: ConfigLocation, url: string | null): Promise<void> {
  const path = settingsFile(config);
  await withFileWriteLock(path, () => url ? writeJson(path, { url }) : rm(path, { force: true }));
  setStoredEigenweltPlatformUrl(url ?? undefined);
}

async function assertReachable(url: string): Promise<void> {
  try {
    const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
    await response.body?.cancel();
  } catch {
    throw new ApiError(502, "lexorder_team_platform_unreachable", "无法连接团队平台，请检查地址和网络。");
  }
}

/** Settings → 团队平台: the firm's own platform address; sign-in itself is the upstream Eigenwelt flow. */
export function registerTeamPlatformRoutes(routes: Route[], config: ServerConfig): void {
  loadTeamPlatformUrl(config);
  const response = (value: unknown) => Response.json(value, { headers: { "Cache-Control": "no-store" } });
  addRoute(routes, "GET", "/lexorder/team-platform", "host", async () => response(teamPlatformView()));
  addRoute(routes, "PUT", "/lexorder/team-platform", "host", async ctx => {
    const parsed = InputSchema.safeParse(await ctx.request.json().catch(() => null));
    const typed = parsed.success ? parsed.data.url.trim() : "";
    const url = typed ? normalizeTeamPlatformUrl(typed) : null;
    if (!parsed.success || (typed && !url)) {
      throw new ApiError(400, "lexorder_team_platform_url", "地址须以 https:// 开头，且不含账号或密码。");
    }
    if (url !== teamPlatformView().url) {
      const connection = await readEigenweltConnection(config);
      if (connection.platformToken || connection.refreshToken || connection.entitlements) {
        throw new ApiError(409, "lexorder_team_platform_signed_in", "请先退出登录，再更改团队平台地址。");
      }
    }
    if (url) await assertReachable(url);
    await writeTeamPlatformUrl(config, url);
    return response(teamPlatformView());
  });
}
