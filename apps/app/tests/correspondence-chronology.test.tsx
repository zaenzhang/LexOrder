import "./fixtures/browser-dom";
import { afterEach, expect, spyOn, test } from "bun:test";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CorrespondenceImportResultSchema } from "@legalwork/types/lexorder-correspondence";
import { ChronologyViewSchema } from "@legalwork/types/lexorder-chronology";
import { createLegalworkServerClient } from "../src/app/lib/legalwork-server";
import { CorrespondenceImportResultView } from "../src/lexorder/correspondence/import-result";
import { MaterialsImportDialog } from "../src/lexorder/correspondence/materials-import-dialog";
import { correspondenceQueryKey } from "../src/lexorder/correspondence/client";
import { chronologyQueryKey } from "../src/lexorder/chronology/chronology-client";
import { WechatImportPanel } from "../src/lexorder/wechat/wechat-import-ui3b";
import { setLocale } from "../src/i18n";

const cleanups: (() => void | Promise<void>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); setLocale("en"); });
const client = createLegalworkServerClient({ baseUrl: "http://synthetic-communication.invalid", token: "synthetic", hostToken: "synthetic-host" });
const importId = "wechat-" + "a".repeat(64), folder = "微信导入/合成通信批次-20261208";
const source = { path: folder + "/原件/001-chat.json", sha256: "b".repeat(64), entryIndex: 0 };
const batch = CorrespondenceImportResultSchema.parse({ version: 1, status: "draft", kind: "wechat", importId, folder, title: "合成通信批次", createdAt: "2026-12-08T09:00:00Z", sourceHash: "a".repeat(64),
  transcriptPath: folder + "/整理稿（草稿）.md", htmlPath: folder + "/整理稿（草稿）.html", transcriptPdfPath: null, imagePdfPath: null, manifestPath: folder + "/导入记录.json",
  originals: [{ name: "chat.json", path: source.path, sha256: source.sha256, byteLength: 100, mediaType: "application/json", role: "forwarded" }], generatedFiles: [],
  records: [{ id: importId + ":message:1", speaker: "合成甲", sentAt: "2026-10-16T10:15:00+02:00", sentAtText: "2026-10-16T10:15:00+02:00", text: "已交付23台，仍须核对。", source, extraction: "structured", needsOcr: false, notes: [] },
    { id: importId + ":message:2", speaker: null, sentAt: null, sentAtText: "", text: "[原图已保留]", source: { path: folder + "/原件/002-screen.png", sha256: "c".repeat(64), page: 1, imageBundlePage: 1 }, extraction: "unread", needsOcr: true, notes: [] }],
  chronologyCandidates: [{ id: importId + ":message:1:chronology", status: "draft", title: "合成通信批次", occurredAt: "2026-10-16T10:15:00+02:00", occurredAtText: "2026-10-16T10:15:00+02:00", speaker: "合成甲", excerpt: "已交付23台，仍须核对。", source, notes: [] }],
  evidenceCandidates: [], notes: [],
});
function chronology(revision: number, status: "partial" | "unreadable" = "partial") {
  return ChronologyViewSchema.parse({ record: { version: 1, status: "draft", revision, updatedAt: "2026-12-08T09:00:00Z", events: [],
    documents: revision === 7 ? [] : [{ path: batch.transcriptPath, sha256: status === "unreadable" ? null : "d".repeat(64), extractedAt: "2026-12-08T09:00:00Z", status, eventCount: status === "unreadable" ? 0 : 1, notes: status === "unreadable" ? ["通信来源与导入时版本不符。"] : [] }] }, sources: [], exports: [] });
}
const settle = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)); }); };
async function click(label: string) {
  const button = Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find(item => item.textContent?.trim() === label);
  if (!button) throw new Error("Missing button: " + label);
  await act(async () => button.click()); await settle();
}
async function render(element: ReactNode, queries = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  setLocale("zh");
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  cleanups.push(async () => { await act(async () => root.unmount()); queries.clear(); host.remove(); });
  await act(async () => root.render(<QueryClientProvider client={queries}><MemoryRouter>{element}</MemoryRouter></QueryClientProvider>));
  await settle(); return queries;
}

test("the import receipt adds only its own transcript with the latest revision and reports preserved human decisions", async () => {
  const requests: { method: string; path: string; body: unknown }[] = [];
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(String(input)), method = init?.method ?? "GET";
    requests.push({ method, path: url.pathname, body: typeof init?.body === "string" ? JSON.parse(init.body) : null });
    if (url.pathname.endsWith("/chronology/extract")) return Response.json(chronology(8));
    if (url.pathname.endsWith("/chronology")) return Response.json(chronology(7));
    throw new Error("Unexpected request " + url);
  }); cleanups.push(() => fetch.mockRestore());
  const queries = await render(<CorrespondenceImportResultView client={client} workspaceId="synthetic-case" onOpenFile={() => undefined} result={batch} />);
  expect(document.body.textContent).toContain("消息时间仅表示发言或邮件时间");
  await click("加入时间线待核");
  expect(requests.map(item => item.method)).toEqual(["GET", "POST"]);
  expect(requests[1].body).toEqual({ revision: 7, paths: [batch.transcriptPath] });
  expect(requests.every(item => !item.path.includes("/calendar") && !item.path.includes("/evidence"))).toBe(true);
  expect(document.body.textContent).toContain("已读取 1 条通信记录");
  expect(document.body.textContent).toContain("重复记录沿用已有取舍");
  expect(queries.getQueryData(chronologyQueryKey({ client, workspaceId: "synthetic-case" }))).toEqual(chronology(8));
});

test("an edited original is displayed as an unsuccessful add instead of a success receipt", async () => {
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async input => Response.json(String(input).endsWith("/extract") ? chronology(8, "unreadable") : chronology(7)));
  cleanups.push(() => fetch.mockRestore());
  await render(<CorrespondenceImportResultView client={client} workspaceId="synthetic-case" onOpenFile={() => undefined} result={batch} />);
  await click("加入时间线待核");
  expect(document.querySelector('[role="alert"]')?.textContent).toContain("通信来源与导入时版本不符");
  expect(document.body.textContent).not.toContain("已读取 1 条通信记录");
  expect(Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find(item => item.textContent === "加入时间线待核")?.disabled).toBe(false);
});

test("opening the saved import's chronology closes the import dialog and navigates to this matter", async () => {
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async input => {
    const path = new URL(String(input)).pathname;
    if (path.endsWith("/wechat/imports")) return Response.json({ imports: [{ importId, title: batch.title, createdAt: batch.createdAt, legacy: false }], nextCursor: null });
    if (path.endsWith("/correspondence/" + importId)) return Response.json(batch);
    throw new Error("Unexpected request " + path);
  }); cleanups.push(() => fetch.mockRestore());
  function Screen() { return <><output data-location>{useLocation().pathname}</output><MaterialsImportDialog client={client} workspaceId="synthetic-case" onOpenFile={() => undefined} /></>; }
  await render(<Screen />);
  await click("导入材料"); await click("查看已有导入"); await click(batch.title + " · " + batch.createdAt);
  await click("打开事实时间线");
  expect(document.querySelector("[data-location]")?.textContent).toBe("/workspace/synthetic-case/tools/chronology");
  expect(document.querySelector('[role="dialog"]')).toBeNull();
});

test("a successful import with pending screenshots gives result and retry components distinct stable keys", async () => {
  const errors: string[] = [];
  const error = spyOn(console, "error").mockImplementation((...values: unknown[]) => { errors.push(values.map(String).join(" ")); });
  cleanups.push(() => error.mockRestore());
  const fields = { title: batch.title, text: "合成已提交文字", files: [], languages: "zh-CN" };
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queries.setQueryData(correspondenceQueryKey(client, "wechat-import-ui3b", "synthetic-case"), {
    fields, operation: null, fileError: null,
    receipt: { fingerprint: JSON.stringify([fields.title, fields.text, fields.languages, []]), submitted: fields, result: batch },
  });
  await render(<WechatImportPanel client={client} workspaceId="synthetic-case" onOpenFile={() => undefined} />, queries);
  expect(document.body.textContent).toContain("上次成功导入");
  expect(document.body.textContent).toContain("重新识别待处理原图");
  expect(errors.filter(message => /same key|unique.*key|duplicate.*key/iu.test(message))).toEqual([]);
});
