import "./fixtures/browser-dom";
import { afterEach, expect, spyOn, test } from "bun:test";
import { createHash, randomUUID } from "node:crypto";
import type { CiteCheckHostSource, CiteCheckInputSnapshot, CiteCheckReport } from "@legalwork/types/lexorder-cite-check";
import type { WpsDocumentSnapshot } from "../src/lexorder/wps-addin/wps";

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { CiteCheckPanel } = await import("../src/lexorder/cite-check/cite-check-panel");
const { CiteCheckPanel: WpsCiteCheckPanel } = await import("../src/lexorder/wps-addin/panels/cite-check-panel");
const { matchesCiteCheckHostSnapshot } = await import("../src/lexorder/cite-check/input-snapshot");
const office = await import("../src/word-addin/office");
const wordSnapshot = await import("../src/word-addin/cite-check-snapshot");
const { setLocale } = await import("../src/i18n");
setLocale("zh");
const cleanups: (() => Promise<void> | void)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
async function settle() { await new Promise(resolve => setTimeout(resolve, 15)); }
const originalBody = "《合成法》第一条";
const scope = { workspaceId: "synthetic-case", sessionId: "synthetic-session" };
const hostSource: CiteCheckHostSource = { kind: "host_body", host: "wps", documentKey: "file:/synthetic/case/a.docx", documentPath: "/synthetic/case/a.docx" };

function report(text = originalBody, source: CiteCheckInputSnapshot["source"] = hostSource): CiteCheckReport {
  return { id: randomUUID(), status: "checked", checkedAt: "2026-12-07T10:00:00Z", asOf: "2026-12-07", source: "text",
    inputSnapshot: { schemaVersion: 1, ...scope, kind: "text", sha256: createHash("sha256").update(text).digest("hex"), byteLength: Buffer.byteLength(text), source },
    rows: [{ id: "1", citation: { kind: "statute", raw: originalBody, law: "合成法", article: 1, location: { paragraph: 1, start: 0, end: originalBody.length } },
      verification: { lawStatus: "law_not_found", articleStatus: "unresolved", quote: { status: "not_quoted" }, relevance: "待律师判断", notes: [] }, misidentified: false }] };
}

async function fixture(initial: CiteCheckReport) {
  const saved = new Map<string, CiteCheckReport>();
  if (initial.status !== "unchecked") saved.set(initial.id, initial);
  let latest = initial;
  const requests: { method: string; url: URL; body: unknown }[] = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (input, options) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const method = options?.method ?? "GET";
    const body: unknown = typeof options?.body === "string" ? JSON.parse(options.body) : undefined;
    requests.push({ method, url, body });
    if (url.pathname.endsWith("/history")) return Response.json([...saved.values()].flatMap(value => {
      if (value.status === "unchecked") return [];
      const { rows, ...metadata } = value;
      return [{ ...metadata, rowCount: rows.length }];
    }));
    if (method === "POST") {
      const inputBody = Object(body);
      const kind: unknown = Reflect.get(inputBody, "kind");
      latest = kind === "project_file" ? report(originalBody, { kind: "project_file", path: "文书/合成.md" })
        : report(String(Reflect.get(inputBody, "text")), Reflect.get(inputBody, "source") ?? { kind: "submitted_text" });
      if (latest.status !== "unchecked") saved.set(latest.id, latest);
      return Response.json(latest);
    }
    if (method === "PUT") {
      const id: unknown = Reflect.get(Object(body), "reportId");
      const value = typeof id === "string" ? saved.get(id) : undefined;
      if (!value || value.status !== "checked") return Response.json({ code: "missing", message: "Synthetic missing report" }, { status: 404 });
      value.rows[0].misidentified = true;
      return Response.json(value);
    }
    // Each result row offers 「存入研究笔记」, which looks for a research notes wiki; this synthetic server has none.
    if (url.pathname.endsWith("/wikis")) return Response.json({ items: [] });
    const id = url.searchParams.get("reportId");
    return Response.json(id ? saved.get(id) : latest);
  };
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const client = createLegalworkServerClient({ baseUrl: "https://synthetic.invalid", token: "synthetic-token" });
  cleanups.push(async () => { await act(async () => { root.unmount(); await settle(); }); cache.clear(); host.remove(); globalThis.fetch = previousFetch; });
  async function render(content: React.ReactNode) {
    await act(async () => { root.render(<QueryClientProvider client={cache}>{content}</QueryClientProvider>); await settle(); });
    await act(async () => { await settle(); });
  }
  return { client, requests, render, host, get latest() { return latest; } };
}

function button(text: string): HTMLButtonElement {
  const value = [...document.querySelectorAll<HTMLButtonElement>("button")].find(candidate => candidate.textContent?.trim() === text);
  if (!value) throw new Error("Missing button " + text);
  return value;
}

test("desktop project file input passes its expected version, reports its saved ID and reopens that historical ID", async () => {
  const old = report();
  if (old.status === "unchecked") throw new Error("Fixture report required");
  const f = await fixture(old);
  const created: CiteCheckReport[] = [], opened: string[] = [];
  const initialDocument = { path: "文书/合成.md", expectedSha256: "a".repeat(64) };
  await f.render(<CiteCheckPanel client={f.client} {...scope} initialDocument={initialDocument} reportId={old.id}
    onReportCreated={value => created.push(value)} onOpenSource={path => opened.push(path)} />);
  expect(f.requests.some(call => call.url.searchParams.get("reportId") === old.id)).toBe(true);
  await act(async () => { button("打开本案文书").click(); });
  expect(opened).toEqual([initialDocument.path]);
  await act(async () => { button("开始核对").click(); await settle(); });
  await act(async () => { await settle(); });
  expect(f.requests.find(call => call.method === "POST")?.body).toEqual({ kind: "project_file", ...initialDocument });
  expect(created.length).toBe(1);
  expect(f.host.textContent).toContain("本案已保存文件");
  const current = created[0];
  if (current.status === "unchecked") throw new Error("Created report required");
  expect(f.host.textContent).toContain(current.id);
  await f.render(<CiteCheckPanel client={f.client} {...scope} reportId={old.id} />);
  expect(f.host.textContent).toContain(old.id);
  expect(f.host.textContent).not.toContain(current.id);
});

test("WPS reload binds only the matching body hash and rejects a falsely current host signal before locating", async () => {
  const saved = report();
  const f = await fixture(saved);
  let text = originalBody, documentKey = hostSource.documentKey;
  const located: string[] = [];
  let reads = 0;
  const snapshot = async (): Promise<WpsDocumentSnapshot> => { reads++; return { documentKey, documentPath: hostSource.documentPath, text, rawText: text, bodyStart: 10 }; };
  await f.render(<WpsCiteCheckPanel client={f.client} {...scope} onReadSnapshot={snapshot} onIsSnapshotCurrent={async () => true}
    onLocateCitation={async (_snapshot, row) => { located.push(row.id); }} />);
  await act(async () => { button("读取本对话上次结果").click(); await settle(); });
  expect(reads).toBeGreaterThan(0);
  expect(button("定位引文").disabled).toBe(false);
  text += "合成修改";
  await act(async () => { button("定位引文").click(); await settle(); });
  expect(located).toEqual([]);
  expect(f.host.textContent).toContain("文档已切换或正文已修改");
  text = originalBody;
  await act(async () => { button("检查文档是否已变更").click(); await settle(); });
  await act(async () => { button("定位引文").click(); await settle(); });
  expect(located).toEqual(["1"]);
  documentKey = "file:/synthetic/other-case/a.docx";
  await act(async () => { button("检查文档是否已变更").click(); await settle(); });
  expect(button("定位引文").disabled).toBe(true);
  expect(f.host.textContent).toContain("未核实保存版本");
});

test("Word live body is read only after the explicit button and editing removes its host provenance", async () => {
  const f = await fixture({ status: "unchecked", rows: [] });
  const host = spyOn(office, "isWordDocumentHost").mockReturnValue(true);
  const snapshot = spyOn(wordSnapshot, "readWordCiteCheckSnapshot").mockResolvedValue({ text: originalBody, source: { ...hostSource, host: "word" } });
  cleanups.push(() => { host.mockRestore(); snapshot.mockRestore(); });
  await f.render(<CiteCheckPanel client={f.client} {...scope} />);
  expect(snapshot).toHaveBeenCalledTimes(0);
  await act(async () => { button("读取当前 Word 正文").click(); await settle(); });
  expect(snapshot).toHaveBeenCalledTimes(1);
  expect(f.host.textContent).toContain("已读取 Word 正文快照");
  await act(async () => { button("开始核对").click(); await settle(); });
  expect(f.requests.find(call => call.method === "POST")?.body).toMatchObject({ kind: "text", text: originalBody, source: { kind: "host_body", host: "word" } });
  const input = f.host.querySelector<HTMLTextAreaElement>("textarea");
  if (!input) throw new Error("Missing text input");
  await act(async () => {
    const setValue = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")?.set;
    if (!setValue) throw new Error("Missing native textarea value setter");
    setValue.call(input, originalBody + "用户修改");
    input.dispatchEvent(new Event("input", { bubbles: true })); await settle();
  });
  await act(async () => { button("开始核对").click(); await settle(); });
  const posts = f.requests.filter(call => call.method === "POST");
  expect(posts[1]?.body).toEqual({ kind: "text", text: originalBody + "用户修改" });
});

test("a matching citation or file path does not substitute for exact host, case, session and buffer identity", async () => {
  const saved = report();
  expect(await matchesCiteCheckHostSnapshot(saved, scope, hostSource, originalBody)).toBe(true);
  expect(await matchesCiteCheckHostSnapshot(saved, { ...scope, workspaceId: "other-case" }, hostSource, originalBody)).toBe(false);
  expect(await matchesCiteCheckHostSnapshot(saved, { ...scope, sessionId: "other-session" }, hostSource, originalBody)).toBe(false);
  expect(await matchesCiteCheckHostSnapshot(saved, scope, { ...hostSource, host: "word" }, originalBody)).toBe(false);
  expect(await matchesCiteCheckHostSnapshot(saved, scope, { ...hostSource, documentKey: "different" }, originalBody)).toBe(false);
  expect(await matchesCiteCheckHostSnapshot(saved, scope, hostSource, originalBody + "变")).toBe(false);
});
