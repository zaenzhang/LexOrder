import { jsonLanguage } from "@codemirror/lang-json";
import { SourceLocatorSchema, SourcePagePreviewSchema, type SourceLocator, type SourceScope } from "@legalwork/types/file-source";
import { LegalworkServerError, type LegalworkServerClient } from "@/app/lib/legalwork-server";
type SyntaxNode = ReturnType<typeof jsonLanguage.parser.parse>["topNode"];

export class SourceVersionError extends Error {
  constructor(readonly kind: "changed" | "unavailable" | "position") { super(kind); }
}
export function assertSourceScope(client: LegalworkServerClient, workspaceId: string, scope: SourceScope | undefined) {
  if (!scope || scope.workspaceId !== workspaceId || scope.serverUrl !== client.baseUrl || scope.credentialScope !== client.credentialScope) throw new SourceVersionError("unavailable");
}

export async function readPinnedSourcePage(client: LegalworkServerClient, workspaceId: string, path: string, raw: SourceLocator, page: number) {
  try {
    const locator = SourceLocatorSchema.parse(raw);
    if (locator.archive) {
      const { sessionId, reportId, sourceId } = locator.archive;
      const query = new URLSearchParams({ reportId, page: String(page) });
      if (sourceId) query.set("sourceId", sourceId);
      if (locator.quote && page === locator.page) query.set("quote", locator.quote);
      const archived = await client.lexorder<{ path: string; sha256: string; preview?: unknown }>(
        `/workspaces/${encodeURIComponent(workspaceId)}/sessions/${encodeURIComponent(sessionId)}/cite-check/workbench/archive?${query}`,
      );
      if (archived.path !== path || archived.sha256 !== locator.expectedSha256) throw new SourceVersionError("changed");
      const preview = SourcePagePreviewSchema.parse(archived.preview);
      if (preview.page !== page) throw new SourceVersionError("position");
      return preview;
    }
    const result = await client.lexorder<{ sha256: string }>(`/workspaces/${encodeURIComponent(workspaceId)}/source-page`, {
      method: "POST", body: { path, locator: { ...locator, quote: page === locator.page ? locator.quote : undefined }, page },
    });
    if (result.sha256 !== locator.expectedSha256) throw new SourceVersionError("changed");
    const { sha256: _sha256, ...preview } = result;
    const parsed = SourcePagePreviewSchema.parse(preview);
    if (parsed.page !== page) throw new SourceVersionError("position");
    return parsed;
  } catch (error) {
    if (error instanceof SourceVersionError) throw error;
    throw new SourceVersionError(error instanceof LegalworkServerError && error.code === "source_changed" ? "changed"
      : error instanceof LegalworkServerError && ["source_position", "source_locator"].includes(error.code ?? "") ? "position" : "unavailable");
  }
}
export async function sourceBytesSha256(data: ArrayBuffer) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)), value => value.toString(16).padStart(2, "0")).join("");
}
/** Use the existing authorized file reader; an archived report has its own read boundary. */
export async function readPinnedSource(client: LegalworkServerClient, workspaceId: string, path: string, raw: SourceLocator) {
  try {
    const locator = SourceLocatorSchema.parse(raw);
    let file: { data: ArrayBuffer; contentType: string | null };
    if (locator.archive) {
      const { sessionId, reportId, sourceId } = locator.archive;
      const query = new URLSearchParams({ reportId });
      if (sourceId) query.set("sourceId", sourceId);
      const archived = await client.lexorder<{ path: string; sha256: string; base64: string; mimeType: string }>(
        `/workspaces/${encodeURIComponent(workspaceId)}/sessions/${encodeURIComponent(sessionId)}/cite-check/workbench/archive?${query}`,
      );
      if (archived.path !== path || archived.sha256 !== locator.expectedSha256) throw new SourceVersionError("changed");
      file = { data: Uint8Array.from(atob(archived.base64), value => value.charCodeAt(0)).buffer, contentType: archived.mimeType };
    } else {
      if (path.replaceAll("\\", "/").split("/").includes(".legalwork")) throw new SourceVersionError("unavailable");
      file = await client.downloadWorkspaceFile(workspaceId, path);
    }
    if (await sourceBytesSha256(file.data) !== locator.expectedSha256) throw new SourceVersionError("changed");
    if (locator.transcript) {
      const transcript = await client.downloadWorkspaceFile(workspaceId, locator.transcript.path);
      if (await sourceBytesSha256(transcript.data) !== locator.transcript.sha256) throw new SourceVersionError("changed");
    }
    return file;
  } catch (error) {
    if (error instanceof SourceVersionError) throw error;
    throw new SourceVersionError("unavailable");
  }
}

export type SourceTextSelection = { from: number; to: number; kind: "quote" | "record" | "lines" };
export const sourceFileTabId = (path: string, locator: SourceLocator) => "file-source:" + JSON.stringify([path, locator]);
const normalized = (text: string) => text.replace(/\r\n?/gu, "\n");
function uniqueRange(text: string, quote: string, from = 0, to = text.length): SourceTextSelection | null {
  if (!quote) return null;
  const found = text.indexOf(quote, from);
  if (found < from || found + quote.length > to) return null;
  const next = text.indexOf(quote, found + 1);
  return next !== -1 && next < to ? null : { from: found, to: found + quote.length, kind: "quote" };
}
function messageArray(node: SyntaxNode, text: string): SyntaxNode | null {
  if (node.name === "Array") return node;
  for (let property = node.firstChild; property; property = property.nextSibling) {
    if (property.name !== "Property") continue;
    const name = property.getChild("PropertyName"), array = property.getChild("Array");
    if (name && array && ["messages", "msgList"].includes(JSON.parse(text.slice(name.from, name.to)))) return array;
  }
  return null;
}
/** Original JSON syntax positions, using the importer's parent-before-children record order. */
function jsonRecord(text: string, index: number): SourceTextSelection | null {
  const tree = jsonLanguage.parser.parse(text);
  let invalid = false; tree.iterate({ enter: node => { if (node.type.isError) invalid = true; } });
  const root = tree.topNode.firstChild;
  if (invalid || !root) return null;
  const records: SyntaxNode[] = [];
  function visit(array: SyntaxNode, depth: number) {
    if (depth > 8) return;
    for (let entry = array.firstChild; entry; entry = entry.nextSibling) {
      if (entry.name !== "Object") continue;
      records.push(entry);
      const nested = messageArray(entry, text);
      if (nested) visit(nested, depth + 1);
    }
  }
  const array = messageArray(root, text);
  if (array) visit(array, 0);
  const record = records[index];
  return record ? { from: record.from, to: record.to, kind: "record" } : null;
}
/** No nearest-match or first-occurrence fallback: stale or ambiguous coordinates stay unlocated. */
export function locateSourceText(rawText: string, locator: SourceLocator, name: string): SourceTextSelection | null {
  const text = normalized(rawText), quote = locator.quote === undefined ? undefined : normalized(locator.quote);
  if (locator.entryIndex !== undefined && /\.json$/iu.test(name)) return jsonRecord(text, locator.entryIndex);
  if (locator.section !== undefined && locator.section !== null && locator.section !== 1) return null;
  if (locator.start !== undefined && locator.end !== undefined) {
    if (locator.end > rawText.length || quote !== undefined && normalized(rawText.slice(locator.start, locator.end)) !== quote) return null;
    return { from: normalized(rawText.slice(0, locator.start)).length, to: normalized(rawText.slice(0, locator.end)).length, kind: "quote" };
  }
  if (locator.lineStart !== undefined) {
    const lines = text.split("\n"), endLine = locator.lineEnd ?? locator.lineStart;
    if (endLine > lines.length) return null;
    const from = lines.slice(0, locator.lineStart - 1).reduce((sum, line) => sum + line.length + 1, 0);
    const to = from + lines.slice(locator.lineStart - 1, endLine).join("\n").length;
    return quote ? uniqueRange(text, quote, from, to) : { from, to, kind: "lines" };
  }
  return quote ? uniqueRange(text, quote) : null;
}

export function sourcePdfUrl(url: string, locator: SourceLocator) {
  const result = new URL(url), parameters = new URLSearchParams(result.hash.slice(1));
  if (locator.page) parameters.set("page", String(locator.page));
  if (locator.quote) parameters.set("search", locator.quote);
  result.hash = parameters.toString();
  return result.toString();
}
