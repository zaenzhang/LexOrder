import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ReviewLibrary, builtinReviewLibrary } from "../reviews/library.js";
import { closeEigenweltConnectionForTests } from "../eigenwelt-connection-store.js";
import type { ServerConfig } from "../types.js";
import { importReviewPacks, listReviewPacks, readReviewPack } from "./review-packs.js";
import { practiceData } from "./resources.js";
import { LexorderReviewPackSchema } from "./schema.js";

let root: string;
let config: ServerConfig;
let library: ReviewLibrary;
let previousDb: string | undefined;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "lexorder-review-packs-"));
  previousDb = process.env.LEGALWORK_RUNTIME_DB;
  process.env.LEGALWORK_RUNTIME_DB = join(root, "runtime.sqlite");
  config = { host: "127.0.0.1", port: 0, token: "test", hostToken: "host", configPath: join(root, "server.json"), approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [], authorizedRoots: [], readOnly: false, startedAt: 0, tokenSource: "cli", hostTokenSource: "cli", logFormat: "pretty", logRequests: false };
  library = new ReviewLibrary(config);
});
afterEach(async () => { await closeEigenweltConnectionForTests(config); Bun.gc(true); if (previousDb === undefined) delete process.env.LEGALWORK_RUNTIME_DB; else process.env.LEGALWORK_RUNTIME_DB = previousDb; await rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 30 }); });
const personal = async () => (await library.list("en")).filter(item => item.source === "personal");

test("six shipped Chinese prompt sets can be read before any personal copy exists", async () => {
  expect((await listReviewPacks(config)).packs).toHaveLength(6);
  expect((await listReviewPacks(config)).packs.every(pack => pack.state === "available")).toBe(true);
  expect((await readReviewPack("sales-contract")).columns[0]?.citations.length).toBeGreaterThan(0);
  expect(await personal()).toHaveLength(0);
  const entries = await library.list("de");
  const originals = entries.filter(entry => entry.source === "bundled");
  expect(originals).toHaveLength(6);
  expect(originals.every(entry => entry.applicability?.kind === "jurisdictions" && entry.applicability.codes.join() === "cn-mainland")).toBe(true);
  expect(originals.every(entry => entry.bundledPack?.status === "draft" && entry.bundledPack.contentLanguage === "zh-Hans")).toBe(true);
  expect(originals.every(entry => entry.applicabilityStatement?.includes("草稿"))).toBe(true);
  expect((await listReviewPacks(config)).packs.every(pack => pack.installedLibraryId === null)).toBe(true);
  for (const language of ["en", "de"] satisfies Array<"en" | "de">) {
    expect(builtinReviewLibrary(language).every(entry => entry.applicability?.kind === "general" && entry.applicability.codes.length === 0)).toBe(true);
    expect(builtinReviewLibrary(language).every(entry => entry.applicabilityStatement?.length)).toBe(true);
  }
});

test("repeated explicit import retains edited personal content and its stable references", async () => {
  await importReviewPacks(config, { packId: "sales-contract" });
  const entry = (await personal())[0]!;
  await library.save({ ...entry, name: "律所自定义买卖审阅", tags: [], columns: entry.columns.map((column, index) => index ? column : { ...column, question: "人工修改的审阅标准" }) });
  await importReviewPacks(config, {});
  await importReviewPacks(config, { packId: "sales-contract" });
  const preserved = (await personal()).find(item => item.id === entry.id)!;
  expect(preserved.name).toBe("律所自定义买卖审阅");
  expect(preserved.columns[0]?.question).toBe("人工修改的审阅标准");
  expect(preserved.version).toBe(2);
  expect((await listReviewPacks(config)).packs.find(pack => pack.id === "sales-contract")?.state).toBe("edited");
});

test("bulk import preserves deleted choices and a per-item selection explicitly restores one", async () => {
  await importReviewPacks(config, {});
  const entry = (await personal()).find(item => item.hubItemId?.startsWith("lexorder:sales-contract"))!;
  await library.remove(entry.id);
  await importReviewPacks(config, {});
  expect((await personal()).some(item => item.id === entry.id || item.hubItemId?.startsWith("lexorder:sales-contract"))).toBe(false);
  expect((await listReviewPacks(config)).packs.find(pack => pack.id === "sales-contract")?.state).toBe("removed");
  for (const language of ["en", "de"] satisfies Array<"en" | "de">) {
    const listed = await library.list(language);
    expect(listed.filter(item => item.source === "bundled")).toHaveLength(6);
    expect(listed.some(item => item.source === "personal" && item.hubItemId?.startsWith("lexorder:sales-contract"))).toBe(false);
  }
  expect((await listReviewPacks(config)).packs.find(pack => pack.id === "sales-contract")?.installedLibraryId).toBeNull();
  await importReviewPacks(config, { packId: "sales-contract" });
  expect((await personal()).filter(item => item.hubItemId?.startsWith("lexorder:sales-contract"))).toHaveLength(1);
  expect((await listReviewPacks(config)).packs.find(pack => pack.id === "sales-contract")?.state).toBe("installed");
  expect((await listReviewPacks(config)).packs.find(pack => pack.id === "sales-contract")?.installedLibraryId).toBe((await personal()).find(item => item.hubItemId?.startsWith("lexorder:sales-contract"))?.id);
});

test("personal scope declarations survive omitted edits, copying and Team sharing without inventing scope for legacy entries", async () => {
  const base = { name: "Synthetic mixed set", kind: "set", language: "de", tags: [], columns: [{ key: "q", label: "Synthetic document question", question: "What does the synthetic document say?", kind: "text" }] };
  const legacy = await library.save(base);
  expect(legacy.applicability).toBeUndefined();
  const first = await library.save({ ...base, applicability: { kind: "jurisdictions", codes: ["cn-mainland", "DE"] }, applicabilityStatement: "Synthetic author declaration, not a legal audit." });
  const edited = await library.save({ ...base, id: first.id, version: first.version, name: "Edited synthetic mixed set" });
  expect(edited.applicability).toEqual({ kind: "jurisdictions", codes: ["cn-mainland", "DE"] });
  expect(edited.applicabilityStatement).toBe(first.applicabilityStatement);
  const shared = await library.shareable(edited.id);
  const installed = await library.installShared("synthetic-team-id", { set: shared });
  expect(installed.applicability).toEqual(first.applicability);
  expect(installed.applicabilityStatement).toBe(first.applicabilityStatement);
  expect(installed.source).toBe("personal");
  expect(installed.columns[0]?.libraryId).toBe(installed.id);
  const copy = await library.save({ ...shared, kind: "set" });
  expect(copy.applicability).toEqual(first.applicability);
  expect(copy.id).not.toBe(first.id);
  expect((await library.list("en")).find(item => item.id === legacy.id)?.applicability).toBeUndefined();
  await library.remove(first.id);
  expect((await library.list("en")).some(item => item.id === first.id)).toBe(false);
  expect((await library.list("de")).some(item => item.id === copy.id)).toBe(true);
});

test("new bundle versions create independent copies without replacing an earlier edited set", async () => {
  await importReviewPacks(config, { packId: "sales-contract" });
  const entry = (await personal())[0]!;
  await library.save({ ...entry, name: "保留旧版及引用" });
  const directory = join(root, "new-release");
  await mkdir(directory);
  const old = LexorderReviewPackSchema.parse(JSON.parse(await readFile(join(practiceData("cn-mainland"), "review-packs", "sales-contract.json"), "utf8")));
  await writeFile(join(directory, "sales-contract.json"), JSON.stringify({ ...old, version: "2.0.0" }));
  await importReviewPacks(config, { packId: "sales-contract" }, directory);
  const entries = await personal();
  expect(entries).toHaveLength(2);
  expect(entries.find(item => item.id === entry.id)).toMatchObject({ name: "保留旧版及引用", version: 2 });
  expect(entries.some(item => item.hubItemId === "lexorder:sales-contract@2.0.0")).toBe(true);
});
