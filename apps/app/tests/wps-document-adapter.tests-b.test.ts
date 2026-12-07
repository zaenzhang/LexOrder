import { afterEach, expect, test } from "bun:test";
import type { CiteCheckLocation, CiteCheckRow } from "@legalwork/types/lexorder-cite-check";
import {
  fetchDocumentPath, getDocumentUrl, insertTextAtSelection, isSnapshotCurrent, isWpsDocumentHost,
  locateCitation, openDocument, readDocumentSnapshot, readDocumentText, readSelectionText,
  saveCurrentDocument, wpsDocumentAdapter,
} from "../src/lexorder/wps-addin/wps";

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

function installWindow(value: object) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, writable: true, value });
  cleanups.push(() => {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  });
}

function fixture(raw = "依据《合成法》第一条", bodyStart = 11) {
  const ranges: { start: number; end: number }[] = [];
  const selected: string[] = [];
  const opened: string[] = [];
  let saves = 0;
  const body = { Text: raw, Start: bodyStart, End: bodyStart + raw.length, Select() {} };
  const document = {
    Name: "synthetic.docx", FullName: "/synthetic/case-a/synthetic.docx", Path: "/synthetic/case-a",
    Content: body, Saved: true, ReadOnly: false, TrackRevisions: false,
    Save() { saves += 1; },
    Range(start: number, end: number) {
      ranges.push({ start, end });
      const text = body.Text.slice(start - body.Start, end - body.Start);
      return { Text: text, Start: start, End: end, Select() { selected.push(text); } };
    },
  };
  const selection = { Range: { Text: "合成选区", Start: bodyStart, End: bodyStart + 4, Select() {} } };
  const app = {
    ActiveDocument: document, Selection: selection,
    Documents: { Open(path: string) { opened.push(path); return document; } },
  };
  installWindow({ Application: app });
  return { app, document, body, selection, ranges, selected, opened, saves: () => saves };
}

function citation(raw: string, location: CiteCheckLocation): CiteCheckRow {
  return {
    id: "synthetic-reference", citation: { kind: "statute", raw, law: "合成法", article: 1, location },
    verification: {
      lawStatus: "found", articleStatus: "found", quote: { status: "not_quoted" },
      relevance: "待律师判断", notes: [],
    },
    misidentified: false,
  };
}

test("WPS adapter reads the active synthetic body, selection and saved document path", async () => {
  const host = fixture();
  expect(isWpsDocumentHost()).toBe(true);
  expect(await readDocumentText()).toBe("依据《合成法》第一条");
  expect(await readSelectionText()).toBe("合成选区");
  expect(getDocumentUrl()).toBe(host.document.FullName);
  expect(await fetchDocumentPath()).toBe(host.document.FullName);
  expect(wpsDocumentAdapter.readDocumentText).toBe(readDocumentText);
});

test("CRLF, empty paragraphs, table markers and vertical tabs retain native citation offsets", async () => {
  const host = fixture("前言\r\n\r\n依据\u0007《合成法》第一条\v结束");
  const snapshot = await readDocumentSnapshot();
  expect(snapshot).toEqual({
    documentKey: "file:/synthetic/case-a/synthetic.docx", documentPath: "/synthetic/case-a/synthetic.docx", bodyStart: 11,
    rawText: "前言\r\n\r\n依据\u0007《合成法》第一条\v结束", text: "前言\n\n依据\t《合成法》第一条\n结束",
  });
  await locateCitation(snapshot, citation("《合成法》第一条", { paragraph: 3, start: 3, end: 11 }));
  expect(host.ranges).toEqual([{ start: 20, end: 28 }]);
  expect(host.selected).toEqual(["《合成法》第一条"]);
});

test("page breaks contribute a paragraph boundary without changing native character positions", async () => {
  const host = fixture("说明\f《合成法》第一条\r\n落款");
  await locateCitation(await readDocumentSnapshot(), citation("《合成法》第一条", { paragraph: 2, start: 0, end: 8 }));
  expect(host.ranges).toEqual([{ start: 14, end: 22 }]);
  expect(host.selected).toEqual(["《合成法》第一条"]);
});

test("editing the document invalidates a snapshot before native selection", async () => {
  const host = fixture();
  const snapshot = await readDocumentSnapshot();
  host.body.Text = "已编辑的合成正文";
  expect(await isSnapshotCurrent(snapshot)).toBe(false);
  await expect(locateCitation(snapshot, citation("《合成法》第一条", { paragraph: 1, start: 2, end: 10 })))
    .rejects.toThrow("当前文档或正文已变化");
  expect(host.ranges).toEqual([]);
  expect(host.selected).toEqual([]);
});

test("another case with identical text cannot use the first case's snapshot", async () => {
  const host = fixture();
  const snapshot = await readDocumentSnapshot();
  host.app.ActiveDocument = { ...host.document, FullName: "/synthetic/case-b/synthetic.docx", Path: "/synthetic/case-b" };
  expect(await isSnapshotCurrent(snapshot)).toBe(false);
  await expect(locateCitation(snapshot, citation("《合成法》第一条", { paragraph: 1, start: 2, end: 10 })))
    .rejects.toThrow("当前文档或正文已变化");
  expect(host.ranges).toEqual([]);
});

test("two unsaved WPS documents with the same name and text never share a snapshot identity", async () => {
  const host = fixture();
  host.document.Path = "";
  host.document.FullName = "synthetic.docx";
  const first = await readDocumentSnapshot();
  expect(first.documentPath).toBeUndefined();
  host.app.ActiveDocument = { ...host.document };
  const second = await readDocumentSnapshot();
  expect(second.documentKey).not.toBe(first.documentKey);
  expect(await isSnapshotCurrent(first)).toBe(false);
});

test("a shifted body start invalidates native coordinates even when text is unchanged", async () => {
  const host = fixture();
  const snapshot = await readDocumentSnapshot();
  host.body.Start += 1;
  expect(await isSnapshotCurrent(snapshot)).toBe(false);
  await expect(locateCitation(snapshot, citation("《合成法》第一条", { paragraph: 1, start: 2, end: 10 })))
    .rejects.toThrow("当前文档或正文已变化");
  expect(host.selected).toEqual([]);
});

test("footnote and endnote citations are not selected in the body", async () => {
  const host = fixture();
  const snapshot = await readDocumentSnapshot();
  const locations: CiteCheckLocation[] = [
    { paragraph: 1, start: 2, end: 10, part: "footnotes" },
    { paragraph: 1, start: 2, end: 10, part: "endnotes" },
  ];
  for (const location of locations) {
    await expect(locateCitation(snapshot, citation("《合成法》第一条", location))).rejects.toThrow("不包含脚注或尾注");
  }
  expect(host.ranges).toEqual([]);
});

test("missing paragraphs, reversed or out-of-range offsets and mismatched text fail before selecting", async () => {
  const host = fixture();
  const snapshot = await readDocumentSnapshot();
  const locations: CiteCheckLocation[] = [
    { paragraph: 2, start: 0, end: 8 }, { paragraph: 1, start: -1, end: 8 },
    { paragraph: 1, start: 2, end: 11 }, { paragraph: 1, start: 8, end: 2 },
    { paragraph: 1, start: 0, end: 8 },
  ];
  for (const location of locations) {
    await expect(locateCitation(snapshot, citation("《合成法》第一条", location))).rejects.toThrow("位置与正文不一致");
  }
  expect(host.ranges).toEqual([]);
  expect(host.selected).toEqual([]);
});

test("a native range with different text never selects unrelated content", async () => {
  const host = fixture();
  host.document.Range = (start, end) => ({
    Text: "其他文字", Start: start, End: end, Select() { host.selected.push("wrong selection"); },
  });
  await expect(locateCitation(await readDocumentSnapshot(), citation("《合成法》第一条", { paragraph: 1, start: 2, end: 10 })))
    .rejects.toThrow("文字坐标与核对位置不一致");
  expect(host.selected).toEqual([]);
});

test("selection replacement enables revisions only during the write and restores the original mode", async () => {
  const host = fixture();
  const writes: { text: string; tracking: boolean }[] = [];
  Object.defineProperty(host.selection.Range, "Text", {
    configurable: true, get: () => "合成选区",
    set(text: string) { writes.push({ text, tracking: host.document.TrackRevisions }); },
  });
  await insertTextAtSelection("合成替换正文");
  expect(writes).toEqual([{ text: "合成替换正文", tracking: true }]);
  expect(host.document.TrackRevisions).toBe(false);
  expect(host.saves()).toBe(0);
});

test("a native edit error restores revision tracking and a read-only document is not edited", async () => {
  const host = fixture();
  let writes = 0;
  Object.defineProperty(host.selection.Range, "Text", {
    configurable: true, get: () => "合成选区",
    set() { writes += 1; throw new Error("Synthetic WPS edit failure"); },
  });
  await expect(insertTextAtSelection("new text")).rejects.toThrow("Synthetic WPS edit failure");
  expect(writes).toBe(1);
  expect(host.document.TrackRevisions).toBe(false);
  host.document.ReadOnly = true;
  await expect(insertTextAtSelection("new text")).rejects.toThrow("当前文档为只读");
  expect(writes).toBe(1);
});

test("saving rejects unsaved documents, another case's path and read-only documents before Save", async () => {
  const host = fixture();
  await expect(saveCurrentDocument("/synthetic/case-b/synthetic.docx")).rejects.toThrow("当前文档已切换");
  host.document.ReadOnly = true;
  await expect(saveCurrentDocument(host.document.FullName)).rejects.toThrow("当前文档为只读");
  host.document.ReadOnly = false;
  host.document.Path = "";
  expect(getDocumentUrl()).toBeNull();
  expect(await fetchDocumentPath()).toBeNull();
  await expect(saveCurrentDocument(host.document.FullName)).rejects.toThrow("当前文档已切换");
  expect(host.saves()).toBe(0);
});

test("saving checks the native saved flag and detects a document switch during Save", async () => {
  const host = fixture();
  await saveCurrentDocument(host.document.FullName);
  expect(host.saves()).toBe(1);
  host.document.Saved = false;
  await expect(saveCurrentDocument(host.document.FullName)).rejects.toThrow("WPS 尚未保存成功");
  expect(host.saves()).toBe(2);
  host.document.Saved = true;
  host.document.Save = () => {
    host.app.ActiveDocument = { ...host.document, FullName: "/synthetic/case-b/other.docx", Path: "/synthetic/case-b" };
  };
  await expect(saveCurrentDocument(host.document.FullName)).rejects.toThrow("保存过程中当前文档已切换");
});

test("legacy WpsApplication hosts work and generated documents use the native Open method", async () => {
  const host = fixture();
  installWindow({ wps: { WpsApplication: () => host.app } });
  expect(isWpsDocumentHost()).toBe(true);
  await openDocument("/synthetic/case-a/generated.docx");
  expect(host.opened).toEqual(["/synthetic/case-a/generated.docx"]);
  installWindow({ Application: { ActiveDocument: host.document } });
  await expect(readSelectionText()).rejects.toThrow("WPS 暂未提供当前选区");
  await expect(openDocument("/synthetic/case-a/generated.docx")).rejects.toThrow("此 WPS 环境无法打开文件");
});

test("missing WPS hosts return a stale snapshot and a readable error instead of touching documents", async () => {
  fixture();
  const snapshot = await readDocumentSnapshot();
  installWindow({});
  expect(isWpsDocumentHost()).toBe(false);
  expect(await isSnapshotCurrent(snapshot)).toBe(false);
  await expect(readDocumentText()).rejects.toThrow("未检测到 WPS 文字接口");
});
