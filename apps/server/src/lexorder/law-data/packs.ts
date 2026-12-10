import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream, readFileSync } from "node:fs";
import { mkdir, readdir, rename, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";
import { LawDataCatalogSchema, LawDataInstalledSchema } from "../schema.js";
import type {
  LawDataCatalog, LawDataInstalled, LawDataJob, LawDataPack, LawDataStatus, LawDataUpdate, LawDataView, LawDataSettingsSchema,
} from "@legalwork/types/lexorder-law-data";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import type { ServerConfig } from "../../types.js";
import { readJson, writeJson } from "../json-store.js";
import { readLegalContext } from "../legal-context-store.js";
import { lexorderSettingsPath } from "../settings-path.js";
import { tarTextFiles } from "./archive.js";
import { lawDataChanged } from "./changes.js";
import { usePracticeData } from "../resources.js";
import { indexCasePack, indexStatutePack } from "./indexes.js";
import { bundledPracticePacks, extractPracticePack, practiceSchemaVersion, replacesBundled } from "./practice.js";

export const defaultCatalogUrl = "https://github.com/zaenzhang/lexorder-law-data/releases/latest/download/catalog.json";
/** Reading needs the settings folder; installing and removing take the whole config to tell the app windows. */
type Config = Pick<ServerConfig, "configPath"> & Partial<Pick<ServerConfig, "workspaces">>;
const StateSchema = z.object({
  catalogUrl: z.string().optional(),
  regions: z.array(z.string()).default([]),
  installed: z.array(LawDataInstalledSchema).default([]),
});
type State = z.infer<typeof StateSchema>;
/** A cache without `fetchedAt` (written before it was recorded) counts as stale. */
const CachedCatalogSchema = z.object({ url: z.string(), catalog: LawDataCatalogSchema, fetchedAt: z.string().optional() });

export const lawDataDir = (config: Pick<ServerConfig, "configPath">) => lexorderSettingsPath(config, "law-data");
const statePath = (config: Pick<ServerConfig, "configPath">) => join(lawDataDir(config), "state.json");
const catalogPath = (config: Pick<ServerConfig, "configPath">) => join(lawDataDir(config), "catalog.json");
const jobs = new Map<string, { job: LawDataJob; controller: AbortController }>();
const activePhases: readonly LawDataJob["phase"][] = ["downloading", "verifying", "indexing"];
let catalogError: string | null = null;

async function readState(config: Pick<ServerConfig, "configPath">): Promise<State> {
  const raw = await readJson(statePath(config));
  return raw === undefined ? StateSchema.parse({}) : StateSchema.parse(raw);
}

async function updateState(config: Pick<ServerConfig, "configPath">, change: (state: State) => void): Promise<State> {
  return withFileWriteLock(statePath(config), async () => {
    const state = await readState(config);
    change(state);
    await writeJson(statePath(config), state);
    return state;
  });
}

/** Installed packs of one kind with their files; statutes come national first, then by region code. */
export async function installedLawData(config: Pick<ServerConfig, "configPath">, kind: LawDataPack["kind"]) {
  const state = await readState(config);
  return state.installed.filter(item => item.kind === kind)
    .sort((a, b) => (a.regionCode ?? "").localeCompare(b.regionCode ?? ""))
    .map(item => ({ ...item, path: join(lawDataDir(config), item.file) }));
}

/**
 * Points each jurisdiction at its downloaded practice pack when that is newer than the installer's copy, and back at
 * the installer's copy otherwise. Runs at startup before any request, so it reads the state file synchronously.
 */
export function applyPracticeData(config: Pick<ServerConfig, "configPath">): void {
  let state: State;
  try { state = StateSchema.parse(JSON.parse(readFileSync(statePath(config), "utf8"))); } catch { state = StateSchema.parse({}); }
  for (const pack of bundledPracticePacks()) usePracticeData(pack.jurisdiction, null);
  for (const item of state.installed) {
    if (item.kind !== "practice" || !item.jurisdiction) continue;
    usePracticeData(item.jurisdiction, replacesBundled(item.version, item.jurisdiction) ? join(lawDataDir(config), item.file) : null);
  }
}

async function cachedCatalog(config: Pick<ServerConfig, "configPath">) {
  const cached = CachedCatalogSchema.safeParse(await readJson(catalogPath(config)));
  return cached.success ? cached.data : null;
}

/** Downloads the catalog and caches it with the time it was fetched. */
async function fetchCatalog(config: Pick<ServerConfig, "configPath">, url: string, signal?: AbortSignal): Promise<LawDataCatalog> {
  const response = await fetch(url, { signal, headers: { Accept: "application/json", "User-Agent": "Lexorder" } });
  if (!response.ok) throw new Error(`数据目录暂时无法下载（HTTP ${response.status}）。请稍后重试，或从本地文件导入。`);
  const catalog = LawDataCatalogSchema.parse(await response.json());
  for (const pack of [...catalog.packs, ...catalog.practice]) pack.url = new URL(pack.url, url).href;
  await writeJson(catalogPath(config), { url, catalog, fetchedAt: new Date().toISOString() });
  return catalog;
}

export async function refreshLawDataCatalog(config: Pick<ServerConfig, "configPath">, signal?: AbortSignal): Promise<LawDataCatalog> {
  const url = (await readState(config)).catalogUrl ?? defaultCatalogUrl;
  try {
    const catalog = await fetchCatalog(config, url, signal);
    catalogError = null;
    return catalog;
  } catch (error) {
    // fetch reports an unreachable host as a bare TypeError, which says nothing to a lawyer.
    catalogError = error instanceof TypeError ? "无法连接数据发布地址。请检查网络后重试，或从本地文件导入。" : error instanceof Error ? error.message : String(error);
    throw new ApiError(502, "lexorder_law_data_catalog", catalogError);
  }
}

/** Provinces suggested for local regulations: the user's usual regions and those of matters' forum courts. */
async function suggestedPacks(config: Config, state: State, catalog: LawDataCatalog | null): Promise<string[]> {
  const locals = (catalog?.packs ?? []).filter(pack => pack.regionCode);
  const codes = new Set(state.regions);
  const courts = await Promise.all((config.workspaces ?? []).map(workspace =>
    readLegalContext(workspace.path).then(context => context.forumDetails?.institutionName ?? "", () => "")));
  for (const court of courts) {
    const pack = locals.find(item => item.region && court.startsWith(item.region));
    if (pack?.regionCode) codes.add(pack.regionCode);
  }
  return locals.filter(pack => pack.regionCode && codes.has(pack.regionCode)).map(pack => pack.id);
}

/** Installed packs as the settings page lists them: downloads in use, then the practice packs that came with the installer. */
function installedPacks(state: State): LawDataInstalled[] {
  const installed = state.installed.filter(item => item.kind !== "practice" || replacesBundled(item.version, item.jurisdiction ?? ""));
  const bundled = bundledPracticePacks().filter(pack => !installed.some(item => item.id === pack.id)).map((pack): LawDataInstalled => ({
    id: pack.id, kind: "practice", title: pack.id, version: pack.version, file: "", size: 0, sha256: "",
    installedAt: new Date(0).toISOString(), counts: pack.counts, jurisdiction: pack.jurisdiction, bundled: true,
  }));
  return [...installed, ...bundled];
}

/**
 * Installed packs whose catalog entry changed after the installed version. `updatedIn` names the release in which a
 * pack's content last changed, so a release that only renumbered it is not offered; versions compare as text.
 * A practice pack this version cannot read is never offered.
 */
export function lawDataUpdates(installed: readonly LawDataInstalled[], catalog: LawDataCatalog | null): LawDataUpdate[] {
  if (!catalog) return [];
  const packs = [...catalog.packs, ...catalog.practice];
  return installed.flatMap(item => {
    const pack = packs.find(entry => entry.id === item.id && entry.kind === item.kind);
    if (!pack || pack.kind === "practice" && (pack.schemaVersion !== practiceSchemaVersion || !pack.jurisdiction)) return [];
    if (!((pack.updatedIn ?? pack.version) > item.version)) return [];
    return [{
      id: pack.id, kind: pack.kind, title: pack.title, jurisdiction: pack.jurisdiction ?? catalog.jurisdiction ?? item.jurisdiction,
      region: pack.region, installed: item.version, available: pack.version,
    }];
  });
}

async function currentCatalog(config: Pick<ServerConfig, "configPath">, state: State) {
  const cached = await cachedCatalog(config);
  return cached?.url === (state.catalogUrl ?? defaultCatalogUrl) ? cached : null;
}

export async function readLawData(config: Config): Promise<LawDataView> {
  const state = await readState(config);
  const catalog = (await currentCatalog(config, state))?.catalog ?? null;
  const installed = installedPacks(state);
  return {
    catalogUrl: state.catalogUrl ?? defaultCatalogUrl, catalog, catalogError,
    installed, jobs: Object.fromEntries([...jobs].map(([id, entry]) => [id, entry.job])),
    regions: state.regions, suggested: await suggestedPacks(config, state, catalog), updates: lawDataUpdates(installed, catalog),
  };
}

const catalogMaxAgeMs = 24 * 60 * 60 * 1000;
const quietRetryMs = 60 * 60 * 1000;
/** Background catalog downloads of the status check, per settings folder: the one running, and when a failed one may retry. */
const quietRefreshes = new Map<string, { running: Promise<void> | null; retryAt: number }>();

/**
 * Downloads the catalog for the status check. A failure says nothing to anyone: it does not touch the error the
 * settings page shows, and the next attempt waits an hour.
 */
function refreshCatalogQuietly(config: Pick<ServerConfig, "configPath">, url: string): void {
  const key = lawDataDir(config);
  const entry = quietRefreshes.get(key) ?? { running: null, retryAt: 0 };
  if (entry.running || Date.now() < entry.retryAt) return;
  quietRefreshes.set(key, entry);
  entry.running = fetchCatalog(config, url, AbortSignal.timeout(60_000)).then(() => { entry.retryAt = 0; }, (error: unknown) => {
    entry.retryAt = Date.now() + quietRetryMs;
    console.warn("[lexorder] Background law data catalog check failed", error instanceof Error ? error.message : error);
  }).finally(() => { entry.running = null; });
}

/** Waits for a background catalog download of the status check, if one is running. For tests. */
export async function settleLawDataStatus(config: Pick<ServerConfig, "configPath">): Promise<void> {
  await quietRefreshes.get(lawDataDir(config))?.running;
}

/**
 * Cached catalog against installed packs, for the sidebar notice. A cache older than a day (or from before fetch
 * times were recorded) starts one background download; the answer says so and is not held up by it.
 */
export async function readLawDataStatus(config: Pick<ServerConfig, "configPath">): Promise<LawDataStatus> {
  const state = await readState(config);
  const cached = await currentCatalog(config, state);
  const fetchedAt = Date.parse(cached?.fetchedAt ?? "");
  if (!(Date.now() - fetchedAt < catalogMaxAgeMs)) refreshCatalogQuietly(config, state.catalogUrl ?? defaultCatalogUrl);
  const catalog = cached?.catalog ?? null;
  return {
    catalogVersion: catalog?.version ?? null, notesUrl: catalog?.notesUrl ?? null,
    refreshing: Boolean(quietRefreshes.get(lawDataDir(config))?.running), updates: lawDataUpdates(installedPacks(state), catalog),
  };
}

export async function writeLawDataSettings(config: Config, input: z.infer<typeof LawDataSettingsSchema>): Promise<LawDataView> {
  await updateState(config, state => {
    if (input.catalogUrl !== undefined) state.catalogUrl = input.catalogUrl === defaultCatalogUrl ? undefined : input.catalogUrl;
    if (input.regions) state.regions = [...new Set(input.regions)].sort();
  });
  return readLawData(config);
}

const hashing = (hash: ReturnType<typeof createHash>, onBytes: (count: number) => void) => new Transform({
  transform(chunk: Buffer, _encoding, callback) { hash.update(chunk); onBytes(chunk.length); callback(null, chunk); },
});

async function download(pack: LawDataPack, job: LawDataJob, temporary: string, signal: AbortSignal): Promise<{ gz: string; raw: string }> {
  const response = await fetch(pack.url, { signal, headers: { "User-Agent": "Lexorder" } });
  if (!response.ok || !response.body) throw new Error(`${pack.file} 下载失败（HTTP ${response.status}），请稍后重试。`);
  const gz = join(temporary, pack.file), raw = join(temporary, "raw");
  const compressed = createHash("sha256");
  const reader = response.body.getReader();
  async function* chunks(): AsyncGenerator<Uint8Array> {
    try {
      for (let next = await reader.read(); !next.done; next = await reader.read()) yield next.value;
    } finally {
      await reader.cancel().catch(() => undefined);
    }
  }
  await pipeline(Readable.from(chunks()), hashing(compressed, count => { job.downloadedBytes += count; }), createWriteStream(gz), { signal });
  if (job.downloadedBytes !== pack.size || compressed.digest("hex") !== pack.sha256) {
    throw new Error(`${pack.file} 与数据目录登记的大小和校验值不一致，未安装。请重新下载。`);
  }
  job.phase = "verifying";
  const expanded = createHash("sha256");
  let rawSize = 0;
  await pipeline(createReadStream(gz), createGunzip(), hashing(expanded, count => { rawSize += count; }), createWriteStream(raw), { signal });
  if (rawSize !== pack.rawSize || expanded.digest("hex") !== pack.rawSha256) {
    throw new Error(`${pack.file} 解压后的内容与数据目录登记的校验值不一致，未安装。请重新下载。`);
  }
  return { gz, raw };
}

/** Reference tables stay on disk as JSON files until features use them. */
async function extractReference(gz: string, destination: string, signal: AbortSignal): Promise<void> {
  await mkdir(destination, { recursive: true });
  const select = (name: string) => /^reference\/[^/]+\.json$/u.test(name) ? basename(name) : null;
  for await (const entry of tarTextFiles(gz, signal, select)) await writeFile(join(destination, entry.path), entry.text);
}

async function runInstall(config: ServerConfig, pack: LawDataPack, job: LawDataJob, signal: AbortSignal): Promise<void> {
  const root = lawDataDir(config);
  const temporary = join(root, "tmp", randomUUID());
  await mkdir(temporary, { recursive: true });
  try {
    const { gz, raw } = await download(pack, job, temporary, signal);
    job.phase = "indexing";
    const folder = pack.kind === "reference" || pack.kind === "practice";
    const file = `${pack.id}-${pack.version}-${pack.rawSha256.slice(0, 8)}${folder ? "" : ".sqlite"}`;
    if (pack.kind === "reference") await extractReference(gz, join(temporary, "reference"), signal);
    else if (pack.kind === "practice") await extractPracticePack(raw, pack.jurisdiction ?? "", join(temporary, "practice"), signal);
    else if (pack.kind === "statutes") await indexStatutePack(raw, signal);
    else await indexCasePack(raw, signal);
    await rm(join(root, file), { recursive: true, force: true });
    await rename(folder ? join(temporary, pack.kind) : raw, join(root, file));
    const installed: LawDataInstalled = {
      id: pack.id, kind: pack.kind, title: pack.title, version: pack.version, file, size: pack.size, sha256: pack.sha256,
      installedAt: new Date().toISOString(), counts: pack.counts, region: pack.region, regionCode: pack.regionCode,
      jurisdiction: pack.jurisdiction,
    };
    let previous: string | undefined;
    await updateState(config, state => {
      previous = state.installed.find(item => item.id === pack.id)?.file;
      state.installed = [...state.installed.filter(item => item.id !== pack.id), installed];
    });
    applyPracticeData(config);
    if (previous && previous !== file) await removeStale(config);
    // The result stays on the pack's row until it is installed again or removed.
    job.phase = "done";
    job.version = pack.version;
    lawDataChanged(config);
  } catch (error) {
    job.phase = signal.aborted ? "cancelled" : "error";
    job.error = signal.aborted ? null : error instanceof Error ? error.message : String(error);
  } finally {
    await rm(temporary, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** Deletes files no installed pack points at. A file still open (Windows) stays until the next attempt. */
export async function removeStale(config: Pick<ServerConfig, "configPath">): Promise<void> {
  const keep = new Set(["state.json", "catalog.json", "tmp", ...(await readState(config)).installed.map(item => item.file)]);
  const names = await readdir(lawDataDir(config)).catch(() => []);
  await Promise.all(names.filter(name => !keep.has(name)).map(name =>
    rm(join(lawDataDir(config), name), { recursive: true, force: true }).catch(() => undefined)));
}

export async function installLawDataPack(config: ServerConfig, id: string): Promise<LawDataView> {
  const running = jobs.get(id);
  if (running && activePhases.includes(running.job.phase)) return readLawData(config);
  const catalog = await refreshLawDataCatalog(config);
  const pack = [...catalog.packs, ...catalog.practice].find(item => item.id === id);
  if (!pack) throw new ApiError(404, "lexorder_law_data_pack", "The data catalog has no such package", { id });
  if (pack.kind === "practice" && (pack.schemaVersion !== practiceSchemaVersion || !pack.jurisdiction)) {
    throw new ApiError(409, "lexorder_law_data_pack_version", "这一版办案资料需要更新的律迹才能使用，请先升级律迹。", { id });
  }
  const job: LawDataJob = { phase: "downloading", downloadedBytes: 0, totalBytes: pack.size, error: null };
  const controller = new AbortController();
  jobs.set(id, { job, controller });
  void runInstall(config, pack, job, controller.signal);
  return readLawData(config);
}

export async function cancelLawDataPack(config: Config, id: string): Promise<LawDataView> {
  jobs.get(id)?.controller.abort();
  return readLawData(config);
}

export async function deleteLawDataPack(config: ServerConfig, id: string): Promise<LawDataView> {
  jobs.get(id)?.controller.abort();
  jobs.delete(id);
  let removed = false;
  await updateState(config, state => {
    removed = state.installed.some(item => item.id === id);
    state.installed = state.installed.filter(item => item.id !== id);
  });
  applyPracticeData(config);
  await removeStale(config);
  if (removed) lawDataChanged(config);
  return readLawData(config);
}

/**
 * Called with jurisdiction activation: once national statutes are installed, suggested provinces that are
 * missing install too. A failed catalog fetch leaves everything as it was.
 */
export async function alignLawDataPacks(config: ServerConfig): Promise<void> {
  if (![...jobs.values()].some(entry => activePhases.includes(entry.job.phase))) await rm(join(lawDataDir(config), "tmp"), { recursive: true, force: true });
  // A practice pack downloaded earlier goes once an updated installer brings the same or a newer version.
  await updateState(config, state => {
    state.installed = state.installed.filter(item => item.kind !== "practice" || replacesBundled(item.version, item.jurisdiction ?? ""));
  });
  await removeStale(config);
  const state = await readState(config);
  if (!state.installed.some(item => item.id === "statutes-national")) return;
  const catalog = await refreshLawDataCatalog(config).catch(() => null);
  if (!catalog) return;
  for (const id of await suggestedPacks(config, state, catalog)) {
    if (!state.installed.some(item => item.id === id) && !jobs.has(id)) await installLawDataPack(config, id);
  }
}
