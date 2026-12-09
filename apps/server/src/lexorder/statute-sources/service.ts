import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import type { ServerConfig } from "../../types.js";
import { readJson, writeJson } from "../json-store.js";
import { lexorderSettingsPath } from "../settings-path.js";
import { statuteIndex, statuteFile } from "../statute-schema.js";
import { tarMarkdown, zipMarkdown, type ArchiveSelect, type MarkdownEntry } from "./archive.js";
import { mergeStatuteParts, NotArticleStructuredError, parseStatuteMarkdown, type ParsedStatute } from "./markdown.js";
import { lawrefbookSource, prebuiltPath, sourceMarkdownPath, type StatuteSource } from "./registry.js";
import { installPrebuiltCases } from "../case-library/install.js";

const execFileAsync = promisify(execFile);
const httpUrl = z.url({ protocol: /^https?$/ });
export const StatuteDownloadInputSchema = z.strictObject({ downloadUrl: httpUrl.optional() });
export const StatuteImportInputSchema = z.strictObject({ path: z.string().trim().min(1).refine(isAbsolute) });

const sourceStatusSchema = z.object({
  sourceId: z.string(), downloadUrl: httpUrl,
  phase: z.enum(["idle", "downloading", "importing", "ready", "cancelled", "error"]),
  processed: z.int().nonnegative(), total: z.int().nonnegative(),
  downloadedBytes: z.int().nonnegative(), totalBytes: z.int().nonnegative().nullable(),
  importedStatutes: z.int().nonnegative(), importedArticles: z.int().nonnegative(),
  commit: z.string().nullable(), importedAt: z.iso.datetime().nullable(),
  failures: z.array(z.object({ path: z.string(), reason: z.string() })),
  skipped: z.array(z.object({ path: z.string(), reason: z.string() })).default([]),
  hasLibrary: z.boolean(), error: z.string().nullable(),
  /** Data version from a prebuilt manifest, such as manifest.version. */
  version: z.string().nullable().default(null),
  importedCases: z.int().nonnegative().default(0),
});
export type StatuteSourceStatus = z.infer<typeof sourceStatusSchema>;
/** statutes and cases of one source install and report separately, with the same download machinery. */
export type SourceKind = "statutes" | "cases";
type State = { status: StatuteSourceStatus; source: StatuteSource; kind: SourceKind; controller?: AbortController; completion?: Promise<void> };
type Config = Pick<ServerConfig, "configPath">;
export type LocalStatuteUpload = { name: string; bytes: Uint8Array };

const states = new Map<string, Promise<State>>();
export const installedSourcePath = (config: Config, source: StatuteSource, kind: SourceKind = "statutes") =>
  lexorderSettingsPath(config, `${kind}/${source.id}`);
const sourcePath = (config: Config, state: Pick<State, "source" | "kind">) => installedSourcePath(config, state.source, state.kind);
const statusPath = (config: Config, state: Pick<State, "source" | "kind">) =>
  lexorderSettingsPath(config, `${state.kind === "cases" ? "case" : "statute"}-sources/${state.source.id}.json`);

function emptyStatus(source: StatuteSource, downloadUrl = source.downloadUrl): StatuteSourceStatus {
  return { sourceId: source.id, downloadUrl, phase: "idle", processed: 0, total: 0,
    downloadedBytes: 0, totalBytes: null, importedStatutes: 0, importedArticles: 0,
    commit: null, importedAt: null, failures: [], skipped: [], hasLibrary: false, error: null, version: null, importedCases: 0 };
}

async function stateFor(config: Config, source: StatuteSource, kind: SourceKind): Promise<State> {
  const key = statusPath(config, { source, kind });
  const existing = states.get(key);
  if (existing) return existing;
  const loading = (async (): Promise<State> => {
    const saved = sourceStatusSchema.safeParse(await readJson(key));
    const status = saved.success ? saved.data : emptyStatus(source);
    if (source.legacyDownloadUrls?.includes(status.downloadUrl)) status.downloadUrl = source.downloadUrl;
    const installed = sourceStatusSchema.safeParse(await readJson(join(sourcePath(config, { source, kind }), "source.json")));
    status.hasLibrary = installed.success;
    if (installed.success && status.phase !== "idle") {
      status.importedStatutes = installed.data.importedStatutes;
      status.importedArticles = installed.data.importedArticles;
      status.importedAt = installed.data.importedAt;
      status.commit = installed.data.commit;
      status.version = installed.data.version;
      status.importedCases = installed.data.importedCases;
    }
    if (status.phase === "downloading" || status.phase === "importing") {
      status.phase = "error";
      status.error = "The previous import was interrupted. Start the download or local import again.";
    }
    return { status, source, kind };
  })();
  states.set(key, loading);
  try { return await loading; }
  catch (error) { states.delete(key); throw error; }
}

async function persist(config: Config, state: State): Promise<void> {
  await writeJson(statusPath(config, state), state.status);
}

export async function getStatuteSourceStatus(
  config: Config, source = lawrefbookSource, kind: SourceKind = "statutes",
): Promise<StatuteSourceStatus> {
  return (await stateFor(config, source, kind)).status;
}

async function restoreInstalled(config: Config, state: State): Promise<void> {
  const installed = sourceStatusSchema.safeParse(await readJson(join(sourcePath(config, state), "source.json")));
  state.status.hasLibrary = installed.success;
  state.status.importedStatutes = installed.success ? installed.data.importedStatutes : 0;
  state.status.importedArticles = installed.success ? installed.data.importedArticles : 0;
  state.status.importedAt = installed.success ? installed.data.importedAt : null;
  state.status.commit = installed.success ? installed.data.commit : null;
  state.status.version = installed.success ? installed.data.version : null;
  state.status.importedCases = installed.success ? installed.data.importedCases : 0;
}

/** All generated paths stay under the server's own import/data folders. */
async function removeOwnedTree(path: string, parent: string): Promise<void> {
  const target = resolve(path), root = resolve(parent), child = relative(root, target);
  if (!child || child.startsWith("..") || isAbsolute(child)) throw new Error("Invalid statute import directory");
  await rm(target, { recursive: true, force: true });
}

async function install(config: Config, state: State, stage: string): Promise<void> {
  const target = sourcePath(config, state), parent = dirname(target);
  const backupRoot = lexorderSettingsPath(config, "statute-source-imports");
  const backup = join(backupRoot, `${state.kind}-${state.source.id}-${randomUUID()}.previous`);
  await mkdir(parent, { recursive: true });
  await mkdir(backupRoot, { recursive: true });
  const exists = await stat(target).then(() => true, error => {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return false;
    throw error;
  });
  if (exists) await rename(target, backup);
  try { await rename(stage, target); }
  catch (error) {
    if (exists) await rename(backup, target);
    throw error;
  }
  if (exists) await removeOwnedTree(backup, backupRoot).catch(() => undefined);
}

async function commitForFolder(path: string): Promise<string | null> {
  try {
    const result = await execFileAsync("git", ["-C", path, "rev-parse", "HEAD"], { windowsHide: true });
    const commit = result.stdout.trim();
    return /^[a-f0-9]{40,64}$/iu.test(commit) ? commit.toLowerCase() : null;
  } catch { return null; }
}

async function folderEntries(root: string, signal: AbortSignal): Promise<{ path: string; absolute: string }[]> {
  const entries: { path: string; absolute: string }[] = [];
  const walk = async (directory: string) => {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      signal.throwIfAborted();
      if (entry.name === ".git" || entry.name === "DLC" || entry.name === "案例") continue;
      const absolute = join(directory, entry.name);
      if (entry.isDirectory()) await walk(absolute);
      else if (entry.isFile()) {
        const path = sourceMarkdownPath(relative(root, absolute));
        if (path) entries.push({ path, absolute });
      }
    }
  };
  await walk(root);
  return entries;
}

async function* readFolderEntries(entries: { path: string; absolute: string }[], signal: AbortSignal): AsyncGenerator<MarkdownEntry> {
  for (const entry of entries) {
    signal.throwIfAborted();
    yield { path: entry.path, text: await readFile(entry.absolute, "utf8") };
  }
}

async function pinnedDownload(source: StatuteSource, url: string, signal: AbortSignal): Promise<{ url: string; commit: string | null }> {
  const embedded = /\/([a-f0-9]{40,64})(?:[/?#]|$)/iu.exec(url)?.[1];
  if (embedded) return { url, commit: embedded.toLowerCase() };
  if (url !== source.downloadUrl) return { url, commit: null };
  try {
    const response = await fetch(`${source.repositoryApi}/commits/${source.branch}`, {
      signal, headers: { Accept: "application/vnd.github+json", "User-Agent": "Lexorder" },
    });
    if (response.ok) {
      const data = z.object({ sha: z.string().regex(/^[a-f0-9]{40,64}$/iu) }).parse(await response.json());
      return { url: `${source.repository.replace("https://github.com/", "https://codeload.github.com/")}/tar.gz/${data.sha}`, commit: data.sha };
    }
  } catch (error) { if (signal.aborted) throw error; }
  // The codeload archive itself also supplies its commit in a PAX header.
  return { url, commit: null };
}

const catalogSchema = z.object({
  schemaVersion: z.literal(1),
  version: z.string().min(1),
  packages: z.array(z.object({
    id: z.string().min(1), kind: z.enum(["statutes", "cases"]), version: z.string().min(1),
    /** Absolute, or relative to the catalog's address. */
    url: z.string().min(1),
    sha256: z.string().regex(/^[a-f0-9]{64}$/u), size: z.int().positive(),
  })),
});
type CatalogPackage = z.infer<typeof catalogSchema>["packages"][number];

/** A release catalog names one versioned package per kind with its digest; the archive itself is fetched separately. */
async function catalogPackage(url: string, kind: SourceKind, signal: AbortSignal): Promise<CatalogPackage> {
  const response = await fetch(url, { signal, headers: { Accept: "application/json", "User-Agent": "Lexorder" } });
  if (!response.ok) throw new Error(`Data catalog download failed (HTTP ${response.status})`);
  const catalog = catalogSchema.parse(await response.json());
  const item = catalog.packages.find(entry => entry.kind === kind);
  if (!item) throw new Error(`The data catalog ${catalog.version} has no ${kind} package`);
  return { ...item, url: new URL(item.url, url).href };
}

async function fileSha256(path: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

async function downloadArchive(url: string, destination: string, state: State, signal: AbortSignal): Promise<string | null> {
  if (/\.json$/iu.test(new URL(url).pathname)) {
    const item = await catalogPackage(url, state.kind, signal);
    await downloadArchive(item.url, destination, state, signal);
    const [digest, info] = await Promise.all([fileSha256(destination), stat(destination)]);
    if (digest !== item.sha256 || info.size !== item.size) throw new Error(`The ${item.id} ${item.version} download does not match its catalog digest`);
    return null;
  }
  const pinned = await pinnedDownload(state.source, url, signal);
  const response = await fetch(pinned.url, { signal });
  if (!response.ok || !response.body) throw new Error(`Statute download failed (HTTP ${response.status})`);
  const size = Number(response.headers.get("content-length"));
  state.status.totalBytes = Number.isSafeInteger(size) && size > 0 ? size : null;
  const progress = new Transform({ transform(chunk: Buffer, _encoding, done) {
    state.status.downloadedBytes += chunk.length;
    done(null, chunk);
  } });
  const reader = response.body.getReader();
  async function* chunks(): AsyncGenerator<Uint8Array> {
    try {
      while (true) {
        signal.throwIfAborted();
        const next = await reader.read();
        if (next.done) return;
        yield next.value;
      }
    } finally {
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
  }
  await pipeline(Readable.from(chunks()), progress, createWriteStream(destination), { signal });
  return pinned.commit;
}

async function convertEntries(
  config: Config, state: State, stage: string, entries: AsyncIterable<MarkdownEntry> | Iterable<MarkdownEntry>, signal: AbortSignal,
): Promise<void> {
  const groups = new Map<string, ParsedStatute[]>();
  let persistedAt = Date.now();
  for await (const entry of entries) {
    signal.throwIfAborted();
    try {
      const parsed = parseStatuteMarkdown(entry.path, entry.text, state.status.commit);
      const key = parsed.statute.id;
      const group = groups.get(key) ?? [];
      group.push(parsed);
      groups.set(key, group);
    } catch (error) {
      (error instanceof NotArticleStructuredError ? state.status.skipped : state.status.failures)
        .push({ path: entry.path, reason: error instanceof Error ? error.message : String(error) });
    }
    state.status.processed += 1;
    if (Date.now() - persistedAt >= 500) {
      await persist(config, state);
      persistedAt = Date.now();
    }
  }
  const converted: z.infer<typeof statuteFile>[] = [];
  for (const group of groups.values()) {
    signal.throwIfAborted();
    try { converted.push(mergeStatuteParts(group)); }
    catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      state.status.failures.push(...group.map(part => ({ path: part.path, reason })));
    }
  }
  if (!converted.length) throw new Error("No statute articles could be imported from this source");
  const versions = new Map<string, z.infer<typeof statuteFile>[]>();
  for (const statute of converted) {
    const laws = versions.get(statute.title) ?? [];
    laws.push(statute);
    versions.set(statute.title, laws);
  }
  for (const laws of versions.values()) {
    laws.sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
    for (let index = 0; index + 1 < laws.length; index += 1) {
      if (laws[index + 1].effectiveFrom > laws[index].effectiveFrom) laws[index].effectiveTo = laws[index + 1].effectiveFrom;
    }
  }
  const indexEntries: z.infer<typeof statuteIndex>["statutes"] = [];
  for (const statute of converted) {
    signal.throwIfAborted();
    const file = `${statute.id}.json`;
    await writeJson(join(stage, file), statute);
    const { articles, schemaVersion: _schemaVersion, ...metadata } = statute;
    indexEntries.push({ ...metadata, file, articleCount: articles.length });
  }
  const installed = sourceStatusSchema.parse({ ...state.status, importedStatutes: converted.length,
    importedArticles: converted.reduce((sum, statute) => sum + statute.articles.length, 0),
    importedAt: new Date().toISOString(), hasLibrary: true, phase: "ready" });
  await writeJson(join(stage, "index.json"), statuteIndex.parse({
    schemaVersion: 1, jurisdiction: state.source.jurisdiction, statutes: indexEntries,
  }));
  await writeJson(join(stage, "source.json"), installed);
  signal.throwIfAborted();
  await install(config, state, stage);
  state.status = installed;
}

const reportList = z.array(z.union([z.string(), z.object({ path: z.string(), reason: z.string().optional() })]))
  .transform(items => items.map(item => typeof item === "string" ? { path: item, reason: "" } : { path: item.path, reason: item.reason ?? "" }));
const importReport = z.object({ sourceCommit: z.string().nullable().optional(), skipped: reportList.default([]), failures: reportList.default([]) });
export const prebuiltManifest = z.object({ version: z.string().min(1) });
const safeName = /^[^\\/:*?"<>|]+\.json$/u;

/** Prebuilt files are already in the app's format: validate each against the schema, then install as-is. */
async function installPrebuiltStatutes(
  config: Config, state: State, stage: string, entries: AsyncIterable<MarkdownEntry> | Iterable<MarkdownEntry>, signal: AbortSignal,
): Promise<void> {
  let indexText: string | undefined, reportText: string | undefined, manifestText: string | undefined;
  const written = new Set<string>();
  for await (const entry of entries) {
    signal.throwIfAborted();
    state.status.processed += 1;
    const name = entry.path.slice("statutes/".length);
    if (entry.path === "manifest.json") manifestText = entry.text;
    else if (name === "index.json") indexText = entry.text;
    else if (name === "import-report.json") reportText = entry.text;
    else if (entry.path.startsWith("statutes/") && safeName.test(name)) {
      await writeFile(join(stage, name), entry.text);
      written.add(name);
    }
  }
  if (!indexText) throw new Error("The download has no statutes/index.json");
  const index = statuteIndex.parse(JSON.parse(indexText));
  const report = reportText ? importReport.parse(JSON.parse(reportText)) : { skipped: [], failures: [] };
  state.status.skipped.push(...report.skipped);
  state.status.failures.push(...report.failures);
  const statutes: typeof index.statutes = [];
  for (const entry of index.statutes) {
    signal.throwIfAborted();
    try {
      if (!written.has(entry.file)) throw new Error("File missing from the download");
      const file = statuteFile.parse(JSON.parse(await readFile(join(stage, entry.file), "utf8")));
      if (file.id !== entry.id || file.versionId !== entry.versionId || file.articles.length !== entry.articleCount) {
        throw new Error("File does not match its index entry");
      }
      statutes.push(entry);
    } catch (error) {
      state.status.failures.push({ path: `statutes/${entry.file}`, reason: error instanceof Error ? error.message : String(error) });
    }
  }
  if (!statutes.length) throw new Error("No statute articles could be imported from this source");
  await writeJson(join(stage, "index.json"), statuteIndex.parse({ ...index, statutes }));
  const version = manifestText ? prebuiltManifest.safeParse(JSON.parse(manifestText)).data?.version ?? null : null;
  const installed = sourceStatusSchema.parse({ ...state.status, importedStatutes: statutes.length,
    importedArticles: statutes.reduce((sum, statute) => sum + statute.articleCount, 0), version,
    importedAt: new Date().toISOString(), hasLibrary: true, phase: "ready" });
  await writeJson(join(stage, "source.json"), installed);
  signal.throwIfAborted();
  await install(config, state, stage);
  state.status = installed;
}

function archiveSelect(state: State): ArchiveSelect {
  if (state.kind === "cases") return name => prebuiltPath("cases", name);
  return state.source.format === "prebuilt-json" ? name => prebuiltPath("statutes", name) : name => sourceMarkdownPath(name);
}

async function convert(
  config: Config, state: State, stage: string, entries: AsyncIterable<MarkdownEntry> | Iterable<MarkdownEntry>, signal: AbortSignal,
): Promise<void> {
  if (state.kind === "cases") {
    const result = await installPrebuiltCases(stage, entries, signal, () => { state.status.processed += 1; });
    const installed = sourceStatusSchema.parse({ ...state.status, importedCases: result.count, version: result.version,
      importedAt: new Date().toISOString(), hasLibrary: true, phase: "ready" });
    await writeJson(join(stage, "source.json"), installed);
    signal.throwIfAborted();
    await install(config, state, stage);
    state.status = installed;
  } else if (state.source.format === "prebuilt-json") await installPrebuiltStatutes(config, state, stage, entries, signal);
  else await convertEntries(config, state, stage, entries, signal);
}

async function runImport(
  config: Config, state: State, signal: AbortSignal,
  task: (temporary: string) => Promise<{ entries: AsyncIterable<MarkdownEntry> | Iterable<MarkdownEntry>; total: number }>,
): Promise<void> {
  const temporaryRoot = lexorderSettingsPath(config, "statute-source-imports");
  const temporary = join(temporaryRoot, randomUUID());
  const stage = join(temporary, "library");
  try {
    await mkdir(stage, { recursive: true });
    const prepared = await task(temporary);
    state.status.total = prepared.total;
    state.status.phase = "importing";
    await persist(config, state);
    await convert(config, state, stage, prepared.entries, signal);
  } catch (error) {
    await restoreInstalled(config, state);
    state.status.phase = signal.aborted ? "cancelled" : "error";
    state.status.error = signal.aborted ? null : error instanceof Error ? error.message : String(error);
  } finally {
    state.controller = undefined;
    await removeOwnedTree(temporary, temporaryRoot).catch(() => undefined);
    await persist(config, state);
  }
}

async function begin(
  config: Config, source: StatuteSource, kind: SourceKind, phase: "downloading" | "importing", downloadUrl?: string,
): Promise<{ state: State; started: boolean }> {
  const state = await stateFor(config, source, kind);
  if (state.controller) return { state, started: false };
  state.status = { ...state.status, phase, processed: 0, total: 0, downloadedBytes: 0, totalBytes: null,
    failures: [], skipped: [], error: null, downloadUrl: downloadUrl ?? state.status.downloadUrl };
  state.controller = new AbortController();
  try { await persist(config, state); }
  catch (error) { state.controller = undefined; throw error; }
  return { state, started: true };
}

export async function startStatuteSourceDownload(
  config: Config, input: z.infer<typeof StatuteDownloadInputSchema>, source = lawrefbookSource, kind: SourceKind = "statutes",
): Promise<StatuteSourceStatus> {
  const { state, started } = await begin(config, source, kind, "downloading", input.downloadUrl);
  const controller = state.controller;
  if (!started || !controller) return state.status;
  state.completion = runImport(config, state, controller.signal, async temporary => {
    const archive = join(temporary, "source.tar.gz");
    state.status.commit = await downloadArchive(state.status.downloadUrl, archive, state, controller.signal);
    let total = 0;
    const onCommit = (commit: string) => { state.status.commit = commit; };
    const select = archiveSelect(state);
    for await (const _entry of tarMarkdown(archive, controller.signal, false, onCommit, select)) total += 1;
    return { entries: tarMarkdown(archive, controller.signal, true, onCommit, select), total };
  }).catch(error => {
    state.status.phase = "error";
    state.status.error = error instanceof Error ? error.message : String(error);
  });
  return state.status;
}

export async function importStatuteSource(
  config: Config, input: z.infer<typeof StatuteImportInputSchema> | { files: LocalStatuteUpload[] },
  source = lawrefbookSource, kind: SourceKind = "statutes",
): Promise<StatuteSourceStatus> {
  const { state, started } = await begin(config, source, kind, "importing");
  const controller = state.controller;
  if (!started || !controller) return state.status;
  state.completion = runImport(config, state, controller.signal, async temporary => {
    state.status.commit = null;
    const onCommit = (commit: string) => { state.status.commit = commit; };
    const select = archiveSelect(state);
    if ("files" in input) {
      const zip = input.files.length === 1 && /\.zip$/iu.test(input.files[0].name) ? input.files[0] : undefined;
      if (zip) {
        const archive = join(temporary, "source.zip");
        await writeFile(archive, zip.bytes);
        const entries = await zipMarkdown(archive, controller.signal, onCommit, select);
        return { entries, total: entries.length };
      }
      const tar = input.files.length === 1 && /\.(?:tar\.gz|tgz)$/iu.test(input.files[0].name) ? input.files[0] : undefined;
      if (tar) {
        const archive = join(temporary, "source.tar.gz");
        await writeFile(archive, tar.bytes);
        let total = 0;
        for await (const _entry of tarMarkdown(archive, controller.signal, false, onCommit, select)) total += 1;
        return { entries: tarMarkdown(archive, controller.signal, true, onCommit, select), total };
      }
      const entries = input.files.flatMap(file => {
        const path = sourceMarkdownPath(file.name);
        return path ? [{ path, text: Buffer.from(file.bytes).toString("utf8") }] : [];
      });
      return { entries, total: entries.length };
    }
    const localPath = resolve(input.path);
    const info = await stat(localPath);
    if (info.isDirectory()) {
      state.status.commit = await commitForFolder(localPath);
      if (state.kind === "cases" || source.format === "prebuilt-json") throw new ApiError(400, "lexorder_statute_import", "Choose the downloaded ZIP or tar.gz archive");
      const entries = await folderEntries(localPath, controller.signal);
      return { entries: readFolderEntries(entries, controller.signal), total: entries.length };
    }
    if (!info.isFile() || !/\.zip$/iu.test(localPath)) throw new ApiError(400, "lexorder_statute_import", "Choose a ZIP archive or a source folder");
    const entries = await zipMarkdown(localPath, controller.signal, onCommit, select);
    return { entries, total: entries.length };
  }).catch(error => {
    state.status.phase = "error";
    state.status.error = error instanceof Error ? error.message : String(error);
  });
  return state.status;
}

export async function cancelStatuteSource(config: Config, source = lawrefbookSource, kind: SourceKind = "statutes"): Promise<StatuteSourceStatus> {
  const state = await stateFor(config, source, kind);
  state.controller?.abort();
  await state.completion;
  return state.status;
}

export async function deleteStatuteSource(config: Config, source = lawrefbookSource, kind: SourceKind = "statutes"): Promise<StatuteSourceStatus> {
  const state = await stateFor(config, source, kind);
  state.controller?.abort();
  await state.completion;
  await removeOwnedTree(sourcePath(config, state), lexorderSettingsPath(config, kind));
  state.status = emptyStatus(source, state.status.downloadUrl);
  await persist(config, state);
  return state.status;
}
