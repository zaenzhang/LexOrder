import { readInstalledCloudPlugins } from "../cloud-plugins.js";
import { installPluginImport } from "../plugin-import-install.js";
import { planCreatedPlugin, readPluginFolder, withPluginImportLock } from "../plugin-imports.js";
import { GLOBAL_MCP_ID } from "../runtime-opencode-config-store.js";
import type { ServerConfig } from "../types.js";
import { globalOpencodeConfigDir, globalSkillsDir } from "../workspace-files.js";
import { access, cp, mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { isMissingFile } from "./json-store.js";
import { lexorderResources } from "./resources.js";

let installing: Promise<void> | undefined;

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch (error) {
    if (isMissingFile(error)) return false;
    throw error;
  }
}

async function installSourcePack(config: ServerConfig, target: string): Promise<void> {
  if (config.readOnly) return;
  const source = join(lexorderResources(), "plugins", "cn-sources");
  const stamp = join(target, ".lexorder-installed-plugin-cn-sources");
  await withPluginImportLock(async () => {
    if (await exists(stamp) || !await exists(join(source, "plugin.json"))) return;
    const id = "lexorder:cn-sources:global";
    const { plugins } = await readInstalledCloudPlugins(config, GLOBAL_MCP_ID);
    if (!plugins[id]) {
      const root = globalOpencodeConfigDir();
      const plan = planCreatedPlugin(await readPluginFolder(source), root, id);
      await installPluginImport(config, GLOBAL_MCP_ID, root, plan, true);
    }
    await writeFile(stamp, "1\n");
  });
}

async function installSkills(config: ServerConfig): Promise<void> {
  const bundled = join(lexorderResources(), "skills");
  const target = globalSkillsDir();
  await mkdir(target, { recursive: true });
  for (const entry of await readdir(bundled, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const source = join(bundled, entry.name);
    const stamp = join(target, ".lexorder-installed-" + entry.name);
    if (await exists(stamp) || !await exists(join(source, "SKILL.md"))) continue;
    await cp(source, join(target, entry.name), { recursive: true, force: false });
    await writeFile(stamp, "1\n");
  }
  await installSourcePack(config, target);
}

export function ensureLexorderSkills(config: ServerConfig): Promise<void> {
  installing ??= installSkills(config).catch(error => {
    installing = undefined;
    throw error;
  });
  return installing;
}
