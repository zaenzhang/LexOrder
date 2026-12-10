import { expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import { join, posix, sep } from "node:path";
import { HOST_MODULES } from "../scripts/host-modules.mjs";

const src = join(import.meta.dir, "..", "src");

/**
 * Workers the server starts from one of its own files (`new Worker(new URL("./x.js", import.meta.url))`), as
 * paths relative to dist. In the package the server is one bundle (scripts/bundle-server.ts): such a file is
 * there only as a host entry, so a worker missing from host-modules.mjs fails to start, silently.
 */
async function workerModules(): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  for (const file of await readdir(src, { recursive: true })) {
    if (!file.endsWith(".ts") || file.endsWith(".test.ts")) continue;
    const path = file.split(sep).join("/");
    const source = await readFile(join(src, file), "utf8");
    for (const [, target] of source.matchAll(/new\s+Worker\(\s*new\s+URL\(\s*["'`]([^"'`]+)["'`]\s*,\s*import\.meta\.url\s*\)/g))
      found.set(posix.join(posix.dirname(path), target), path);
  }
  return found;
}

test("every worker the server starts from its own dist file is a host module", async () => {
  const workers = await workerModules();
  // The scan must see the worker this branch has; otherwise it silently checks nothing.
  expect(workers.get("lexorder/evidence/export-worker.js")).toBe("lexorder/evidence/export-jobs.ts");
  for (const [module, file] of workers) expect(HOST_MODULES, `${file} starts ${module}: add it to apps/server/scripts/host-modules.mjs`).toContain(module);
});
