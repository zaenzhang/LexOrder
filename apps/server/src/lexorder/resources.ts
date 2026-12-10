import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export function lexorderResources(): string {
  const source = fileURLToPath(new URL("../../resources/lexorder", import.meta.url));
  const installed = process.resourcesPath ? join(process.resourcesPath, "lexorder") : null;
  if (installed && existsSync(installed)) return installed;
  const candidates = [
    source,
    fileURLToPath(new URL("../resources/lexorder", import.meta.url)),
  ];
  return candidates.find(path => existsSync(join(path, "jurisdictions", "index.json"))) ?? source;
}

const practiceOverrides = new Map<string, string>();

/** A practice pack downloaded in settings replaces the one that came with the installer; null goes back to it. */
export function usePracticeData(jurisdiction: string, directory: string | null): void {
  if (directory) practiceOverrides.set(jurisdiction, directory);
  else practiceOverrides.delete(jurisdiction);
}

/** The installer's copy of a practice pack, placed there by scripts/lexorder/law-data-prepare.mjs. */
export function bundledPracticeData(jurisdiction: string): string {
  return join(lexorderResources(), "law-data", jurisdiction);
}

/**
 * Folder of a jurisdiction's practice pack from zaenzhang/lexorder-law-data: profile, statutes, deadline rules,
 * calendars, templates, directories. The data is not kept in this repository.
 */
export function practiceData(jurisdiction: string): string {
  return practiceOverrides.get(jurisdiction) ?? bundledPracticeData(jurisdiction);
}
