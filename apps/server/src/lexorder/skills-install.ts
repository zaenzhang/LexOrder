import { readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { skillContentApplicability, skillContentFingerprintText } from "../content-applicability.js";
import { join } from "node:path";
import { readInstalledCloudPlugins } from "../cloud-plugins.js";
import { ApiError } from "../errors.js";
import { parseFrontmatter } from "../frontmatter.js";
import { assertPluginUnmodified, installPluginImport } from "../plugin-import-install.js";
import { planCreatedPlugin, readPluginFolder, withPluginImportLock } from "../plugin-imports.js";
import { GLOBAL_MCP_ID } from "../runtime-opencode-config-store.js";
import { listSkills } from "../skills.js";
import type { ServerConfig, WorkspaceInfo } from "../types.js";
import { validateSkillName } from "../validators.js";
import { jurisdictionProvider } from "./jurisdiction-provider.js";
import type { LexorderContentScope, LexorderSkillCatalogEntry, LexorderSkillInstall } from "./content-catalog-schema.js";

const catalogId = (name: string) => `lexorder:catalog:${name}`;

async function libraryState(config: ServerConfig, workspace: WorkspaceInfo, scope: LexorderContentScope) {
  const [installed, skills] = await Promise.all([
    readInstalledCloudPlugins(config, scope === "global" ? GLOBAL_MCP_ID : workspace.id),
    listSkills(workspace, scope === "global"),
  ]);
  return { installed: installed.plugins, skills };
}

export async function bundledSkillDirectories() {
  const resources = await jurisdictionProvider.forSelection([], true);
  const roots = [...new Set(jurisdictionProvider.resources(resources, "skills").map(item => item.path))];
  const entries = (await Promise.all(roots.map(async root =>
    (await readdir(root, { withFileTypes: true })).filter(entry => entry.isDirectory())
      .map(entry => ({ name: entry.name, directory: join(root, entry.name) })),
  ))).flat().sort((a, b) => a.name.localeCompare(b.name));
  const names = new Set<string>();
  for (const entry of entries) {
    if (names.has(entry.name)) throw new ApiError(500, "lexorder_skill_duplicate",
      "不同地区的随包内容使用了相同标识，请为每份原件设置独立的技能或工作流标识。");
    names.add(entry.name);
  }
  return entries;
}

async function bundledSkill(
  workspace: WorkspaceInfo, name: string, scope: LexorderContentScope,
  entries?: Awaited<ReturnType<typeof bundledSkillDirectories>>,
) {
  validateSkillName(name);
  const source = (entries ?? await bundledSkillDirectories()).find(entry => entry.name === name);
  if (!source) throw new ApiError(404, "lexorder_skill_not_found", "找不到这项随包技能或工作流。");
  const files = await readPluginFolder(source.directory);
  const launcher = files.get("SKILL.md");
  if (!launcher) throw new ApiError(404, "lexorder_skill_not_found", "找不到这项随包技能或工作流。");
  const content = Buffer.from(launcher.bytes).toString("utf8");
  const { data, body } = parseFrontmatter(content);
  if (data.name !== name || typeof data.description !== "string") throw new ApiError(500, "lexorder_skill_invalid", "随包技能或工作流的名称、说明不完整。");
  const kind: "skill" | "workflow" = data.kind === "workflow" || name.startsWith("workflow-") ? "workflow" : "skill";
  const title = body.match(/^# (.+)$/m)?.[1]?.trim() || name;
  const plan = planCreatedPlugin(files, workspace.path, catalogId(name), scope);
  const contentDigest = createHash("sha256").update(skillContentFingerprintText(data.description, body)).digest("hex");
  const tags = Array.isArray(data.tags) ? data.tags.filter((tag): tag is string => typeof tag === "string") : [];
  return { name, title, description: data.description, kind, content, plan, contentDigest, tags, applicability: skillContentApplicability({ applicability: data.applicability, contentDigest }) };
}

async function catalogEntry(workspace: WorkspaceInfo, source: Awaited<ReturnType<typeof bundledSkill>>, scope: LexorderContentScope, state: Awaited<ReturnType<typeof libraryState>>): Promise<LexorderSkillCatalogEntry> {
  const installed = state.installed[catalogId(source.name)];
  const base = { name: source.name, title: source.title, description: source.description, kind: source.kind, content: source.content, version: source.plan.preview.digest, contentDigest: source.contentDigest, applicability: source.applicability, tags: source.tags };
  if (installed) {
    let modified = false;
    try { await assertPluginUnmodified(workspace.path, installed, scope === "global"); }
    catch (error) { if (!(error instanceof ApiError) || error.code !== "plugin_locally_changed") throw error; modified = true; }
    const installedDigest = installed.history?.at(-1)?.digest ?? null;
    return { ...base, state: modified ? "modified" : installedDigest === base.version ? "installed" : "update-available", installedName: installed.files.find(file => file.objectType === "skill")?.title ?? null, installedDigest };
  }
  // Previous installations and authored overrides remain in their native library.
  const legacy = state.skills.find(item => item.name === source.name);
  return { ...base, state: legacy ? "legacy" : "available", installedName: legacy?.name ?? null, installedDigest: null };
}

/** Read the shipped originals without copying them into the user's library. */
export async function listLexorderSkillCatalog(config: ServerConfig, workspace: WorkspaceInfo, scope: LexorderContentScope) {
  const entries = await bundledSkillDirectories();
  const state = await libraryState(config, workspace, scope);
  const items = await Promise.all(entries.map(async entry =>
    catalogEntry(workspace, await bundledSkill(workspace, entry.name, scope, entries), scope, state)));
  return { scope, items };
}

/** Only an explicit install uses the existing package lifecycle and its edit guard. */
export async function installLexorderSkill(config: ServerConfig, workspace: WorkspaceInfo, name: string, input: LexorderSkillInstall) {
  if (config.readOnly) throw new ApiError(403, "read_only", "服务器为只读，无法选装技能或工作流。");
  const source = await bundledSkill(workspace, name, input.scope);
  if (source.plan.preview.digest !== input.expectedVersion) throw new ApiError(409, "lexorder_catalog_changed", "随包原件已更新，请重新打开后选装。");
  return withPluginImportLock(async () => {
    const current = await catalogEntry(workspace, source, input.scope, await libraryState(config, workspace, input.scope));
    if (current.installedDigest !== input.expectedInstalledDigest) throw new ApiError(409, "lexorder_catalog_changed", "这项内容已在另一窗口改变，请重新读取。");
    if (current.state === "legacy") throw new ApiError(409, "lexorder_skill_owned", "库里已有这项内容，保留其内容和当前设置。可从原条目编辑或导出。");
    if (current.state === "modified") throw new ApiError(409, "plugin_locally_changed", "已选装副本有编辑或删除，升级不会覆盖这些改动。请先从原条目导出或保留副本。");
    if (current.state === "installed") return { item: current, changed: false };
    await installPluginImport(config, workspace.id, workspace.path, source.plan, input.scope === "global");
    return { item: await catalogEntry(workspace, source, input.scope, await libraryState(config, workspace, input.scope)), changed: true };
  });
}
