import type { CiteCheckRow } from "@legalwork/types/lexorder-cite-check";
import type * as WordOffice from "@/word-addin/office";

/** Desktop WPS JS API. This is not the asynchronous WebOffice SDK. */
type WpsRange = { Text: string; Start: number; End: number; Select: () => void };
type WpsDocument = {
  Name: string;
  FullName: string;
  Path: string;
  Content: WpsRange;
  Saved: boolean;
  ReadOnly?: boolean;
  TrackRevisions?: boolean;
  Save: () => void;
  Range: (start: number, end: number) => WpsRange;
};
type WpsApplication = {
  ActiveDocument?: WpsDocument;
  Selection?: { Range: WpsRange };
  Documents?: { Open: (fileName: string) => WpsDocument };
  WpsApplication?: () => WpsApplication;
};

declare global {
  interface Window {
    Application?: WpsApplication;
    wps?: WpsApplication;
  }
}

export type WpsDocumentSnapshot = {
  documentKey: string;
  documentPath?: string;
  rawText: string;
  text: string;
  bodyStart: number;
};
const unsavedDocuments = new WeakMap<WpsDocument, string>();

function application(): WpsApplication {
  if (typeof window === "undefined") throw new Error("请在 WPS 文字的律迹侧边栏中使用此功能。");
  const root = window.Application ?? window.wps;
  if (!root) throw new Error("未检测到 WPS 文字接口，请从 WPS 的「律迹」功能区打开侧边栏。");
  // Older desktop runtimes expose the Writer application through this method.
  return typeof root.WpsApplication === "function" ? root.WpsApplication() : root;
}

function activeDocument(): WpsDocument {
  let doc: WpsDocument | undefined;
  try { doc = application().ActiveDocument; } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error("无法读取当前文档，请在 WPS 文字中打开一份文档后重试。");
  }
  if (!doc || !doc.Content || typeof doc.Content.Text !== "string") {
    throw new Error("请先在 WPS 文字中打开文档；此加载项不支持 WPS 表格或演示。");
  }
  return doc;
}

function documentKey(doc: WpsDocument): string {
  if (doc.Path && doc.FullName) return "file:" + doc.FullName;
  let key = unsavedDocuments.get(doc);
  if (!key) { key = "unsaved:" + crypto.randomUUID(); unsavedDocuments.set(doc, key); }
  return key;
}

export function isWpsDocumentHost(): boolean {
  try { activeDocument(); return true; } catch { return false; }
}

/** Same Promise<string>/Promise<void> surface as word-addin/office.ts. */
export async function readDocumentText(): Promise<string> { return activeDocument().Content.Text; }

export async function readSelectionText(): Promise<string> {
  activeDocument();
  const selection = application().Selection;
  if (!selection || typeof selection.Range?.Text !== "string") throw new Error("WPS 暂未提供当前选区。");
  return selection.Range.Text;
}

export async function insertTextAtSelection(text: string): Promise<void> {
  const doc = activeDocument();
  const selection = application().Selection;
  if (!selection) throw new Error("WPS 暂未提供当前选区。");
  if (doc.ReadOnly) throw new Error("当前文档为只读，请另存为可编辑的副本。");
  const tracking = doc.TrackRevisions;
  try {
    if (typeof tracking === "boolean") doc.TrackRevisions = true;
    selection.Range.Text = text;
  } finally {
    if (typeof tracking === "boolean") doc.TrackRevisions = tracking;
  }
}

export function getDocumentUrl(): string | null {
  const doc = activeDocument();
  return doc.Path && doc.FullName ? doc.FullName : null;
}

export async function fetchDocumentPath(): Promise<string | null> { return getDocumentUrl(); }

export const wpsDocumentAdapter = {
  readDocumentText, readSelectionText, insertTextAtSelection, getDocumentUrl, fetchDocumentPath,
} satisfies Pick<typeof WordOffice,
  "readDocumentText" | "readSelectionText" | "insertTextAtSelection" | "getDocumentUrl" | "fetchDocumentPath">;

/** Preserve a boundary map because WPS CRLF and table markers are not API offsets. */
function citationText(raw: string): { text: string; offsets: number[] } {
  const characters: string[] = [];
  const offsets = [0];
  for (let index = 0; index < raw.length; index++) {
    const character = raw[index];
    if (character === "\r") {
      if (raw[index + 1] === "\n") index++;
      characters.push("\n");
    } else {
      characters.push(character === "\u0007" ? "\t" : character === "\v" ? "\n" : character);
    }
    offsets.push(index + 1);
  }
  return { text: characters.join(""), offsets };
}

export async function readDocumentSnapshot(): Promise<WpsDocumentSnapshot> {
  const doc = activeDocument();
  const body = doc.Content;
  const rawText = body.Text;
  return { documentKey: documentKey(doc), ...(doc.Path && doc.FullName ? { documentPath: doc.FullName } : {}),
    bodyStart: body.Start, rawText, text: citationText(rawText).text };
}

export async function isSnapshotCurrent(snapshot: WpsDocumentSnapshot): Promise<boolean> {
  try {
    const doc = activeDocument();
    return documentKey(doc) === snapshot.documentKey && doc.Content.Start === snapshot.bodyStart
      && doc.Content.Text === snapshot.rawText;
  } catch { return false; }
}

export async function locateCitation(snapshot: WpsDocumentSnapshot, row: CiteCheckRow): Promise<void> {
  const doc = activeDocument();
  if (documentKey(doc) !== snapshot.documentKey || doc.Content.Start !== snapshot.bodyStart
    || doc.Content.Text !== snapshot.rawText) {
    throw new Error("当前文档或正文已变化，请重新核对后定位。");
  }
  const location = row.citation.location;
  if (location.part) throw new Error("当前正文核对不包含脚注或尾注，请在原文中查看该位置。");
  // P5C plainParagraphs counts empty paragraphs and splits at LF and page breaks.
  const paragraphs = snapshot.text.split(/[\n\f]/u);
  const paragraph = paragraphs[location.paragraph - 1];
  if (paragraph === undefined || location.start < 0 || location.end > paragraph.length
    || paragraph.slice(location.start, location.end) !== row.citation.raw) {
    throw new Error("这条引用的位置与正文不一致，请重新核对后定位。");
  }
  let start = location.start;
  for (let index = 0; index < location.paragraph - 1; index++) start += paragraphs[index].length + 1;
  const end = start + location.end - location.start;
  const { offsets } = citationText(snapshot.rawText);
  const rawStart = offsets[start];
  const rawEnd = offsets[end];
  if (rawStart === undefined || rawEnd === undefined) throw new Error("无法解析这条引用的位置，请重新核对。");
  const range = doc.Range(snapshot.bodyStart + rawStart, snapshot.bodyStart + rawEnd);
  // Native character indices can differ on some builds. Never select an unrelated range.
  if (citationText(range.Text).text !== row.citation.raw) {
    throw new Error("此 WPS 版本的文字坐标与核对位置不一致，请按引用原文在文档中查找。");
  }
  range.Select();
}

/** The user clicks “保存并套版式”; an unsaved document never opens a native Save As dialog here. */
export async function saveCurrentDocument(expectedPath: string): Promise<void> {
  const doc = activeDocument();
  if (!doc.Path || doc.FullName !== expectedPath) throw new Error("当前文档已切换，请重新选择并套版式。");
  if (doc.ReadOnly) throw new Error("当前文档为只读，请先另存为案件中的 DOCX 副本。");
  doc.Save();
  if (!doc.Saved) throw new Error("WPS 尚未保存成功，请先在 WPS 中保存文档后重试。");
  if (getDocumentUrl() !== expectedPath) throw new Error("保存过程中当前文档已切换，请重新操作。");
}

export async function openDocument(fileName: string): Promise<void> {
  const documents = application().Documents;
  if (!documents || typeof documents.Open !== "function") throw new Error("此 WPS 环境无法打开文件，请按结果中的路径手动打开。");
  documents.Open(fileName);
}
