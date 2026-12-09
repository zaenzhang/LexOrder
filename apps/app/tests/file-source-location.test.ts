import "./fixtures/browser-dom";
import { afterEach, expect, spyOn, test } from "bun:test";
import { schema } from "@eigenpal/docx-editor-core/prosemirror";
import type { SourceLocator } from "@legalwork/types/file-source";
import { createLegalworkServerClient } from "../src/app/lib/legalwork-server";
import { assertSourceScope, locateSourceText, readPinnedSource, readPinnedSourcePage, sourceBytesSha256 } from "../src/lexorder/file-source";
import { locateWordSource } from "../src/react-app/domains/session/artifacts/docx-source-location";
import { samePanelTab } from "../src/react-app/domains/session/panel/panel-tab-store";
import { openCaseTool, requestCaseTool, requestCaseToolFile, useCaseTools } from "../src/lexorder/case-tools";

const cleanups: (() => void)[] = [];
afterEach(() => { for (const cleanup of cleanups.splice(0).reverse()) cleanup(); useCaseTools.setState({ active: null, request: null, file: null, entries: [] }); });
const pin: SourceLocator = { expectedSha256: "a".repeat(64), page: null, section: 1, quote: "合成引句" };
const client = () => createLegalworkServerClient({ baseUrl: "https://synthetic.invalid", hostToken: "synthetic-source-host" });

test("text source offsets preserve UTF-16 and CRLF, and never choose the first repeated quote", () => {
  const text = "首段\r\n甲🙂合成引句\r\n乙🙂合成引句";
  const start = text.lastIndexOf("合成引句"), end = start + pin.quote!.length;
  const located = locateSourceText(text, { ...pin, start, end }, "source.txt");
  expect(located).toEqual({ from: text.slice(0, start).replaceAll("\r\n", "\n").length, to: text.slice(0, end).replaceAll("\r\n", "\n").length, kind: "quote" });
  expect(locateSourceText(text, pin, "source.txt")).toBeNull();
  expect(locateSourceText(text, { ...pin, start: 0, end: 4 }, "source.txt")).toBeNull();
  expect(locateSourceText(text, { ...pin, lineStart: 3, lineEnd: 3 }, "source.txt")?.from).toBe(located?.from);
  expect(locateSourceText(text, { ...pin, section: 2 }, "source.txt")).toBeNull();
});

test("communication JSON locates the actual nested syntax entry without invented decoded-string offsets", () => {
  const text = JSON.stringify({ messages: [{ content: "合成引句", messages: [{ content: "合成引句" }] }, { content: "尾条" }] }, null, 2);
  const selected = locateSourceText(text, { ...pin, entryIndex: 1 }, "raw.json");
  expect(selected?.kind).toBe("record");
  expect(selected && JSON.parse(text.slice(selected.from, selected.to))).toEqual({ content: "合成引句" });
  expect(locateSourceText(text, { ...pin, entryIndex: 7 }, "raw.json")).toBeNull();
  expect(locateSourceText('{"messages":[', { ...pin, entryIndex: 0 }, "raw.json")).toBeNull();
});

test("Word locations use the saved section or paragraph identity and actual native positions", () => {
  const p = (id: string, text: string) => schema.node("paragraph", { paraId: id }, schema.text(text));
  const first = "甲🙂合成引句", second = "乙🙂合成引句";
  const doc = schema.node("doc", null, [p("first", first), p("second", second)]);
  expect(locateWordSource(doc, pin)).toBeNull();
  const start = "[word/document.xml]\n".length + first.length + 2 + second.indexOf(pin.quote!);
  const located = locateWordSource(doc, { ...pin, start, end: start + pin.quote!.length });
  expect(located).not.toBeNull();
  expect(located?.from).toBeGreaterThan(first.length);
  expect(locateWordSource(doc, { ...pin, blockId: "second" })).toEqual(located);
  expect(locateWordSource(doc, { ...pin, start: 0, end: 4 })).toBeNull();
  expect(locateWordSource(doc, { ...pin, part: "footnotes" })).toBeNull();
});

test("pinned reads block changed, missing and changed-transcript sources without returning substitute bytes", async () => {
  const api = client(), bytes = new TextEncoder().encode("合成原文").buffer, sha256 = await sourceBytesSha256(bytes);
  const download = spyOn(api, "downloadWorkspaceFile").mockResolvedValue({ data: bytes, contentType: "text/plain", updatedAt: null }); cleanups.push(() => download.mockRestore());
  expect((await readPinnedSource(api, "case-a", "source.txt", { ...pin, expectedSha256: sha256 })).data).toEqual(bytes);
  await expect(readPinnedSource(api, "case-a", "source.txt", pin)).rejects.toMatchObject({ kind: "changed" });
  await expect(readPinnedSource(api, "case-a", "source.txt", { ...pin, expectedSha256: sha256, transcript: { path: "transcript.md", sha256: "b".repeat(64) } })).rejects.toMatchObject({ kind: "changed" });
  download.mockRejectedValue(new Error("Synthetic missing source"));
  await expect(readPinnedSource(api, "case-a", "source.txt", pin)).rejects.toMatchObject({ kind: "unavailable" });
});

test("archive reads use the original report boundary and require both returned identity and byte digest", async () => {
  const api = client(), bytes = new TextEncoder().encode("合成归档").buffer, sha256 = await sourceBytesSha256(bytes);
  const locator: SourceLocator = { ...pin, expectedSha256: sha256, archive: { kind: "cite-check", sessionId: "session-a", reportId: "10000000-0000-4000-8000-000000000001" } };
  const path = ".legalwork/lexorder/cite-check/inputs/synthetic/source.txt";
  const request = spyOn(api, "lexorder").mockResolvedValue({ path, sha256, base64: Buffer.from(bytes).toString("base64"), mimeType: "text/plain;charset=utf-8" }); cleanups.push(() => request.mockRestore());
  const download = spyOn(api, "downloadWorkspaceFile"); cleanups.push(() => download.mockRestore());
  await readPinnedSource(api, "case-a", path, locator);
  expect(request.mock.calls[0][0]).toContain("/sessions/session-a/cite-check/workbench/archive?reportId=");
  expect(download).not.toHaveBeenCalled();
  request.mockResolvedValue({ path: "another.txt", sha256, base64: Buffer.from(bytes).toString("base64"), mimeType: "text/plain" });
  await expect(readPinnedSource(api, "case-a", path, locator)).rejects.toMatchObject({ kind: "changed" });
  await expect(readPinnedSource(api, "case-a", path, { ...locator, archive: undefined })).rejects.toMatchObject({ kind: "unavailable" });
});

test("PDF pages keep physical page and exact quote, and reject a different returned version", async () => {
  const api = client(), preview = { page: 2, pageCount: 3, image: "data:image/png;base64,synthetic", regions: [{ x: .1, y: .2, width: .3, height: .1 }], located: true };
  const request = spyOn(api, "lexorder").mockResolvedValue({ ...preview, sha256: pin.expectedSha256 }); cleanups.push(() => request.mockRestore());
  expect(await readPinnedSourcePage(api, "case-a", "source.pdf", { ...pin, page: 2 }, 2)).toEqual(preview);
  expect(request.mock.calls[0][1]?.body).toMatchObject({ path: "source.pdf", locator: { page: 2, quote: pin.quote }, page: 2 });
  request.mockResolvedValue({ ...preview, sha256: "b".repeat(64) });
  await expect(readPinnedSourcePage(api, "case-a", "source.pdf", pin, 2)).rejects.toMatchObject({ kind: "changed" });
});

test("source tabs and queued locator snapshots stay separate from ordinary files and changed cases", () => {
  const api = client(), scope = { client: api, projectId: "case-a", workspaceId: "case-a" };
  assertSourceScope(api, "case-a", { workspaceId: "case-a", serverUrl: api.baseUrl, credentialScope: api.credentialScope });
  expect(() => assertSourceScope(api, "case-b", { workspaceId: "case-a", serverUrl: api.baseUrl, credentialScope: api.credentialScope })).toThrow();
  const tab = { id: "fixed", type: "artifact", value: "source.txt", label: "source", preview: "text", sourceLocator: { ...pin } } satisfies Parameters<typeof samePanelTab>[1];
  expect(samePanelTab("workspace:case-a", tab, { ...tab, sourceLocator: undefined })).toBe(false);
  expect(samePanelTab("workspace:case-a", tab, { ...tab, sourceLocator: { ...pin, expectedSha256: "b".repeat(64) } })).toBe(false);
  expect(samePanelTab("workspace:case-a", tab, { ...tab, id: "repeated" })).toBe(true);
  requestCaseTool("chronology", scope);
  const request = useCaseTools.getState().request; if (!request) throw new Error("Missing request"); openCaseTool(request, scope);
  const locator = { ...pin };
  expect(requestCaseToolFile(scope, { kind: "file", path: "source.txt", name: "source.txt", sourceLocator: locator }, request.id, "same-event")).toBe(true);
  locator.quote = "后续修改";
  expect(useCaseTools.getState().file?.entry.sourceLocator?.quote).toBe(pin.quote);
  expect(useCaseTools.getState().file?.focusTargetId).toBe("same-event");
  expect(requestCaseToolFile({ ...scope, workspaceId: "case-b" }, { kind: "file", path: "source.txt", name: "source.txt" }, request.id)).toBe(false);
});
