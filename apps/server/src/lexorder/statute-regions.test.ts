import { afterAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ServerConfig } from "../types.js";
import { openSqlite } from "../runtime-db.js";
import { indexStatutePack } from "./law-data/indexes.js";
import { lawDataDir } from "./law-data/packs.js";
import { practiceData } from "./resources.js";
import { searchPackStatuteText } from "./law-data/statutes.js";
import { listStatuteRegions, listStatutes, readStatute, StatuteListSchema } from "./statute-library.js";

const root = await mkdtemp(join(tmpdir(), "lexorder-statute-regions-"));
afterAll(() => rm(root, { recursive: true, force: true }));
const config: ServerConfig = {
  host: "127.0.0.1", port: 0, token: "test", hostToken: "test", configPath: join(root, "server.json"),
  approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [], authorizedRoots: [], readOnly: false,
  startedAt: 0, tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false,
};

// A fictional pack: one national law with chapters and sections, one local regulation, and a chapter outline for the bundled 民法典.
const directory = lawDataDir(config);
await mkdir(directory, { recursive: true });
const pack = join(directory, "statutes-test.sqlite");
const db = await openSqlite(pack);
db.run("create table meta(key text primary key, value text not null)");
db.run("insert into meta values ('version', '2026.01.01')");
db.run(`create table statutes(id text primary key, title text not null, short_name text, level text not null, region text, office text, issuer text,
  published_on text not null, effective_from text, effective_from_basis text, effective_to text, validity text, structure text not null,
  official_url text, source_id text not null, source_url text, status text, article_count integer not null)`);
db.run(`create table articles(statute_id text not null, seq integer not null, number integer, sub_number integer not null default 0, label text,
  chapter text, text text not null, primary key(statute_id, seq))`);
const statute = (id: string, title: string, level: string, region: string | null, count: number) =>
  db.run("insert into statutes values (?, ?, null, ?, ?, null, null, '2025-01-01', '2025-03-01', null, null, '有效', 'articles', null, 'test', null, 'community', ?)",
    [id, title, level, region, count]);
statute("t-national", "虚构星港管理法", "法律", null, 3);
statute("t-local", "虚构市星港管理条例", "地方性法规", "虚构市", 1);
db.run("insert into statutes values ('t-code', '中华人民共和国民法典', null, '法律', null, null, null, '2020-05-28', '2021-01-01', null, null, '有效', 'articles', null, 'test', null, 'community', 1)");
const article = (id: string, seq: number, label: string, chapter: string | null, text: string) =>
  db.run("insert into articles values (?, ?, ?, 0, ?, ?, ?)", [id, seq, seq + 1, label, chapter, text]);
article("t-national", 0, "第一条", "第一章 总则", "第一条 星港船舶应当按时停泊。");
article("t-national", 1, "第二条", "第二章 管理 / 第一节 一般规定", "第二条 星港船舶应当登记。");
article("t-national", 2, "第三条", null, "第三条 本法自公布之日起施行。");
article("t-local", 0, "第一条", null, "第一条 本市星港船舶应当按时停泊。");
article("t-code", 0, "第一条", "第一编 总则 / 第一章 基本规定", "第一条 虚构的条文。");
db.close();
await indexStatutePack(pack, new AbortController().signal);
await writeFile(join(directory, "state.json"), JSON.stringify({ installed: [{ id: "statutes-test", kind: "statutes", title: "测试法规",
  version: "2026.01.01", file: "statutes-test.sqlite", size: 1, sha256: "0", installedAt: "2026-01-01T00:00:00.000Z", jurisdiction: "cn-mainland" }] }));

test("search scope: every statute, national only, or one region", async () => {
  expect((await listStatuteRegions(config)).regions).toEqual(["虚构市"]);
  const titles = async (region: string) => (await listStatutes(config, StatuteListSchema.parse({ q: "星港", region }))).items.map(item => item.title);
  expect((await titles("")).sort()).toEqual(["虚构市星港管理条例", "虚构星港管理法"]);
  expect(await titles("national")).toEqual(["虚构星港管理法"]);
  expect(await titles("虚构市")).toEqual(["虚构市星港管理条例"]);
  expect(await titles("虚构")).toEqual([]);
  const hits = async (region: string) => (await searchPackStatuteText(pack, ["停泊"], 10, region)).map(hit => hit.statuteId);
  expect((await hits("")).sort()).toEqual(["t-local", "t-national"]);
  expect(await hits("national")).toEqual(["t-national"]);
  expect(await hits("虚构市")).toEqual(["t-local"]);
});

test("a pack's chapters and sections reach the reader, and a bundled text borrows them from the same version", async () => {
  const read = await readStatute(config, { id: "t-national" });
  expect(read.articles.map(item => item.headings)).toEqual([["第一章 总则"], ["第二章 管理", "第一节 一般规定"], undefined]);
  const [code] = (await listStatutes(config, StatuteListSchema.parse({ q: "民法典", region: "national" }))).items;
  const bundled = await readStatute(config, { id: code.id });
  expect(bundled.sourceKind).toBe("bundled");
  expect(bundled.articles[0].headings).toEqual(["第一编 总则", "第一章 基本规定"]);
  // Practice data from 2026.12.12 carries its own headings; the text then keeps them and borrows nothing.
  const own = JSON.parse(await readFile(join(practiceData("cn-mainland"), "statutes", "民法典.json"), "utf8")) as { articles: { chapter?: string }[] };
  expect(bundled.articles[1].headings).toEqual(own.articles[1].chapter ? own.articles[1].chapter.split(" / ") : undefined);
});
