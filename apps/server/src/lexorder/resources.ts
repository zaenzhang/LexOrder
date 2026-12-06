import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export function lexorderResources(): string {
  const source = fileURLToPath(new URL("../../resources/lexorder", import.meta.url));
  const candidates = [
    ...(process.resourcesPath ? [join(process.resourcesPath, "lexorder")] : []),
    source,
    fileURLToPath(new URL("../resources/lexorder", import.meta.url)),
  ];
  return candidates.find(path => existsSync(join(path, "statutes", "index.json"))) ?? source;
}
