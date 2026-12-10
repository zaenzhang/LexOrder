import { afterAll, afterEach, expect, mock, setSystemTime, spyOn, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import type { LawDataCatalog, LawDataInstalled, LawDataPack } from "@legalwork/types/lexorder-law-data";
import { onSyncChange } from "../../app-sync-events.js";
import { openSqlite } from "../../runtime-db.js";
import type { ServerConfig } from "../../types.js";
import { onLawDataChange } from "./changes.js";
import { withPack } from "./indexes.js";
import {
  applyPracticeData, defaultCatalogUrl, deleteLawDataPack, installLawDataPack, lawDataDir, lawDataUpdates, readLawData, readLawDataStatus,
  settleLawDataStatus,
} from "./packs.js";

const root = await mkdtemp(join(tmpdir(), "lexorder-law-data-packs-"));
// The installer's practice pack, dated so that a newer release can replace it (a checkout's own copy is "local").
const bundled = join(root, "resources", "lexorder", "law-data", "cn-mainland");
await mkdir(bundled, { recursive: true });
await writeFile(join(bundled, "pack.json"), JSON.stringify({ schemaVersion: 1, id: "practice-cn-mainland", jurisdiction: "cn-mainland", version: "2026.11.01" }));
Object.assign(process, { resourcesPath: join(root, "resources") });
afterEach(() => {
  mock.restore();
  setSystemTime();
});
afterAll(() => rm(root, { recursive: true, force: true }));

let configs = 0;
const newConfig = (): ServerConfig => ({
  host: "127.0.0.1", port: 0, token: "test", hostToken: "test", configPath: join(root, `profile-${++configs}`, "server.json"),
  approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [], authorizedRoots: [], readOnly: false,
  startedAt: 0, tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false,
});

const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const digest = "0".repeat(64);
const pack = (fields: Partial<LawDataPack> & Pick<LawDataPack, "id" | "kind" | "version">): LawDataPack => ({
  title: fields.id, schemaVersion: 1, file: `${fields.id}.gz`, url: `${fields.id}.gz`, size: 1, sha256: digest, rawSize: 1, rawSha256: digest,
  counts: {}, ...fields,
});
const catalogOf = (packs: LawDataPack[], practice: LawDataPack[] = [], version = "2026.12.12"): LawDataCatalog => ({
  schemaVersion: 1, version, jurisdiction: "cn-mainland", notesUrl: `https://example.test/releases/v${version}`, sources: [], packs, practice,
});
const installed = (id: string, kind: LawDataInstalled["kind"], version: string, extra: Partial<LawDataInstalled> = {}): LawDataInstalled => ({
  id, kind, title: id, version, file: `${id}.sqlite`, size: 1, sha256: digest, installedAt: "2026-11-01T00:00:00.000Z", counts: {}, ...extra,
});
const writeCache = async (config: ServerConfig, catalog: LawDataCatalog, fetchedAt?: string) => {
  await mkdir(lawDataDir(config), { recursive: true });
  await writeFile(join(lawDataDir(config), "catalog.json"), JSON.stringify({ url: defaultCatalogUrl, catalog, ...fetchedAt ? { fetchedAt } : {} }));
};
/** Serves the catalog and pack files from memory; counts catalog downloads. */
function serve(files: Record<string, Uint8Array | string | (() => Promise<never>)>) {
  const calls: string[] = [];
  mock.restore();
  spyOn(globalThis, "fetch").mockImplementation(Object.assign(async (input: Parameters<typeof fetch>[0]) => {
    const url = input instanceof Request ? input.url : String(input);
    calls.push(url);
    const body = files[url.slice(url.lastIndexOf("/") + 1)];
    if (typeof body === "function") return body();
    if (body === undefined) return new Response("missing", { status: 404 });
    return new Response(typeof body === "string" ? body : new Uint8Array(body));
  }, { preconnect: globalThis.fetch.preconnect }));
  return calls;
}

test("an update is offered when a pack's content changed after the installed version", () => {
  const items = [installed("statutes-national", "statutes", "2026.11.01"), installed("cases-national", "cases", "2026.11.01"),
    installed("practice-cn-mainland", "practice", "2026.11.01", { bundled: true, jurisdiction: "cn-mainland" })];
  const practice = pack({ id: "practice-cn-mainland", kind: "practice", jurisdiction: "cn-mainland", version: "2026.12.12", updatedIn: "2026.12.12" });
  // Renumbered only: updatedIn is still the installed release.
  const unchanged = catalogOf([pack({ id: "statutes-national", kind: "statutes", version: "2026.12.12", updatedIn: "2026.11.01" }),
    pack({ id: "cases-national", kind: "cases", version: "2026.12.12", updatedIn: "2026.10.01" })]);
  expect(lawDataUpdates(items, unchanged)).toEqual([]);
  // A catalog from before updatedIn: the version stands for it.
  const older = catalogOf([pack({ id: "statutes-national", kind: "statutes", version: "2026.12.12", title: "全国性法律法规" }),
    pack({ id: "cases-national", kind: "cases", version: "2026.11.01" })], [practice]);
  expect(lawDataUpdates(items, older)).toEqual([
    { id: "statutes-national", kind: "statutes", title: "全国性法律法规", jurisdiction: "cn-mainland", region: undefined, installed: "2026.11.01", available: "2026.12.12" },
    { id: "practice-cn-mainland", kind: "practice", title: "practice-cn-mainland", jurisdiction: "cn-mainland", region: undefined, installed: "2026.11.01", available: "2026.12.12" },
  ]);
  // A practice pack this version cannot read is not offered, however new.
  expect(lawDataUpdates(items, catalogOf([], [{ ...practice, schemaVersion: 2 }]))).toEqual([]);
  // A developer's checkout copy ("local") is never behind a release; packs not installed are not offered.
  expect(lawDataUpdates([installed("practice-cn-mainland", "practice", "local", { bundled: true })], catalogOf([], [practice]))).toEqual([]);
  expect(lawDataUpdates([], older)).toEqual([]);
  expect(lawDataUpdates(items, null)).toEqual([]);
});

test("the status and the settings view offer the installer's practice pack when the catalog has newer content", async () => {
  const config = newConfig();
  const calls = serve({});
  await writeCache(config, catalogOf([], [pack({ id: "practice-cn-mainland", kind: "practice", jurisdiction: "cn-mainland", version: "2026.12.12" })]),
    new Date().toISOString());
  const status = await readLawDataStatus(config);
  expect(status).toEqual({
    catalogVersion: "2026.12.12", notesUrl: "https://example.test/releases/v2026.12.12", refreshing: false,
    updates: [{ id: "practice-cn-mainland", kind: "practice", title: "practice-cn-mainland", jurisdiction: "cn-mainland", installed: "2026.11.01", available: "2026.12.12" }],
  });
  expect((await readLawData(config)).updates).toEqual(status.updates);
  // A fresh cache is read as it is.
  expect(calls).toEqual([]);
});

test("notes are linked only from an https address", async () => {
  const config = newConfig();
  await writeCache(config, { ...catalogOf([]), notesUrl: "http://example.test/notes" }, new Date().toISOString());
  expect((await readLawDataStatus(config)).notesUrl).toBeNull();
});

test("an old or untimed catalog is refreshed once in the background; a failure stays silent and waits an hour", async () => {
  const config = newConfig();
  await writeCache(config, catalogOf([]), new Date(Date.now() - 60 * 60 * 1000).toISOString());
  expect(serve({})).toEqual([]);
  expect((await readLawDataStatus(config)).refreshing).toBe(false);

  // Written before fetch times were kept: stale. The download fails.
  await writeCache(config, catalogOf([]));
  let fail = () => {};
  const failing = new Promise<void>(resolve => { fail = resolve; });
  const calls = serve({ "catalog.json": async () => {
    await failing;
    throw new TypeError("fetch failed");
  } });
  const first = await readLawDataStatus(config);
  expect(first.refreshing).toBe(true);
  expect(first.catalogVersion).toBe("2026.12.12");
  expect((await readLawDataStatus(config)).refreshing).toBe(true);
  fail();
  await settleLawDataStatus(config);
  expect(calls).toEqual([defaultCatalogUrl]);
  expect((await readLawData(config)).catalogError).toBeNull();
  // Within the hour nothing is tried again.
  setSystemTime(new Date(Date.now() + 59 * 60 * 1000));
  expect((await readLawDataStatus(config)).refreshing).toBe(false);
  expect(calls).toHaveLength(1);

  // After it the next check downloads, and the newer catalog is kept with its time.
  setSystemTime(new Date(Date.now() + 2 * 60 * 1000));
  serve({ "catalog.json": JSON.stringify(catalogOf([], [], "2027.01.05")) });
  expect((await readLawDataStatus(config)).refreshing).toBe(true);
  await settleLawDataStatus(config);
  const after = await readLawDataStatus(config);
  expect(after).toMatchObject({ catalogVersion: "2027.01.05", notesUrl: "https://example.test/releases/v2027.01.05", refreshing: false });
  expect(JSON.parse(await readFile(join(lawDataDir(config), "catalog.json"), "utf8")).fetchedAt).toBe(new Date().toISOString());

  // A day later it is old again.
  setSystemTime(new Date(Date.now() + 24 * 60 * 60 * 1000 + 1));
  const calls2 = serve({ "catalog.json": JSON.stringify(catalogOf([], [], "2027.02.02")) });
  expect((await readLawDataStatus(config)).refreshing).toBe(true);
  await settleLawDataStatus(config);
  expect(calls2).toEqual([defaultCatalogUrl]);
});

test("installing keeps a done result, clears law data caches and tells the app windows; removing does too", async () => {
  const config = newConfig();
  let cleared = 0;
  onLawDataChange(() => { cleared++; });
  const changes: string[] = [];
  const stop = onSyncChange(config, change => changes.push(change));

  // A small statute pack as a release ships it: SQLite without the full-text index, gzipped.
  const source = join(root, "source.sqlite");
  const db = await openSqlite(source);
  db.run("create table statutes(id text primary key, title text not null)");
  db.run("create table articles(statute_id text not null, seq integer not null, text text not null, primary key(statute_id, seq))");
  db.run("insert into statutes values ('t', '虚构星港管理法')");
  db.run("insert into articles values ('t', 0, '第一条 星港船舶应当按时停泊。')");
  db.close();
  const raw = await readFile(source);
  const gz = gzipSync(raw);
  const statutes = pack({ id: "statutes-national", kind: "statutes", version: "2026.12.12", file: "statutes-national.sqlite.gz",
    url: "statutes-national.sqlite.gz", size: gz.length, sha256: sha256(gz), rawSize: raw.length, rawSha256: sha256(raw) });
  serve({ "catalog.json": JSON.stringify(catalogOf([statutes])), "statutes-national.sqlite.gz": gz });

  const settled = async () => {
    for (let i = 0; i < 200; i++) {
      const view = await readLawData(config);
      const job = view.jobs["statutes-national"];
      if (!job || !["downloading", "verifying", "indexing"].includes(job.phase)) return view;
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    throw new Error("install did not finish");
  };
  expect((await installLawDataPack(config, "statutes-national")).jobs["statutes-national"]?.phase).toBe("downloading");
  let view = await settled();
  expect(view.jobs["statutes-national"]).toMatchObject({ phase: "done", version: "2026.12.12", error: null });
  expect(view.installed.map(item => [item.id, item.version])).toContainEqual(["statutes-national", "2026.12.12"]);
  expect(view.updates).toEqual([]);
  expect([cleared, changes]).toEqual([1, ["lawData"]]);
  // The indexed pack reads through a read-only handle.
  const file = join(lawDataDir(config), view.installed.find(item => item.id === "statutes-national")?.file ?? "");
  expect(await withPack(file, db => db.get("select count(*) as n from articles_fts where articles_fts match ?", ["\"按时停泊\""])?.n)).toBe(1);

  // Installing again replaces the done result.
  expect((await installLawDataPack(config, "statutes-national")).jobs["statutes-national"]?.phase).toBe("downloading");
  view = await settled();
  expect(view.jobs["statutes-national"]?.phase).toBe("done");
  expect([cleared, changes]).toEqual([2, ["lawData", "lawData"]]);

  view = await deleteLawDataPack(config, "statutes-national");
  expect(view.jobs["statutes-national"]).toBeUndefined();
  expect(view.installed.some(item => item.id === "statutes-national")).toBe(false);
  expect([cleared, changes]).toEqual([3, ["lawData", "lawData", "lawData"]]);
  // A removed pack is not recreated as an empty file by a late read.
  await expect(withPack(file, db => db.get("select 1"))).rejects.toThrow();
  expect(existsSync(file)).toBe(false);

  // Nothing installed, nothing to announce; nor does the startup pass.
  await deleteLawDataPack(config, "statutes-national");
  applyPracticeData(config);
  expect([cleared, changes.length]).toEqual([3, 3]);
  stop();
});
