import { afterAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CaseSearchQuery } from "@legalwork/types/lexorder-case-library";
import type { ServerConfig } from "../../types.js";
import { openSqlite } from "../../runtime-db.js";
import { lawDataChanged } from "../law-data/changes.js";
import { indexCasePack } from "../law-data/indexes.js";
import { lawDataDir } from "../law-data/packs.js";
import { CaseSearchQuerySchema } from "../schema.js";
import { searchCases } from "./service.js";

const root = await mkdtemp(join(tmpdir(), "lexorder-case-search-"));
afterAll(() => rm(root, { recursive: true, force: true }));
const config: ServerConfig = {
  host: "127.0.0.1", port: 0, token: "test", hostToken: "test", configPath: join(root, "server.json"),
  approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [], authorizedRoots: [], readOnly: false,
  startedAt: 0, tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false,
};

// A fictional cases pack. Each case says where the search words appear: title, holding, keywords, cause or only the body.
type Fixture = { id: string; title: string; guiding?: boolean; date: string; category?: string; holding?: string; keywords?: string;
  cause?: string; court?: string; caseNo?: string; refNo?: string; body: string };
const fixtures: Fixture[] = [
  { id: "title", title: "甲诉乙离婚纠纷案", date: "2019-01-01", holding: "一方隐匿共同债务的，应当承担责任。", body: "双方协议离婚。",
    court: "星港市中级人民法院", caseNo: "（2021）星01民终1号", refNo: "2022-01-2-001-001" },
  { id: "holding", title: "丙诉丁纠纷案", date: "2023-01-01", holding: "离婚时隐瞒债务的，应当承担责任。", body: "双方于诉讼中离婚。" },
  { id: "body", title: "戊诉己纠纷案", date: "2024-01-01", holding: "当事人应当诚实守信。", body: "原告提到其已离婚。" },
  { id: "all", title: "庚诉辛纠纷案", date: "2020-01-01", holding: "法院依法裁判。", body: "离婚时双方对财产与子女抚养发生争议。" },
  { id: "two", title: "壬诉癸纠纷案", date: "2022-01-01", category: "刑事", holding: "法院依法裁判。", body: "被告人侵占财产，致子女无人抚养。" },
  { id: "guiding", title: "指导性案例1号：子诉丑合同纠纷案", guiding: true, date: "2015-01-01", body: "合同约定的格式条款无效。" },
  { id: "newer", title: "寅诉卯合同纠纷案", date: "2024-06-01", body: "合同约定的格式条款无效。" },
  { id: "older", title: "辰诉巳合同纠纷案", date: "2010-06-01", body: "合同约定的格式条款无效。" },
  { id: "keywords", title: "午诉未纠纷案", date: "2018-01-01", keywords: "民事、违约金", body: "被告应当支付违约金。" },
  { id: "plain", title: "申诉酉纠纷案", date: "2025-01-01", body: "被告应当支付违约金。" },
];

const directory = lawDataDir(config);
await mkdir(directory, { recursive: true });
const pack = join(directory, "cases-test.sqlite");
const db = await openSqlite(pack);
db.exec(`create table meta(key text primary key, value text not null);
  create table cases(id text primary key, title text not null, kind text, is_guiding integer not null default 0, ref_no text, court text, case_no text,
    cause text, judge_date text, entry_date text, category text, sub_category text, region text, instance text, keywords text,
    holding text, char_count integer, source_id text not null, source_url text, official_url text);
  create table case_paragraphs(case_id text not null, seq integer not null, kind text not null, number integer, text text not null,
    primary key(case_id, seq)) without rowid;
  create table case_statutes(case_id text not null, law text not null, law_key text not null, article text not null, article_number integer);`);
for (const item of fixtures) {
  db.run(`insert into cases(id, title, kind, is_guiding, ref_no, court, case_no, cause, judge_date, category, keywords, holding, source_id)
    values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'test')`, [item.id, item.title, item.guiding ? "指导性案例" : "参考案例", item.guiding ? 1 : 0,
    item.refNo ?? null, item.court ?? null, item.caseNo ?? null, item.cause ?? null, item.date, item.category ?? "民事", item.keywords ?? "", item.holding ?? ""]);
  db.run("insert into case_paragraphs values (?, 0, 'body', 1, ?)", [item.id, item.body]);
}
db.close();
await indexCasePack(pack, new AbortController().signal);
await writeFile(join(directory, "state.json"), JSON.stringify({ installed: [{ id: "cases-test", kind: "cases", title: "测试案例",
  version: "2026.01.01", file: "cases-test.sqlite", size: 1, sha256: "0", installedAt: "2026-01-01T00:00:00.000Z", jurisdiction: "cn-mainland" }] }));

const search = (query: CaseSearchQuery) => searchCases(config, CaseSearchQuerySchema.parse(query));
const ids = async (query: CaseSearchQuery) => (await search(query)).items.map(item => item.id);

test("a two-character word ranks title, then holding, above a newer case that has it only in the body", async () => {
  expect(await ids({ q: "离婚" })).toEqual(["title", "holding", "body", "all"]);
});

test("a word in the keywords beats the same word only in the body", async () => {
  expect(await ids({ q: "违约金" })).toEqual(["keywords", "plain"]);
});

test("equal scores put guiding cases first, then newer judgments", async () => {
  expect(await ids({ q: "格式条款" })).toEqual(["guiding", "newer", "older"]);
  expect(await ids({})).toEqual(["guiding", "plain", "newer", "body", "holding", "two", "all", "title", "keywords", "older"]);
});

test("case number, court and reference number stay searchable", async () => {
  expect(await ids({ q: "（2021）星01民终1号" })).toEqual(["title"]);
  expect(await ids({ q: "(2021)星01民终1号" })).toEqual(["title"]);
  expect(await ids({ q: "星港市中级人民法院" })).toEqual(["title"]);
  expect(await ids({ q: "2022-01-2-001-001" })).toEqual(["title"]);
});

test("without partial every word must match, as the agent tools expect", async () => {
  const result = await search({ q: "离婚 财产 抚养" });
  expect(result.items.map(item => [item.id, item.partial])).toEqual([["all", undefined]]);
  expect(result.total).toBe(1);
  expect(result.facets.categories).toEqual([{ value: "民事", count: 1 }]);
  expect(await ids({ q: "离婚 隐匿" })).toEqual(["title"]);
});

test("partial=1 adds cases matching at least half of the words after the full matches", async () => {
  const result = await search({ q: "离婚 财产 抚养", partial: "1" });
  expect(result.items.map(item => [item.id, item.partial])).toEqual([["all", undefined], ["two", true]]);
  expect(result.total).toBe(2);
  expect(result.facets.categories).toEqual([{ value: "民事", count: 1 }, { value: "刑事", count: 1 }]);
  expect(await ids({ q: "离婚 财产 抚养", partial: "1", category: "刑事" })).toEqual(["two"]);
  // Two words: one is enough, and cases with both come first.
  expect((await search({ q: "离婚 隐匿", partial: "1" })).items.map(item => [item.id, item.partial]))
    .toEqual([["title", undefined], ["holding", true], ["body", true], ["all", true]]);
  // One word has nothing partial to add.
  expect(await ids({ q: "格式条款", partial: "1" })).toEqual(["guiding", "newer", "older"]);
  expect(await ids({ q: "离婚 财产 抚养", partial: "0" })).toEqual(["all"]);
});

test("installed law data changing drops the loaded library", async () => {
  const title = async () => (await search({ q: "格式条款" })).items[0].title;
  expect(await title()).toBe("指导性案例1号：子诉丑合同纠纷案");
  const db = await openSqlite(pack);
  db.run("update cases set title = '指导性案例1号：子诉丑合同纠纷（更正）案' where id = 'guiding'");
  db.close();
  expect(await title()).toBe("指导性案例1号：子诉丑合同纠纷案");
  lawDataChanged(config);
  expect(await title()).toBe("指导性案例1号：子诉丑合同纠纷（更正）案");
});
