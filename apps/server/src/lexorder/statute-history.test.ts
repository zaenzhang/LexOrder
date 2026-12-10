import { afterAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ServerConfig } from "../types.js";
import { openSqlite } from "../runtime-db.js";
import { lawDataDir } from "./law-data/packs.js";
import { packStatutes, readPackStatute } from "./law-data/statutes.js";
import { listStatutes, lookupStatute, readStatute, StatuteListSchema, versionNotes } from "./statute-library.js";
import { unstatedEffectiveNote } from "./statute-schema.js";

const root = await mkdtemp(join(tmpdir(), "lexorder-statute-history-"));
afterAll(() => rm(root, { recursive: true, force: true }));
const config: ServerConfig = {
  host: "127.0.0.1", port: 0, token: "test", hostToken: "test", configPath: join(root, "server.json"),
  approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [], authorizedRoots: [], readOnly: false,
  startedAt: 0, tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false,
};

const columns = `id text primary key, title text not null, short_name text, level text not null, region text, office text, issuer text,
  published_on text not null, effective_from text, effective_from_basis text, effective_to text, validity text, structure text not null,
  official_url text, source_id text not null, source_url text, status text, article_count integer not null`;
type Row = { id: string; title: string; region?: string; publishedOn: string; effectiveFrom: string; fromBasis?: string; effectiveTo?: string;
  toBasis?: string; repealedBy?: string; validity?: string; extra?: unknown };

/** A fictional statute pack. A legacy pack has neither the end-date columns nor `extra`. */
async function pack(path: string, rows: Row[], legacy = false) {
  const db = await openSqlite(path);
  db.run("create table meta(key text primary key, value text not null)");
  db.run("insert into meta values ('version', '2026.12.12')");
  db.run(`create table statutes(${columns}${legacy ? "" : ", extra text, effective_to_basis text, repealed_by text"})`);
  db.run(`create table articles(statute_id text not null, seq integer not null, number integer, sub_number integer not null default 0, label text,
    chapter text, text text not null, primary key(statute_id, seq))`);
  for (const row of rows) {
    const values = [row.id, row.title, row.region ?? null, row.publishedOn, row.effectiveFrom, row.fromBasis ?? "stated", row.effectiveTo ?? null,
      row.validity ?? "有效"];
    if (legacy) db.run("insert into statutes values (?, ?, null, '法律', ?, null, null, ?, ?, ?, ?, ?, 'articles', null, 'test', null, 'community', 2)", values);
    else db.run("insert into statutes values (?, ?, null, '法律', ?, null, null, ?, ?, ?, ?, ?, 'articles', null, 'test', null, 'community', 2, ?, ?, ?)",
      [...values, row.extra === undefined ? null : typeof row.extra === "string" ? row.extra : JSON.stringify(row.extra), row.toBasis ?? null, row.repealedBy ?? null]);
    db.run("insert into articles values (?, 0, 1, 0, '第一条', ?, '第一条 星港船舶应当按时停泊。')", [row.id, row.id === "h-1" ? "第一章 总则" : null]);
    db.run("insert into articles values (?, 1, 2, 0, '第二条', ?, '第二条 星港船舶应当登记。')", [row.id, row.id === "h-1" ? "第二章 管理 / 第一节 一般规定" : null]);
  }
  db.close();
}

const directory = lawDataDir(config);
await mkdir(directory, { recursive: true });
await pack(join(directory, "statutes-history.sqlite"), [
  { id: "h-1", title: "虚构星港法", publishedOn: "2001-01-01", effectiveFrom: "2001-07-01", effectiveTo: "2010-01-01", toBasis: "next-version", validity: "已修改",
    extra: { preamble: "序言", headingsSource: { from: "2009-12-01 版", basis: "修改决定未改编章" } } },
  { id: "h-2", title: "虚构星港法", publishedOn: "2009-12-01", effectiveFrom: "2010-01-01", effectiveTo: "2030-01-01", toBasis: "next-version" },
  { id: "h-3", title: "虚构星港法", publishedOn: "2026-06-01", effectiveFrom: "2030-01-01", validity: "尚未生效" },
  { id: "h-local", title: "虚构星港法", region: "虚构市", publishedOn: "2020-01-01", effectiveFrom: "2020-03-01" },
  { id: "h-i", title: "虚构港务条例", publishedOn: "2005-03-01", effectiveFrom: "1999-01-01", fromBasis: "inherited", effectiveTo: "2015-05-01", toBasis: "next-version",
    validity: "已修改" },
  { id: "h-p", title: "虚构港务条例", publishedOn: "2015-05-01", effectiveFrom: "2015-05-01", fromBasis: "publication", extra: { originalEffectiveFrom: "1999-01-01" } },
  { id: "h-r", title: "虚构旧星港法", publishedOn: "1990-01-01", effectiveFrom: "1990-06-01", effectiveTo: "2021-01-01", toBasis: "repeal",
    repealedBy: "《虚构星港法》第九十九条", validity: "已废止", extra: "not json" },
]);
await writeFile(join(directory, "state.json"), JSON.stringify({ installed: [{ id: "statutes-history", kind: "statutes", title: "测试法规",
  version: "2026.12.12", file: "statutes-history.sqlite", size: 1, sha256: "0", installedAt: "2026-12-12T00:00:00.000Z", jurisdiction: "cn-mainland" }] }));

test("a pack's end-date basis, repeal and extra keys are read; a pack without those columns still loads", async () => {
  const entries = new Map((await packStatutes(join(directory, "statutes-history.sqlite"))).map(entry => [entry.id, entry]));
  expect(entries.get("h-1")).toMatchObject({ effectiveTo: "2010-01-01", effectiveToBasis: "next-version",
    headingsSource: { from: "2009-12-01 版", basis: "修改决定未改编章" } });
  expect(entries.get("h-r")).toMatchObject({ effectiveToBasis: "repeal", repealedBy: "《虚构星港法》第九十九条" });
  expect(entries.get("h-i")?.effectiveFromBasis).toBe("inherited");
  expect(entries.get("h-p")).toMatchObject({ effectiveFromBasis: "publication", originalEffectiveFrom: "1999-01-01" });
  expect(entries.get("h-3")?.effectiveToBasis).toBeUndefined();
  expect(entries.get("h-r")?.headingsSource).toBeUndefined();
  const repealed = entries.get("h-r");
  if (!repealed) throw new Error("h-r is missing");
  const text = await readPackStatute(join(directory, "statutes-history.sqlite"), repealed);
  expect(text).toMatchObject({ repealedBy: "《虚构星港法》第九十九条", effectiveToBasis: "repeal", articles: [{ label: "第一条" }, { label: "第二条" }] });

  const legacy = join(root, "statutes-legacy.sqlite");
  await pack(legacy, [{ id: "l-1", title: "虚构旧港法", publishedOn: "2001-01-01", effectiveFrom: "2001-07-01", effectiveTo: "2010-01-01" },
    { id: "l-2", title: "虚构旧港法", publishedOn: "2009-12-01", effectiveFrom: "2009-12-01", fromBasis: "inherited" }], true);
  const [first, second] = await packStatutes(legacy);
  expect(first).toMatchObject({ id: "l-1", effectiveTo: "2010-01-01", effectiveFromBasis: "stated" });
  expect(first).not.toHaveProperty("effectiveToBasis");
  expect(first).not.toHaveProperty("repealedBy");
  expect(second.effectiveFromBasis).toBe("inherited");
});

test("notes explain an inherited commencement date and a repeal in plain words", () => {
  const base = { publishedOn: "2017-11-04", effectiveTo: undefined, repealedBy: undefined };
  expect(versionNotes({ ...base, effectiveFromBasis: "inherited" }, "2026-12-10"))
    .toEqual(["此为 2017-11-04 公布的文本，施行日期沿用原法，更早时点的条文可能不同。"]);
  expect(versionNotes({ ...base, effectiveFromBasis: "publication" }, "2026-12-10")).toEqual([unstatedEffectiveNote]);
  const repealed = { ...base, effectiveTo: "2021-01-01", repealedBy: "《中华人民共和国民法典》第一千二百六十条" };
  expect(versionNotes(repealed, "2026-12-10")).toEqual(["已于 2021-01-01 废止（《中华人民共和国民法典》第一千二百六十条）。"]);
  expect(versionNotes(repealed, "2020-06-01")).toEqual(["将于 2021-01-01 废止（《中华人民共和国民法典》第一千二百六十条）。"]);
  expect(versionNotes(repealed, "2026-12-10", { repeal: false })).toEqual([]);
});

test("the reader lists every version of the same statute and region, newest first, and states each version's period", async () => {
  const read = await readStatute(config, { id: "h-2" });
  expect(read.versions.map(item => [item.id, item.status, item.selected])).toEqual([
    ["h-3", "not_yet_effective", false], ["h-2", "current", true], ["h-1", "historical", false]]);
  expect(read.statute.period).toEqual({ from: "2010-01-01", fromBasis: "stated", started: true, to: "2030-01-01", ending: "replaced", ended: false });
  expect((await readStatute(config, { id: "h-local" })).versions.map(item => item.id)).toEqual(["h-local"]);
  expect((await readStatute(config, { id: "h-3" })).statute.period).toMatchObject({ from: "2030-01-01", started: false });
  expect((await readStatute(config, { id: "h-p" })).statute.period).toEqual({ from: "2015-05-01", fromBasis: "publication", started: true });
});

test("the reader names where borrowed headings come from, and a repeal or inherited date, but not the data's internal notes", async () => {
  const first = await readStatute(config, { id: "h-1" });
  expect(first.articles.map(item => item.headings)).toEqual([["第一章 总则"], ["第二章 管理", "第一节 一般规定"]]);
  expect(first.notes).toContain("编章目录取自 2009-12-01 版（修改决定未改编章）。");
  expect(first.statute.period).toMatchObject({ to: "2010-01-01", ending: "replaced", ended: true });

  const repealed = await readStatute(config, { id: "h-r" });
  expect(repealed.statute.period).toMatchObject({ to: "2021-01-01", ending: "repealed", ended: true, repealedBy: "《虚构星港法》第九十九条" });
  expect(repealed.notes.some(note => note.includes("废止（"))).toBe(false);
  expect((await readStatute(config, { id: "h-i" })).notes).toContain("此为 2005-03-01 公布的文本，施行日期沿用原法，更早时点的条文可能不同。");

  const lookup = await lookupStatute(config, { law: "虚构旧星港法", article: 1, asOf: "2000-01-01" });
  expect(lookup.status === "found" && lookup.notes).toContain("已于 2021-01-01 废止（《虚构星港法》第九十九条）。");

  // A bundled version keeps its plain-words date basis, its period and the other versions; its notes for maintainers stay out.
  const [company] = (await listStatutes(config, StatuteListSchema.parse({ q: "中华人民共和国公司法", region: "national" }))).items
    .filter(item => item.publishedOn === "2018-10-26");
  const bundled = await readStatute(config, { id: company.id });
  expect(bundled.statute.period).toMatchObject({ from: "2018-10-26", to: "2024-07-01", ending: "replaced", ended: true });
  expect(bundled.statute.period.basis).toContain("主席令");
  expect(bundled.versions.length).toBeGreaterThan(5);
  expect(bundled.versions.filter(item => item.selected).map(item => item.id)).toEqual([company.id]);
  expect(bundled.versions.map(item => item.publishedOn)).toEqual(bundled.versions.map(item => item.publishedOn).sort().reverse());
  expect(bundled.notes.join("")).not.toMatch(/正文导自|https?:/u);
});
