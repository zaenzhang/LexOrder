import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import type { ServerConfig } from "../types.js";

export function lexorderSettingsPath(config: Pick<ServerConfig, "configPath">, file: string): string {
  const directory = config.configPath ? dirname(resolve(config.configPath)) : join(homedir(), ".config", "legalwork");
  return join(directory, "lexorder", file);
}
