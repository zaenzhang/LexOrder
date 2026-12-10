import { homedir } from "node:os";
import path from "node:path";

import { LEXORDER_APP_NAME, LEXORDER_DEV_APP_NAME } from "./lexorder-brand.mjs";
export { LEXORDER_APP_NAME, LEXORDER_DEV_APP_NAME } from "./lexorder-brand.mjs";
export const LEXORDER_APP_ID = "com.lexorder.app";
export const LEXORDER_DEV_APP_ID = "com.lexorder.app.dev";
export const LEXORDER_PROTOCOL = "lexorder";
export const LEXORDER_SOURCE_REPOSITORY = "zaenzhang/LexOrder";
export const LEXORDER_UPDATE_FEED_URL = process.env.LEXORDER_UPDATE_FEED_URL?.trim().replace(/\/+$/, "") ?? "";
export const LEXORDER_RELEASE_REPOSITORY = process.env.LEXORDER_RELEASE_REPOSITORY?.trim() ?? "";

// Source ownership does not imply a published installer feed.
export const LEXORDER_RELEASE_CONFIG = Object.freeze({
  feedUrl: LEXORDER_UPDATE_FEED_URL,
  repository: LEXORDER_RELEASE_REPOSITORY,
  assetPrefix: "lexorder",
  fallbackFeedUrl: LEXORDER_RELEASE_REPOSITORY
    ? `https://github.com/${LEXORDER_RELEASE_REPOSITORY}/releases/latest/download`
    : LEXORDER_UPDATE_FEED_URL,
  releasePageUrl: LEXORDER_RELEASE_REPOSITORY
    ? `https://github.com/${LEXORDER_RELEASE_REPOSITORY}/releases/latest`
    : "",
});

export function lexorderUpdateEnabled() {
  return LEXORDER_UPDATE_FEED_URL !== "";
}

const env = process.env;
const home = homedir();
const dev = env.LEGALWORK_DEV_MODE === "1";
const windows = process.platform === "win32";
const configRoot = windows
  ? env.APPDATA?.trim() || path.join(home, "AppData", "Roaming")
  : env.XDG_CONFIG_HOME?.trim() || path.join(home, ".config");
const dataRoot = windows
  ? env.LOCALAPPDATA?.trim() || path.join(home, "AppData", "Local")
  : process.platform === "darwin" ? path.join(home, "Library", "Application Support")
    : env.XDG_DATA_HOME?.trim() || path.join(home, ".local", "share");
const appId = env.LEGALWORK_ELECTRON_APP_IDENTIFIER?.trim() || (dev ? LEXORDER_DEV_APP_ID : LEXORDER_APP_ID);

if (!env.LEGALWORK_ELECTRON_APP_NAME?.trim()) env.LEGALWORK_ELECTRON_APP_NAME = dev ? LEXORDER_DEV_APP_NAME : LEXORDER_APP_NAME;
if (!env.LEGALWORK_ELECTRON_APP_IDENTIFIER?.trim()) env.LEGALWORK_ELECTRON_APP_IDENTIFIER = appId;
// The vault key in this directory is sealed with the system key of one userData directory, and a development
// build or an isolated profile (LEGALWORK_ELECTRON_USERDATA) has its own userData: sharing the directory would
// leave the other app unable to open the key, and each would reset the other's saved secrets.
const userDataOverride = env.LEGALWORK_ELECTRON_USERDATA?.trim();
const configDirectory = userDataOverride ? path.resolve(userDataOverride, "lexorder-config")
  : path.resolve(configRoot, dev ? "lexorder-dev" : "lexorder");
if (!env.LEGALWORK_SERVER_CONFIG?.trim()) env.LEGALWORK_SERVER_CONFIG = path.join(configDirectory, "server.json");
if (!env.LEGALWORK_ENV_STORE?.trim()) env.LEGALWORK_ENV_STORE = path.join(configDirectory, "env.json");
if (!env.LEGALWORK_PROJECT_DATA_DIR?.trim()) env.LEGALWORK_PROJECT_DATA_DIR = path.resolve(dataRoot, appId, "Projects");

const legacyDevDataDir = path.resolve(env.HOME ?? env.USERPROFILE ?? home, ".legalwork", "legalwork-orchestrator-dev");
if (!env.LEGALWORK_DATA_DIR?.trim() || (dev && env.LEGALWORK_DATA_DIR === legacyDevDataDir)) {
  env.LEGALWORK_DATA_DIR = path.join(home, ".lexorder", dev ? "lexorder-orchestrator-dev" : "lexorder-orchestrator");
}
