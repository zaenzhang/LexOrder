import { access, cp, mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { globalSkillsDir } from "../workspace-files.js";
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

async function installSkills(): Promise<void> {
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
}

export function ensureLexorderSkills(): Promise<void> {
  installing ??= installSkills().catch(error => {
    installing = undefined;
    throw error;
  });
  return installing;
}
