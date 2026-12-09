import "./fixtures/browser-dom";
import { afterEach, expect, spyOn, test } from "bun:test";
import type { ChronologyView } from "@legalwork/types/lexorder-chronology";
import type { CiteCheckReport } from "@legalwork/types/lexorder-cite-check";
import type { EvidenceView } from "@legalwork/types/lexorder-evidence";
import type { SmsMessage } from "../src/lexorder/sms/client";
import type { CaseToolContext } from "../src/lexorder/case-tools";

// Initialize React DOM after browser globals, so native input/change events
// update real controlled drafts rather than only changing the DOM property.
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { BrowserRouter, HashRouter, MemoryRouter, useLocation } = await import("react-router-dom");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { CaseToolReturnBar, CaseToolsController } = await import("../src/lexorder/case-tools-controller");
const { CaseToolsPage } = await import("../src/lexorder/case-tools-page");
const { CaseToolCards } = await import("../src/lexorder/case-tool-cards");
const { caseToolCardsId, requestCaseTool, restoreCaseToolFocus, useCaseTools } = await import("../src/lexorder/case-tools");
const { caseToolWorkspaceFromPath, projectViewFromPath, workspaceCaseToolRoute } = await import("../src/react-app/shell/workspace-routes");
const { setLocale } = await import("../src/i18n");
const { ShellConfigProvider } = await import("../src/react-app/shell/shell-config");
const { createDefaultPlatform, PlatformProvider } = await import("../src/react-app/kernel/platform");
const { TooltipProvider } = await import("../src/components/ui/tooltip");
const { ReloadCoordinatorProvider } = await import("../src/react-app/shell/reload-coordinator");

const cleanups: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  useCaseTools.setState({ request: null, active: null, file: null, entries: [] });
});
const client = createLegalworkServerClient({ baseUrl: "https://synthetic.invalid", token: "synthetic", hostToken: "synthetic-host" });
const workspace = { id: "case-a", name: "合成案件 A", path: "/synthetic/a", preset: "starter", workspaceType: "local", displayNameResolved: "合成案件 A" } satisfies import("../src/react-app/shell/route-workspaces").RouteWorkspace;
const context: CaseToolContext = { projectId: workspace.id, workspaceId: workspace.id, serverUrl: client.baseUrl, credentialScope: client.credentialScope };
const reportId = "08f1b188-7830-4b89-bf8e-e002a9335089";
const sourcePath = "材料/合成签收单.txt";
const eventText = "2026年12月1日签收合成设备。";
function chronology(): ChronologyView {
  return { record: { version: 1, status: "draft", revision: 1, updatedAt: "2026-12-08T09:00:00Z", documents: [],
    events: [{ id: "a".repeat(64), date: { precision: "day", text: "2026年12月1日", start: "2026-12-01", end: null }, event: eventText,
      source: { path: sourcePath, sha256: "b".repeat(64), page: null, section: 1, sectionLabel: "", paragraph: 1, start: 0, end: eventText.length, quote: eventText, extraction: "native", complete: true },
      decision: "pending", note: "", extractedAt: "2026-12-08T09:00:00Z", reviewedAt: null, generatedByAi: false }] }, sources: [{ path: sourcePath, currentSha256: "b".repeat(64) }], exports: [] };
}
function report(): CiteCheckReport {
  return { id: reportId, status: "checked", checkedAt: "2026-12-08T09:00:00Z", asOf: "2026-12-08", source: "text",
    inputSnapshot: { schemaVersion: 1, workspaceId: "case-a", sessionId: "session-a", kind: "project_file", sha256: "c".repeat(64), byteLength: 30, source: { kind: "project_file", path: "文书/合成.md" } },
    rows: [{ id: "row-1", citation: { kind: "statute", raw: "《合成法》第一条", law: "合成法", article: 1, location: { paragraph: 1, start: 0, end: 9 } },
      verification: { lawStatus: "law_not_found", articleStatus: "unresolved", quote: { status: "not_quoted" }, relevance: "待律师判断", notes: [] }, misidentified: false }] };
}
function Scene() {
  const location = useLocation();
  const tool = caseToolWorkspaceFromPath(location.pathname);
  const file = useCaseTools(state => state.file);
  return <>
    <output data-route>{location.pathname + location.search}</output>
    <CaseToolsController workspaces={[workspace]} baseUrl={client.baseUrl} token="synthetic" hostToken="synthetic-host" onCreateSession={async () => { throw new Error("Must not create a replacement session"); }} onAskSmsAssistant={() => {}} />
    <CaseToolReturnBar />
    <CaseToolsPage active={Boolean(tool)} client={client} workspaceId="case-a" projectId="case-a" />
    {file && <aside aria-label="原生文件查看器接收的文件">{file.entry.path}<button onClick={() => useCaseTools.setState({ file: null })}>关闭测试文件</button></aside>}
  </>;
}
async function settle() { await new Promise(resolve => setTimeout(resolve, 25)); }
async function mount(route: string) {
  setLocale("zh");
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  cleanups.push(async () => { await act(async () => root.unmount()); cache.clear(); host.remove(); });
  await act(async () => { root.render(<MemoryRouter initialEntries={[route]}><QueryClientProvider client={cache}><Scene /></QueryClientProvider></MemoryRouter>); await settle(); });
  await act(async () => { await settle(); });
  return host;
}
function button(text: string) {
  const candidate = [...document.querySelectorAll<HTMLButtonElement>("button")].find(value => value.textContent?.trim() === text);
  if (!candidate) throw new Error("Missing button " + text);
  return candidate;
}
async function click(text: string) { await act(async () => { button(text).click(); await settle(); }); }
async function waitFor(check: () => boolean, message: string) {
  const deadline = Date.now() + 2000;
  while (!check()) {
    if (Date.now() >= deadline) throw new Error(message);
    await act(async () => { await settle(); });
  }
}

function BrowserRouteScene() {
  const location = useLocation();
  const tool = caseToolWorkspaceFromPath(location.pathname);
  const file = useCaseTools(state => state.file);
  const home = location.pathname === "/home", directory = location.pathname.endsWith("/tools");
  return <>
    <output data-route>{location.pathname + location.search}</output>
    <CaseToolsController workspaces={[workspace]} baseUrl={client.baseUrl} token="synthetic" hostToken="synthetic-host" onCreateSession={async () => { throw new Error("Must not create a replacement session"); }} onAskSmsAssistant={() => {}} />
    {(home || directory) && <CaseToolCards context={context} directory={directory} />}
    <CaseToolReturnBar />
    <CaseToolsPage active={Boolean(tool)} client={client} workspaceId="case-a" projectId="case-a" />
    {file && <aside aria-label="原生文件查看器接收的文件">{file.entry.path}<button onClick={() => {
      useCaseTools.setState({ file: null });
      if (file.focusTargetId) restoreCaseToolFocus({ href: location.pathname + location.search, triggerId: file.focusTargetId });
    }}>关闭测试文件</button></aside>}
  </>;
}
async function mountBrowserRoute(route: string, hash: boolean) {
  const original = window.location.href;
  window.history.replaceState(null, "", hash ? "/#/" + route.slice(1) : route);
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host), cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const Router = hash ? HashRouter : BrowserRouter;
  // happy-dom has no layout; make its visible buttons participate in focus restoration.
  const rectangle = host.getBoundingClientRect();
  const rectangles = Object.assign([rectangle], { item: (index: number) => index === 0 ? rectangle : null });
  const rects = spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue(rectangles);
  cleanups.push(async () => { await act(async () => root.unmount()); cache.clear(); host.remove(); rects.mockRestore(); window.history.replaceState(null, "", original); });
  await act(async () => { root.render(<Router><QueryClientProvider client={cache}><PlatformProvider value={createDefaultPlatform()}><ShellConfigProvider><TooltipProvider><ReloadCoordinatorProvider><BrowserRouteScene /></ReloadCoordinatorProvider></TooltipProvider></ShellConfigProvider></PlatformProvider></QueryClientProvider></Router>); await settle(); });
  await act(async () => { await settle(); });
  return host;
}

test("independent tool routes stay in the project tools shell and encode exact session/report/file identity", () => {
  const path = workspaceCaseToolRoute("case / A", "cite", { sessionId: "session / 1", reportId, document: { path: "文书/合成.md", expectedSha256: "c".repeat(64) } });
  const url = new URL(path, client.baseUrl);
  expect(projectViewFromPath(url.pathname)).toBe("tools");
  expect(caseToolWorkspaceFromPath(url.pathname)).toBe("cite");
  expect(url.searchParams.get("session")).toBe("session / 1");
  expect(url.searchParams.get("report")).toBe(reportId);
  expect(url.searchParams.get("file")).toBe("文书/合成.md");
  expect(caseToolWorkspaceFromPath("/workspace/case-a/tools/not-a-tool")).toBeUndefined();
});

test("the fixed evidence workspace keeps a practice output handoff open with its exact matter and origin", async () => {
  setLocale("zh");
  const item = { id: "source-a", path: sourcePath, name: "合成签收单", source: "合成材料", purpose: "核对签收日期", isOriginal: true, group: "" };
  const view: EvidenceView = {
    list: { version: 1, revision: 1, updatedAt: "2026-12-08T09:00:00Z", items: [item], pageNumberPosition: "center" },
    sources: [{ id: item.id, status: "current" }], latestBundle: {
      version: 1, exportId: reportId, listRevision: 1, createdAt: "2026-12-08T09:00:00Z", pageCount: 1, pageNumberPosition: "center",
      pdfPath: "exports/合成证据.pdf", catalogPath: "exports/合成目录.docx", mapPath: "exports/合成页码.json",
      matter: { version: 1, parties: [], caseNumber: "", court: "", cause: "", instance: "", judge: "", lawyer: "" },
      entries: [{ ...item, sha256: "b".repeat(64), byteLength: 30, pageCount: 1, startPage: 1, endPage: 1, pages: [{ sourcePage: 1, bundlePage: 1 }] }],
    },
  };
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async input => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/evidence/export")) return Response.json(null);
    if (url.pathname.endsWith("/evidence")) return Response.json(view);
    throw new Error("Unexpected request " + url.pathname);
  });
  const reopened: Event[] = [];
  const onPractice = (event: Event) => reopened.push(event);
  window.addEventListener("lexorder:open-trial-practice", onPractice);
  cleanups.push(() => { fetch.mockRestore(); window.removeEventListener("lexorder:open-trial-practice", onPractice); });
  requestCaseTool("evidence", context, { href: "/home?project=case-a", practice: true });
  const host = await mount("/home?project=case-a");
  await waitFor(() => [...document.querySelectorAll("button")].some(button => button.textContent?.trim() === "打开 Word 目录"), "The fixed evidence workspace did not finish loading");
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  const actionId = useCaseTools.getState().active?.id;
  await click("打开 Word 目录");
  expect(useCaseTools.getState().file?.entry.path).toBe("exports/合成目录.docx");
  expect(useCaseTools.getState().file?.scope).toMatchObject({ projectId: "case-a", workspaceId: "case-a", client });
  expect(useCaseTools.getState().file?.actionId).toBe(actionId);
  expect(useCaseTools.getState().file?.focusTargetId).toBe(button("打开 Word 目录").id);
  expect(useCaseTools.getState().active).toMatchObject({ id: actionId, tool: "evidence", open: true, origin: { href: "/home?project=case-a", practice: true } });
  expect(host.querySelector("[data-route]")?.textContent).toBe("/workspace/case-a/tools/evidence");
  expect(reopened).toEqual([]);
});

test("chronology opens as a real page, retains its event while showing files, and retries only a failed output link", async () => {
  let saved = chronology();
  const receipt = { id: reportId, relativePath: "exports/合成大事记.docx", sha256: "d".repeat(64), revision: 2, createdAt: "2026-12-08T09:00:00Z", eventCount: 1, selection: "included", labelStatus: "not-applicable", contentId: null, warnings: [], eventIds: ["a".repeat(64)], sources: [{ path: sourcePath, sha256: "b".repeat(64) }] };
  let exports = 0, links = 0;
  const linkBodies: unknown[] = [];
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(String(input)), method = init?.method ?? "GET";
    if (url.pathname.endsWith("/ocr/settings")) return Response.json({ engines: [] });
    if (url.pathname.endsWith("/chronology/events/" + "a".repeat(64)) && method === "PUT") {
      const body = JSON.parse(String(init?.body));
      saved = { ...saved, record: { ...saved.record, revision: 2, events: saved.record.events.map(event => ({ ...event, event: body.event, note: body.note, decision: body.decision })) } };
      return Response.json(saved);
    }
    if (url.pathname.endsWith("/chronology/export")) {
      exports++;
      return Response.json(receipt);
    }
    if (url.pathname.endsWith("/chronology/exports/" + reportId)) return Response.json(receipt);
    if (url.pathname.endsWith("/artifacts")) {
      links++; linkBodies.push(JSON.parse(String(init?.body)));
      return Response.json(links === 1 ? { error: "synthetic link interrupted" } : { run: null }, { status: links === 1 ? 503 : 200 });
    }
    if (url.pathname.endsWith("/chronology")) return Response.json(saved);
    throw new Error("Unexpected request " + url.pathname);
  });
  cleanups.push(() => fetch.mockRestore());
  requestCaseTool("chronology", { ...context, sessionId: "session-a" }, { href: "/home?project=case-a", triggerId: "home-chronology" });
  const host = await mount("/home?project=case-a");
  await act(async () => { await settle(); });
  expect(host.querySelector("[data-route]")?.textContent).toBe("/workspace/case-a/tools/chronology?session=session-a");
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  await click(eventText);
  // The transplanted Tauri event drawer is a non-modal Sheet portal. Opening a
  // source must keep that exact review draft mounted beside the file viewer.
  const editor = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="律师备注"]');
  if (!editor) throw new Error("Missing event editor");
  await click("打开原材料");
  expect(useCaseTools.getState().active?.open).toBe(true);
  expect(useCaseTools.getState().file?.entry.path).toBe(sourcePath);
  expect(host.querySelector("[data-route]")?.textContent).toContain("/tools/chronology");
  await click("关闭测试文件");
  expect(document.querySelector('textarea[aria-label="律师备注"]')).toBe(editor);
  await click("采用并保存");
  expect(saved.record.events[0].decision).toBe("included");
  await click("导出已采用 Word");
  expect(host.textContent).toContain("结果已保存，尚未关联到本次任务");
  await click("重试关联");
  expect(links).toBe(2); expect(exports).toBe(1); expect(linkBodies[0]).toEqual(linkBodies[1]);
  await click("打开大事记 Word");
  expect(useCaseTools.getState().file?.entry.path).toBe("exports/合成大事记.docx");
  await click("返回原位置");
  expect(host.querySelector("[data-route]")?.textContent).toBe("/home?project=case-a");
  expect(useCaseTools.getState().active).toBeNull();
});

test.each(["case-a", "case-b"])("SMS calendar handoff checks original matter %s and returns to the same candidate", async candidateWorkspaceId => {
  const smsId = "e".repeat(64), candidateId = "synthetic-sms-candidate", itemId = "synthetic-existing-calendar-item";
  const message: SmsMessage = {
    sms: { sourceId: smsId, rawText: "【合成法院】2026年12月20日09:30开庭。", platform: "12368", status: "draft", kind: "hearing", caseNumbers: [], documentNames: [], needsAssistant: false, basis: [], sourceLinks: [], notes: [] },
    workspaceId: "case-a", match: { kind: "matched", workspaceId: "case-a", candidates: [], notes: [] }, receivedAt: "2026-12-08T09:00:00Z", notes: [],
    candidates: [{ id: candidateId, workspaceId: candidateWorkspaceId, kind: "hearing", title: "合成开庭", date: "2026-12-20T09:30:00+08:00", sourceId: smsId, sourceIds: [smsId], dedupeKey: "synthetic-sms", status: "draft", state: "registered", calendarItemId: itemId, reviewRequired: false, reviewReason: null, basis: [], sourceLinks: [], notes: [], history: [] }],
  };
  const writes: string[] = [];
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    if (init?.method && init.method !== "GET") writes.push(url.pathname);
    if (url.pathname.endsWith("/sms/inbox")) return Response.json({ messages: [message] });
    if (url.pathname.endsWith("/deadline/candidates")) return Response.json({ candidates: [], registered: [] });
    if (url.pathname.endsWith("/service-records")) return Response.json({ records: [] });
    if (url.pathname.endsWith("/legal-context")) return Response.json({ context: { version: 1, forum: "cn-mainland", governingLaw: ["cn-mainland"], comparative: [], asOf: null, history: [] }, calculationsNeedingReview: [] });
    throw new Error("Unexpected request " + url.pathname);
  });
  cleanups.push(() => fetch.mockRestore());
  requestCaseTool("sms", context, { href: "/workspace/case-a/tools" });
  const host = await mount("/workspace/case-a/tools");
  await act(async () => { await settle(); });
  await click("打开日历项");
  if (candidateWorkspaceId !== "case-a") {
    expect(host.querySelector("[data-route]")?.textContent).toBe("/workspace/case-a/tools/sms");
    expect(useCaseTools.getState().active?.open).toBe(true);
  } else {
    expect(host.querySelector("[data-route]")?.textContent).toBe(`/workspace/case-a/calendar?item=${itemId}&day=2026-12-20`);
    expect(useCaseTools.getState().active).toMatchObject({ open: false, scope: { workspaceId: "case-a", smsId, candidateId, calendar: { itemId, day: "2026-12-20" } } });
    await click("返回整理法院短信");
    expect(host.querySelector("[data-route]")?.textContent).toBe(`/workspace/case-a/tools/sms?sms=${smsId}&candidate=${candidateId}`);
    expect(useCaseTools.getState().active?.open).toBe(true);
    await waitFor(() => document.activeElement?.getAttribute("data-sms-candidate") === candidateId, "The returned SMS workspace did not restore the original candidate focus");
    expect(document.activeElement?.getAttribute("data-sms-candidate")).toBe(candidateId);
    expect(document.querySelector('[data-sms-record="' + smsId + '"]')?.closest("details")?.open).toBe(true);
  }
  expect(writes).toEqual([]);
});

test("a direct historical citation route reopens the exact report without a nested workspace dialog or new session", async () => {
  const value = report();
  const queries: string[] = [];
  let writes = 0;
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    if (init?.method && init.method !== "GET") writes++;
    if (url.pathname === "/workspace/case-a/sessions") return Response.json({ items: [{ id: "session-a", title: "合成本案核引", location: { directory: "/synthetic/a" } }] });
    if (url.pathname.endsWith("/cite-check/workbench/history")) return Response.json({ latestReportId: null, items: [] });
    if (url.pathname.endsWith("/cite-check/history")) {
      if (value.status === "unchecked") throw new Error("Completed fixture required");
      const { rows, ...metadata } = value;
      return Response.json([{ ...metadata, rowCount: rows.length }]);
    }
    if (url.pathname.endsWith("/cite-check")) { queries.push(url.searchParams.get("reportId") ?? "latest"); return Response.json(value); }
    throw new Error("Unexpected request " + url.pathname);
  });
  cleanups.push(() => fetch.mockRestore());
  const route = workspaceCaseToolRoute("case-a", "cite", { sessionId: "session-a", reportId, document: { path: "文书/合成.md", expectedSha256: "c".repeat(64) } });
  const host = await mount(route);
  await act(async () => { await settle(); });
  expect(queries).toContain(reportId);
  expect(host.textContent).toContain(reportId);
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  await click("打开本案文书");
  expect(useCaseTools.getState().file?.entry.path).toBe("文书/合成.md");
  expect(host.querySelector("[data-route]")?.textContent).toBe(route);
  expect(writes).toBe(0);
});

test("a workbench report route is classified before the saved-draft panel loads, and switching modes uses its own report", async () => {
  const workbenchId = "a7e4c83a-d40a-49e5-84cb-41cd2c35ee55", sha = "d".repeat(64), ordinaryQueries: string[] = [];
  let resolveHistory: ((response: Response) => void) | undefined;
  const history = new Promise<Response>(resolve => { resolveHistory = resolve; });
  const material = { id: workbenchId, name: "合成留存工作台.txt", version: 1, isLatest: true, mimeType: "text/plain" };
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async input => {
    const url = new URL(String(input)), path = url.pathname;
    if (path === "/workspace/case-a/sessions") return Response.json({ items: [{ id: "session-a", title: "合成本案核引", location: { directory: "/synthetic/a" } }] });
    if (path.endsWith("/workbench/history")) return (await history).clone();
    if (path.endsWith("/tauri/history")) return Response.json({ records: [{ document: material, citations: 0, toReview: 0, decided: 0, unchecked: 0, updatedAt: null }], canWrite: false });
    if (path.endsWith("/tauri/exports")) return Response.json([]);
    if (path.endsWith("/research")) return Response.json({ documentId: sha, reportId: workbenchId, sources: [], reviews: [], revisions: [], lookups: [], entries: [] });
    if (path.endsWith("/tauri/material")) return Response.json({ material, document: { id: sha, title: material.name, kind: "text", blocks: [], notes: [] }, status: { state: "READY", label: "已读取", detail: "", generation: 1, inProgress: false, coverage: { totalUnits: 0, ready: 0, pending: [], failed: [], unsupported: [], truncated: [] } }, items: [], nextOffset: null });
    if (path.endsWith("/files/list")) return Response.json({ entries: [], path: "" });
    if (path.endsWith("/tauri")) return Response.json({ items: [], canWrite: false, canConfirm: false, truncated: false });
    if (path.endsWith("/cite-check/history")) return Response.json([]);
    if (path.endsWith("/cite-check")) { ordinaryQueries.push(url.searchParams.get("reportId") ?? "latest"); return Response.json(report()); }
    throw new Error("Unexpected request " + path);
  });
  cleanups.push(() => fetch.mockRestore());
  const host = await mount(workspaceCaseToolRoute("case-a", "cite", { sessionId: "session-a", reportId: workbenchId }));
  expect(ordinaryQueries).toEqual([]);
  await act(async () => { resolveHistory?.(Response.json({ latestReportId: workbenchId, items: [{ reportId: workbenchId, documentId: sha, title: material.name, kind: "text", checkedAt: "2026-12-09T01:00:00Z", asOf: "2026-12-09", rowCount: 0 }] })); await settle(); });
  await act(async () => { await settle(); });
  expect(host.textContent).toContain(material.name);
  expect(ordinaryQueries).toEqual([]);
  await click("保存稿与历史报告");
  expect(ordinaryQueries).toContain("latest");
  expect(ordinaryQueries).not.toContain(workbenchId);
});

test("an unbound home action can be cancelled without creating sessions or changing its original return route", async () => {
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async () => { throw new Error("An unselected action must not call a workspace"); });
  cleanups.push(() => fetch.mockRestore());
  requestCaseTool("chronology", {}, { href: "/home", triggerId: "home-chronology" });
  const host = await mount("/home");
  expect(document.body.textContent).toContain("选择办理案件");
  await click("返回");
  expect(useCaseTools.getState().request).toBeNull();
  expect(useCaseTools.getState().active).toBeNull();
  expect(host.querySelector("[data-route]")?.textContent).toBe("/home");
  expect(fetch).not.toHaveBeenCalled();
});

test("the same case retains a chronology review draft and an SMS input across actual tool cards and browser back", async () => {
  setLocale("zh");
  const saved = chronology(), writes: string[] = [];
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (resource, init) => {
    const request = new Request(resource, init), url = new URL(request.url);
    if (request.method !== "GET") { writes.push(request.method + " " + url.pathname); throw new Error("Switching tools must not save or parse a draft"); }
    if (url.pathname.endsWith("/chronology")) return Response.json(saved);
    if (url.pathname.endsWith("/ocr/settings")) return Response.json({ engines: [] });
    if (url.pathname.endsWith("/sms/inbox")) return Response.json({ messages: [] });
    if (url.pathname.endsWith("/deadline/candidates")) return Response.json({ candidates: [], registered: [] });
    if (url.pathname.endsWith("/service-records")) return Response.json({ records: [] });
    if (url.pathname.endsWith("/legal-context")) return Response.json({ context: { version: 1, forum: "cn-mainland", governingLaw: ["cn-mainland"], comparative: [], asOf: null, history: [] }, calculationsNeedingReview: [] });
    throw new Error("Unexpected request " + url.pathname);
  });
  cleanups.push(() => fetch.mockRestore());
  const host = await mountBrowserRoute("/workspace/case-a/tools", false);
  const openTool = async (tool: "chronology" | "sms") => {
    const card = document.getElementById(`${caseToolCardsId(context, true)}-${tool}`);
    if (!card) throw new Error("Missing actual directory tool card: " + tool);
    await act(async () => { card.click(); await settle(); });
    await waitFor(() => Boolean(host.querySelector(`[data-case-tool-workspace="${tool}"]`)), "Tool route did not mount: " + tool);
    await waitFor(() => tool === "sms" ? Boolean(host.querySelector('[data-case-tool-workspace="sms"] textarea'))
      : [...document.querySelectorAll("button")].some(button => button.textContent?.trim() === eventText), "Tool content did not finish loading: " + tool);
  };
  const changeText = async (target: HTMLTextAreaElement, value: string) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")?.set;
    if (!setter) throw new Error("Missing native textarea setter");
    await act(async () => {
      target.focus(); setter.call(target, value);
      target.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }));
      await settle();
    });
  };
  await openTool("chronology"); await click(eventText);
  const chronologyId = useCaseTools.getState().active?.id, note = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="律师备注"]');
  if (!note) throw new Error("Missing actual chronology note input");
  const draftNote = "合成跨工具未保存律师备注：仍需核对签收数量。";
  await changeText(note, draftNote);
  expect(note.value).toBe(draftNote);
  expect(document.body.textContent).toContain("修改尚未保存，请保存修改或选择取舍动作。");
  await click("返回原位置"); await openTool("sms");
  const smsId = useCaseTools.getState().active?.id, sms = host.querySelector<HTMLTextAreaElement>('[data-case-tool-workspace="sms"] textarea');
  if (!sms) throw new Error("Missing actual SMS text input");
  const smsDraft = "【合成法院】尚未解析的短信输入，切换工具后保留。";
  await changeText(sms, smsDraft);
  expect(button("解析短信").disabled).toBe(false);
  await click("返回原位置"); await openTool("chronology");
  await waitFor(() => Boolean(document.querySelector('textarea[aria-label="律师备注"]')), "Returning to chronology did not restore its open review drawer");
  expect(useCaseTools.getState().active?.id).toBe(chronologyId);
  expect(document.querySelector<HTMLTextAreaElement>('textarea[aria-label="律师备注"]')?.value).toBe(draftNote);
  await click("返回原位置"); await openTool("sms");
  expect(useCaseTools.getState().active?.id).toBe(smsId);
  expect(host.querySelector<HTMLTextAreaElement>('[data-case-tool-workspace="sms"] textarea')?.value).toBe(smsDraft);
  expect(button("解析短信").disabled).toBe(false);
  await act(async () => { window.history.back(); await settle(); });
  await waitFor(() => host.querySelector("[data-route]")?.textContent === "/workspace/case-a/tools", "Browser back did not restore the tool directory");
  await act(async () => { window.history.back(); await settle(); });
  await waitFor(() => Boolean(host.querySelector('[data-case-tool-workspace="chronology"]')), "Browser back did not restore the saved chronology workspace entry");
  await waitFor(() => Boolean(document.querySelector('textarea[aria-label="律师备注"]')), "Browser back did not restore the chronology review drawer");
  expect(useCaseTools.getState().active?.id).toBe(chronologyId);
  expect(document.querySelector<HTMLTextAreaElement>('textarea[aria-label="律师备注"]')?.value).toBe(draftNote);
  expect(useCaseTools.getState().entries.map(entry => entry.id).sort()).toEqual([chronologyId, smsId].sort());
  expect(writes).toEqual([]);
});

for (const hash of [false, true]) {
  const router = hash ? "HashRouter" : "BrowserRouter";
  test(`${router}: home evidence output remains beside the fixed workspace and returns to its exact source and home origin`, async () => {
    setLocale("zh");
    const item = { id: "source-a", path: sourcePath, name: "合成签收单", source: "合成材料", purpose: "核对签收日期", isOriginal: true, group: "" };
    const view: EvidenceView = {
      list: { version: 1, revision: 1, updatedAt: "2026-12-08T09:00:00Z", items: [item], pageNumberPosition: "center" },
      sources: [{ id: item.id, status: "current" }], latestBundle: {
        version: 1, exportId: reportId, listRevision: 1, createdAt: "2026-12-08T09:00:00Z", pageCount: 1, pageNumberPosition: "center",
        pdfPath: "exports/合成证据.pdf", catalogPath: "exports/合成目录.docx", mapPath: "exports/合成页码.json",
        matter: { version: 1, parties: [], caseNumber: "", court: "", cause: "", instance: "", judge: "", lawyer: "" },
        entries: [{ ...item, sha256: "b".repeat(64), byteLength: 30, pageCount: 1, startPage: 1, endPage: 1, pages: [{ sourcePage: 1, bundlePage: 1 }] }],
      },
    };
    const fetch = spyOn(globalThis, "fetch").mockImplementation(async input => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/evidence/export")) return Response.json(null);
      if (url.pathname.endsWith("/evidence")) return Response.json(view);
      throw new Error("Unexpected request " + url.pathname);
    });
    cleanups.push(() => fetch.mockRestore());
    const origin = "/home?project=case-a";
    const host = await mountBrowserRoute(origin, hash);
    await act(async () => { document.getElementById(`${caseToolCardsId(context)}-evidence`)?.click(); await settle(); });
    await act(async () => { await settle(); });
    const triggerId = useCaseTools.getState().active?.origin.triggerId;
    expect(useCaseTools.getState().active?.origin.href).toBe(origin);
    const outputButton = button("打开 Word 目录"), actionId = useCaseTools.getState().active?.id;
    await click("打开 Word 目录");
    expect(host.querySelector("[data-route]")?.textContent).toBe("/workspace/case-a/tools/evidence");
    expect(useCaseTools.getState().active?.scope.sessionId).toBeUndefined();
    expect(useCaseTools.getState().active).toMatchObject({ id: actionId, open: true });
    expect(useCaseTools.getState().file).toMatchObject({ actionId, scope: { projectId: "case-a", workspaceId: "case-a" }, entry: { path: "exports/合成目录.docx" }, focusTargetId: outputButton.id });
    await click("关闭测试文件");
    await act(async () => { await settle(); });
    expect(document.activeElement).toBe(outputButton);
    expect(button("打开 Word 目录")).toBe(outputButton);
    await click("打开 Word 目录");
    expect(useCaseTools.getState().file?.entry.path).toBe("exports/合成目录.docx");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await click("返回原位置");
    await act(async () => { await settle(); });
    expect(host.querySelector("[data-route]")?.textContent).toBe(origin);
    expect(hash ? window.location.hash : window.location.pathname + window.location.search).toBe(hash ? "#" + origin : origin);
    expect(document.activeElement?.id).toBe(triggerId);
  });

  test(`${router}: chronology returns to its directory card and each exact receipt regains focus`, async () => {
    setLocale("zh");
    const view = chronology();
    view.exports = [reportId, "24f226aa-7341-4de4-828d-475ac9bb3e8b"].map((id, index) => ({
      id, relativePath: `exports/合成大事记-${index}.docx`, sha256: String(index + 1).repeat(64), revision: index + 1,
      createdAt: `2026-12-08T09:0${index}:00Z`, eventCount: 1, selection: "included", labelStatus: "not-applicable", contentId: null,
      warnings: [], eventIds: ["a".repeat(64)], sources: [{ path: sourcePath, sha256: "b".repeat(64) }],
    }));
    const fetch = spyOn(globalThis, "fetch").mockImplementation(async input => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/ocr/settings")) return Response.json({ engines: [] });
      const receipt = view.exports.find(receipt => url.pathname.endsWith("/chronology/exports/" + receipt.id));
      if (receipt) return Response.json(receipt);
      if (url.pathname.endsWith("/chronology")) return Response.json(view);
      throw new Error("Unexpected request " + url.pathname);
    });
    cleanups.push(() => fetch.mockRestore());
    const origin = "/workspace/case-a/tools";
    const host = await mountBrowserRoute(origin, hash);
    await act(async () => { document.getElementById(`${caseToolCardsId(context, true)}-chronology`)?.click(); await settle(); });
    await act(async () => { await settle(); });
    const triggerId = useCaseTools.getState().active?.origin.triggerId;
    expect(useCaseTools.getState().active?.origin.href).toBe(origin);
    const receipts = [...host.querySelectorAll<HTMLButtonElement>('section[aria-label="大事记导出回执"] button')];
    expect(receipts).toHaveLength(2);
    for (const receipt of receipts) {
      await act(async () => { receipt.click(); await settle(); });
      expect(useCaseTools.getState().file?.focusTargetId).toBe(receipt.id);
      await click("关闭测试文件");
      await act(async () => { await settle(); });
      expect(document.activeElement).toBe(receipt);
    }
    await click("返回原位置");
    await act(async () => { await settle(); });
    expect(host.querySelector("[data-route]")?.textContent).toBe(origin);
    expect(document.activeElement?.id).toBe(triggerId);
  });
}
