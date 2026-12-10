import { readEigenweltConnection } from "../eigenwelt-connection-store.js";
import { eigenweltHasPremiumModels } from "../eigenwelt-auth.js";
import { eigenweltPlatformUrl } from "../eigenwelt-endpoints.js";
import { EIGENWELT_BOOTSTRAP_PLATFORM_URL } from "../native-shared-values.js";
import { readCachedEigenweltPaidManifest } from "../eigenwelt-paid-manifest.js";
import type { ServerConfig } from "../types.js";

export type SearchModel = { id: string; providerID: string };
export type SearchProvider = { name: "exa" } | { name: "aws"; url: string; apiKey: string; preferredRegion?: "EU" | "US" };

/** Paid access follows the account; only a server-read hosted model supplies a region preference. */
export async function searchProvider(config: ServerConfig, readModel?: () => Promise<SearchModel | undefined>): Promise<SearchProvider> {
  const connection = await readEigenweltConnection(config);
  if (!eigenweltHasPremiumModels(connection.entitlements)) return { name: "exa" };
  // A firm's own team platform (Settings → 团队平台, or EIGENWELT_PLATFORM_URL) hands out models but
  // serves no web search: only the hosted platform does.
  if (eigenweltPlatformUrl() !== EIGENWELT_BOOTSTRAP_PLATFORM_URL.replace(/\/+$/, "")) return { name: "exa" };
  const manifest = await readCachedEigenweltPaidManifest(config);
  if (!manifest) throw new Error("Sign in again to restore your paid web search connection.");
  const url = new URL(manifest.baseURL);
  if (url.username || url.password || url.search || url.hash ||
      (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))))
    throw new Error("The paid web search gateway URL is invalid.");
  url.pathname = url.pathname.replace(/\/v1\/?$/, "").replace(/\/$/, "") + "/v1/web/search";
  const model = await readModel?.();
  const region = model?.providerID === "eigenwelt" ? manifest.models.find(item => item.id === model.id)?.region : undefined;
  return { name: "aws", url: url.href, apiKey: manifest.apiKey,
    ...(region === "EU" || region === "US" ? { preferredRegion: region } : {}) };
}
