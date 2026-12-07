import { afterEach, expect, test } from "bun:test";
import { readWordCiteCheckSnapshot } from "../src/word-addin/cite-check-snapshot";
import type { WordRunContext } from "../src/word-addin/office";

const cleanups: (() => void)[] = [];
afterEach(() => { for (const cleanup of cleanups.splice(0).reverse()) cleanup(); });
function fixture(path: string | null) {
  const document = { url: path, getFilePropertiesAsync(callback: (result: { value: { url: string | null } }) => void) { callback({ value: { url: document.url } }); } };
  let text = "尚未保存的合成正文";
  let changeDocument = false;
  let reads = 0;
  const context: WordRunContext = {
    document: { changeTrackingMode: "Off", load() {}, getSelection(): never { throw new Error("Cite-check must not read the selection"); },
      body: { get text() { return text; }, load() { reads++; }, insertText(): never { throw new Error("No document write"); },
        insertOoxml(): never { throw new Error("No document write"); }, search(): never { throw new Error("No document search"); } } },
    sync: async () => { if (changeDocument) document.url = "/synthetic/other-case.docx"; },
  };
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: {
    Office: { context: { document } }, Word: { run: async <T>(batch: (value: WordRunContext) => Promise<T>) => batch(context) }, setTimeout, clearTimeout,
  } });
  cleanups.push(() => { if (previous) Object.defineProperty(globalThis, "window", previous); else Reflect.deleteProperty(globalThis, "window"); });
  return { document, get reads() { return reads; }, edit(value: string) { text = value; }, switchDuringRead() { changeDocument = true; } };
}

test("Word's native body read is explicitly a host buffer even when a saved document path is present", async () => {
  const host = fixture("/synthetic/case/brief.docx");
  expect(host.reads).toBe(0);
  const first = await readWordCiteCheckSnapshot();
  expect(host.reads).toBe(1);
  expect(first).toEqual({ text: "尚未保存的合成正文", source: { kind: "host_body", host: "word",
    documentKey: "file:/synthetic/case/brief.docx", documentPath: "/synthetic/case/brief.docx" } });
  host.edit("合成正文新版本");
  const second = await readWordCiteCheckSnapshot();
  expect(second.source).toEqual(first.source);
  expect(second.text).not.toBe(first.text);
});

test("an unsaved Word document has no saved-file identity and a document switch aborts the read", async () => {
  const host = fixture(null);
  const first = await readWordCiteCheckSnapshot();
  const second = await readWordCiteCheckSnapshot();
  expect(first.source).not.toHaveProperty("documentPath");
  expect(second.source.documentKey).not.toBe(first.source.documentKey);
  host.switchDuringRead();
  await expect(readWordCiteCheckSnapshot()).rejects.toThrow("文档已切换");
});
