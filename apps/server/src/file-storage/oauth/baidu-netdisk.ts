import { createHash } from "node:crypto";
import { z } from "zod";
import type { StorageEntry, StorageSearch } from "@legalwork/types/file-storage";
import { ApiError } from "../../errors.js";
import { checkCondition, collectStream, receiveFile, storagePath, unsupportedSearch, type StorageAdapter, type WriteCondition } from "../common.js";
import { chunks, sourceSize } from "./http.js";
import type { AccessToken, OAuthConfig, OAuthProvider } from "./providers.js";

/**
 * Baidu Netdisk through its open platform (pan.baidu.com/union). The xpan API
 * takes the token as `access_token` in the query and reports most failures as
 * HTTP 200 with a non-zero `errno` (`error_code` on the OAuth and upload hosts).
 */
const xpan = "https://pan.baidu.com/rest/2.0/xpan/";
const superfile = "https://d.pcs.baidu.com/rest/2.0/pcs/superfile2";
/** Baidu requires this user agent for downloads and accepts it everywhere else. */
const userAgent = "pan.baidu.com";
/** Upload blocks must be exactly 4 MB (except the last) for accounts without a membership. */
const BLOCK_BYTES = 4 * 1024 * 1024;
const PAGE = 100;
const SCAN_PAGE = 1000;
/** Hosts that may receive the token with the download link, and hosts that may serve the file after a redirect. */
const LINK_HOSTS = [".baidu.com", ".baidupcs.com"];
const CDN_HOSTS = [...LINK_HOSTS, ".bcebos.com", ".bdstatic.com"];

/** File IDs can exceed 2^53, so they are read as strings before JSON parsing (see `parseIds`). */
const fileId = z.string().regex(/^\d+$/);
const item = z.object({
  fs_id: fileId, path: z.string(), server_filename: z.string(),
  isdir: z.number().default(0), size: z.number().default(0), server_mtime: z.number().optional(),
});
type BaiduItem = z.infer<typeof item>;
const listing = z.object({ list: z.array(item).default([]) });
const searchPage = z.object({ list: z.array(item).default([]), has_more: z.union([z.number(), z.boolean()]).optional() });
const metas = z.object({ list: z.array(z.object({ fs_id: fileId, dlink: z.string().optional() })).default([]) });
const precreate = z.object({ uploadid: z.string().optional(), return_type: z.number().optional(), block_list: z.array(z.number()).default([]) });
const created = z.object({ path: z.string().optional() });

const invalid = (message = "Baidu Netdisk returned an unexpected response.") => new ApiError(502, "storage_invalid_response", message);
const missing = () => new ApiError(404, "storage_not_found", "This file or folder is no longer available.");
const changed = () => new ApiError(409, "storage_conflict", "The file changed while it was being uploaded. Try again.");

function failure(code: number): ApiError {
  if ([-6, 110, 111, 112].includes(code)) return new ApiError(401, "storage_signin_required", "Sign in to Baidu Netdisk again in File storage settings.");
  if ([-9, 31066].includes(code)) return missing();
  if ([-8, 31061].includes(code))
    return new ApiError(409, "storage_conflict", "This file already exists or changed since you opened it. Reload it before saving, or upload under a different name.");
  if ([-7, 31062].includes(code)) return new ApiError(400, "invalid_storage_path", "Baidu Netdisk does not accept this file or folder name.");
  if ([6, 31064].includes(code))
    return new ApiError(403, "storage_access_denied", "Baidu Netdisk does not let this app use this path. Apps can usually write only under /apps/<app name>.");
  if (code === -10) return new ApiError(507, "storage_quota_exceeded", "Baidu Netdisk is full. Free up space and try again.");
  if (code === 2) return new ApiError(400, "invalid_storage_request", "Baidu Netdisk did not accept this request. Check the name or search text.");
  if (code === 31034) return new ApiError(429, "storage_rate_limited", "Baidu Netdisk is limiting requests. Please try again shortly.");
  return new ApiError(502, "storage_unavailable", "Baidu Netdisk could not complete this request. Please try again.");
}
function httpFailure(status: number): ApiError {
  if (status === 401) return failure(-6);
  if (status === 403) return new ApiError(403, "storage_access_denied", "Your account does not have permission for this operation.");
  if (status === 404) return missing();
  if (status === 429) return failure(31034);
  return failure(0);
}
const errnoField = z.coerce.number().int().optional().catch(undefined);
const status = z.object({ errno: errnoField, error_code: errnoField });
function errorCode(body: unknown): number {
  const parsed = status.safeParse(body);
  return parsed.success ? parsed.data.errno || parsed.data.error_code || 0 : 0;
}
/** Quote numeric `fs_id` values so JSON.parse cannot round them. */
function parseIds(text: string): unknown {
  try { return JSON.parse(text.replace(/("fs_id"\s*:\s*)(\d+)/g, '$1"$2"')); } catch { return null; }
}
async function baiduJson<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  const body = parseIds(await response.text().catch(() => ""));
  const code = errorCode(body);
  if (code) throw failure(code);
  if (!response.ok) throw httpFailure(response.status);
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw invalid();
  return parsed.data;
}
/** The token travels in the query string, so it only ever goes to Baidu over HTTPS. */
function downloadUrl(value: string, hosts: string[]) {
  let url: URL;
  try { url = new URL(value); } catch { throw invalid(); }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || url.username || url.password || !hosts.some((suffix) => host.endsWith(suffix)))
    throw invalid("Baidu Netdisk sent the download to an unexpected address.");
  return url;
}
/** Baidu rejects these characters in names; backslashes and control characters fail storagePath. */
function netdiskPath(value: string, allowRoot = true) {
  storagePath(value, allowRoot);
  if (/[?|"<>:*]/.test(value)) throw new ApiError(400, "invalid_storage_path", "Baidu Netdisk names cannot contain ? | \" < > : or *.");
  return value;
}
const join = (folder: string, name: string) => (folder ? `${folder}/${name}` : name);

export async function baiduNetdiskAdapter(config: OAuthConfig, token: AccessToken): Promise<StorageAdapter> {
  const trimmed = config.root.trim().replace(/^\/+|\/+$/g, "");
  const root = trimmed ? `/${netdiskPath(trimmed)}` : "";
  const absolute = (value: string) => root + (netdiskPath(value) ? `/${value}` : "") || "/";
  /** Netdisk path → path below the connection root; anything outside the root is dropped. */
  const relative = (full: string) => {
    if (!root) return full.length > 1 && full.startsWith("/") ? full.slice(1) : undefined;
    // Baidu Netdisk paths are compared case-insensitively, as for Dropbox.
    return full.toLowerCase().startsWith(`${root.toLowerCase()}/`) ? full.slice(root.length + 1) : undefined;
  };
  const request = async (url: URL, init: { body?: URLSearchParams | FormData; timeout?: number } = {}) => {
    url.searchParams.set("access_token", await token());
    return fetch(url, {
      method: init.body ? "POST" : "GET", body: init.body, headers: { "User-Agent": userAgent },
      redirect: "error", signal: AbortSignal.timeout(init.timeout ?? 60_000),
    });
  };
  const call = async <T>(endpoint: "file" | "multimedia", params: Record<string, string>, schema: z.ZodType<T>, form?: Record<string, string>) => {
    const url = new URL(endpoint, xpan);
    url.search = new URLSearchParams(params).toString();
    return baiduJson(await request(url, form ? { body: new URLSearchParams(form) } : {}), schema);
  };
  const toEntry = (file: BaiduItem, path: string): StorageEntry => ({
    path: storagePath(path, false), name: file.server_filename, kind: file.isdir ? "folder" : "file",
    size: file.isdir ? null : file.size, modifiedAt: file.server_mtime ? new Date(file.server_mtime * 1000).toISOString() : null,
  });
  const info = (file: BaiduItem) => ({ size: file.size, version: `${file.fs_id}:${file.server_mtime ?? 0}:${file.size}`, contentType: "application/octet-stream" });
  const listPage = (folder: string, start: number, limit: number) =>
    call("file", { method: "list", dir: absolute(folder), order: "name", start: String(start), limit: String(limit), web: "0", folder: "0" }, listing);
  /** The open platform has no lookup by path, so an entry is found in its parent's listing. */
  const find = async (value: string) => {
    netdiskPath(value, false);
    const parts = value.split("/");
    const name = parts.pop()!;
    const parent = parts.join("/");
    for (let start = 0; start < 100 * SCAN_PAGE; start += SCAN_PAGE) {
      const page = await listPage(parent, start, SCAN_PAGE);
      const found = page.list.find((file) => file.server_filename === name)
        ?? page.list.find((file) => file.server_filename.toLowerCase() === name.toLowerCase());
      if (found || page.list.length < SCAN_PAGE) return found;
    }
    throw new ApiError(413, "storage_folder_too_large", "This Baidu Netdisk folder has too many entries to look up a file.");
  };
  const findOrNull = async (value: string) => {
    try { return await find(value) ?? null; }
    catch (error) { if (error instanceof ApiError && error.status === 404) return null; throw error; }
  };
  const current = async (value: string) => {
    const file = await findOrNull(value);
    return file ? info(file) : null;
  };
  const open = async (value: string) => {
    const file = await find(value);
    if (!file) throw missing();
    if (file.isdir) throw new ApiError(400, "invalid_storage_path", "Choose a file, not a folder.");
    const result = await call("multimedia", { method: "filemetas", fsids: `[${file.fs_id}]`, dlink: "1" }, metas);
    const link = result.list.find((meta) => meta.fs_id === file.fs_id)?.dlink;
    if (!link) throw invalid();
    let url = downloadUrl(link, LINK_HOSTS);
    url.searchParams.set("access_token", await token());
    // The link answers with a redirect to a CDN host; the token is never sent past the first hop.
    for (let hop = 0; hop < 5; hop += 1) {
      const response = await fetch(url, { headers: { "User-Agent": userAgent }, redirect: "manual", signal: AbortSignal.timeout(30 * 60_000) });
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        await response.body?.cancel();
        if (!location) throw invalid();
        url = downloadUrl(new URL(location, url).href, CDN_HOSTS);
        continue;
      }
      if (!response.ok) { await response.body?.cancel(); throw httpFailure(response.status); }
      if (!response.body) throw invalid("The download was empty.");
      return { response, file };
    }
    throw invalid("Baidu Netdisk redirected the download too many times.");
  };
  const part = async (target: string, uploadid: string, index: number, bytes: Buffer) => {
    const url = new URL(superfile);
    url.search = new URLSearchParams({ method: "upload", type: "tmpfile", path: target, uploadid, partseq: String(index) }).toString();
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(bytes)]), "part");
    await baiduJson(await request(url, { body: form, timeout: 120_000 }), z.object({ md5: z.string() }));
  };
  /**
   * The official three-step upload: precreate with each 4 MB block's MD5, send the
   * blocks Baidu asks for, then create. Baidu has no conditional write, so the
   * version is checked just before; a write in between is not detected.
   */
  const upload = async (value: string, source: Buffer | string, condition: WriteCondition) => {
    netdiskPath(value, false);
    const target = absolute(value);
    checkCondition(await current(value), condition);
    const size = await sourceSize(source);
    if (!size) throw new ApiError(400, "storage_empty_file", "Baidu Netdisk does not accept empty files.");
    const blocks: string[] = [];
    for await (const bytes of chunks(source, BLOCK_BYTES)) blocks.push(createHash("md5").update(bytes).digest("hex"));
    const blockList = JSON.stringify(blocks);
    const rtype = condition.createOnly ? "0" : "3";
    const fields = { path: target, size: String(size), isdir: "0", block_list: blockList, rtype };
    const prepared = await call("file", { method: "precreate" }, precreate, { ...fields, autoinit: "1" });
    if (!prepared.uploadid) {
      if (prepared.return_type === 2) return; // Baidu already holds this exact content at this path.
      throw invalid();
    }
    // An empty list from precreate still means every block has to be sent.
    const needed = new Set(prepared.block_list.length ? prepared.block_list : blocks.keys());
    let index = 0;
    let total = 0;
    for await (const bytes of chunks(source, BLOCK_BYTES)) {
      const md5 = createHash("md5").update(bytes).digest("hex");
      if (md5 !== blocks[index]) throw changed();
      if (needed.has(index)) await part(target, prepared.uploadid, index, bytes);
      total += bytes.length;
      index += 1;
    }
    if (total !== size) throw changed();
    // Recheck just before committing, so an edit made during a long upload is not overwritten.
    if (condition.version) checkCondition(await current(value), condition);
    const result = await call("file", { method: "create" }, created, { ...fields, uploadid: prepared.uploadid });
    if (result.path && result.path.toLowerCase() !== target.toLowerCase())
      throw new ApiError(409, "storage_conflict", "Baidu Netdisk saved the file under a different name because one already existed.");
  };
  const search = async (input: StorageSearch) => {
    if (input.mode !== "name") unsupportedSearch();
    const page = input.cursor ? Number(input.cursor) : 1;
    if (!Number.isSafeInteger(page) || page < 1) throw new ApiError(400, "invalid_storage_cursor", "Invalid search page.");
    const result = await call("file", { method: "search", key: input.query, dir: absolute(input.path), recursion: "1", page: String(page), num: String(PAGE), web: "0" }, searchPage);
    const entries = result.list.flatMap((file) => {
      const path = relative(file.path);
      return path && (!input.path || path.startsWith(`${input.path}/`)) ? [toEntry(file, path)] : [];
    });
    return { entries, ...(result.has_more ? { nextCursor: String(page + 1) } : {}), scope: "subtree" as const, path: input.path };
  };
  return {
    async list(value, cursor) {
      const start = cursor ? Number(cursor) : 0;
      if (!Number.isSafeInteger(start) || start < 0) throw new ApiError(400, "invalid_storage_cursor", "Invalid folder page.");
      const page = await listPage(value, start, PAGE);
      return { entries: page.list.map((file) => toEntry(file, join(value, file.server_filename))), ...(page.list.length === PAGE ? { nextCursor: String(start + PAGE) } : {}) };
    },
    async findEntry(value, kind) {
      const file = await findOrNull(value);
      const found = file ? toEntry(file, value) : null;
      return found && (!kind || found.kind === kind) ? found : null;
    },
    searchCapabilities: async () => ({ modes: ["name"], pagination: true, scope: "subtree" }), search,
    stat: current,
    async read(value) {
      const { response, file } = await open(value);
      return { ...info(file), data: await collectStream(response.body!) };
    },
    async download(value, destination) {
      const { response, file } = await open(value);
      return { ...info(file), ...await receiveFile(response.body!, destination) };
    },
    write: (value, source, _type, condition) => upload(value, source, condition),
    upload: (value, source, _type, condition) => upload(value, source, condition),
    async mkdir(value) {
      netdiskPath(value, false);
      await call("file", { method: "create" }, z.object({}).passthrough(), { path: absolute(value), isdir: "1", rtype: "0" });
    },
  };
}

// Register an app at pan.baidu.com/union and set these in Settings → Environment variables
// (or the system environment); the server reads them when it starts.
const appKey = process.env.LEXORDER_BAIDU_PAN_APP_KEY?.trim() ?? "";
const secretKey = process.env.LEXORDER_BAIDU_PAN_SECRET_KEY?.trim() ?? "";
const appId = process.env.LEXORDER_BAIDU_PAN_APP_ID?.trim() ?? "";
export const baiduNetdiskProvider: OAuthProvider = {
  id: "baidu-netdisk", name: "百度网盘", rootHint: "文件夹路径，例如 /apps/LexOrder；留空表示整个百度网盘。",
  // Without both keys the provider stays hidden (routes list only providers with a client ID).
  clientId: appKey && secretKey ? appKey : "", clientSecret: secretKey || undefined, callbackPool: "baiduNetdiskSignIn",
  authorizeUrl: "https://openapi.baidu.com/oauth/2.0/authorize", tokenUrl: "https://openapi.baidu.com/oauth/2.0/token",
  // qrcode=1 offers sign-in by scanning with the Baidu Netdisk app; the netdisk docs pass the AppID as device_id.
  authorizeParams: { qrcode: "1", ...appId ? { device_id: appId } : {} },
  // Baidu has no read-only scope; read-only connections are enforced by LexOrder before the adapter.
  scopes: () => ["basic,netdisk"],
  adapter: baiduNetdiskAdapter,
};
