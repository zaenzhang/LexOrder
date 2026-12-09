import { afterAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ServerConfig } from "../types.js";
import { listStatutes, readStatute, StatuteListSchema } from "./statute-library.js";

const root = await mkdtemp(join(tmpdir(), "lexorder-statute-reader-"));
afterAll(() => rm(root, { recursive: true, force: true }));
// No pack installed and no settings directory: only the statutes bundled with the app.
const config: ServerConfig = {
  host: "127.0.0.1", port: 0, token: "test", hostToken: "test", configPath: join(root, "server.json"),
  approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [], authorizedRoots: [], readOnly: false,
  startedAt: 0, tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false,
};

test("C-01: a title query lists the matching statutes, the exact name first", async () => {
  const { total, items } = await listStatutes(config, StatuteListSchema.parse({ q: "民法典" }));
  expect(items[0]).toMatchObject({ title: "中华人民共和国民法典", shortName: "民法典", status: "current", publishedOn: "2020-05-28" });
  expect(total).toBeGreaterThan(1);
  expect(items.every(item => item.title.includes("民法典"))).toBe(true);
  expect((await listStatutes(config, StatuteListSchema.parse({ q: "公司法", limit: "2" }))).items).toHaveLength(2);
  expect((await listStatutes(config, StatuteListSchema.parse({ q: "民法典", region: "广东" }))).total).toBe(0);
});

test("C-01: a statute is read whole, every article in order, without version digests", async () => {
  const [code] = (await listStatutes(config, StatuteListSchema.parse({ q: "民法典" }))).items;
  const read = await readStatute(config, { id: code.id });
  expect(read.statute.citationTitle).toBe("《中华人民共和国民法典》");
  expect(read.articles).toHaveLength(1260);
  expect(read.articles[576]).toMatchObject({ label: "第五百七十七条" });
  expect(JSON.stringify(read)).not.toMatch(/[0-9a-f]{32}/u);
  await expect(readStatute(config, { id: "不存在的法规" })).rejects.toMatchObject({ status: 404 });
});
