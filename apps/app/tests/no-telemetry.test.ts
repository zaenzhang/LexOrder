import { expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { captureAnalyticsEvent } from "../src/app/lib/analytics";

const repo = join(import.meta.dir, "../../..");

async function sources(directory: string): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await sources(path));
    else if (/\.(?:ts|tsx|mjs)$/.test(entry.name) && !/\.test\.|generated/.test(entry.name)) files.push(path);
  }
  return files;
}

test("no shipped source sends usage data to upstream's analytics", async () => {
  // The project key prefix, the ingestion host, the gateway headers and the build variables upstream uses.
  const telemetry = /phc_[A-Za-z0-9]{20,}|i\.posthog\.com|X-Eigenwelt-Analytics|LEGALWORK_POSTHOG|\/analytics\/identity/i;
  const offenders: string[] = [];
  for (const root of ["apps/app/src", "apps/server/src", "apps/desktop/electron", "packages/types/src"]) {
    for (const path of await sources(join(repo, root))) {
      if (telemetry.test(await readFile(path, "utf8"))) offenders.push(path.slice(repo.length + 1));
    }
  }
  expect(offenders).toEqual([]);
});

test("a recorded event makes no network request", () => {
  const original = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = Object.assign(async () => { requests += 1; return new Response(); }, { preconnect: () => {} });
  try {
    captureAnalyticsEvent("app_opened");
    expect(requests).toBe(0);
  } finally {
    globalThis.fetch = original;
  }
});
