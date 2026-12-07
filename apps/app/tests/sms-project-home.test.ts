import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

test("the actual project home forwards the confirmed SMS matter instead of replacing it with its own", () => {
  const result = spawnSync(process.execPath, [join(import.meta.dir, "fixtures", "sms-project-home.tsx")], { cwd: join(import.meta.dir, ".."), encoding: "utf8", timeout: 20_000 });
  expect(result.stdout + result.stderr).toContain("project-home SMS routing passed");
  expect(result.status).toBe(0);
}, 25_000);
