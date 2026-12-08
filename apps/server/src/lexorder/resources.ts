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
