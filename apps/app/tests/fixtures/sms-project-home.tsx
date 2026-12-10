import assert from "node:assert/strict";
import { spyOn } from "bun:test";
import { Window } from "happy-dom";
import type { SmsMessage } from "../../src/lexorder/sms/client";

const dom = new Window({ url: "http://synthetic-project-home.invalid" });
dom.document.write("<!doctype html><html><head></head><body></body></html>");
for (const [name, value] of Object.entries({
  window: dom, document: dom.document, navigator: dom.navigator, localStorage: dom.localStorage,
  HTMLElement: dom.HTMLElement, HTMLInputElement: dom.HTMLInputElement, HTMLTextAreaElement: dom.HTMLTextAreaElement,
  HTMLButtonElement: dom.HTMLButtonElement, Node: dom.Node, Element: dom.Element, Document: dom.Document,
  DocumentFragment: dom.DocumentFragment, Text: dom.Text, SVGElement: dom.SVGElement, ShadowRoot: dom.ShadowRoot,
  Event: dom.Event, MouseEvent: dom.MouseEvent, CustomEvent: dom.CustomEvent, FocusEvent: dom.FocusEvent,
  InputEvent: dom.InputEvent, KeyboardEvent: dom.KeyboardEvent, PointerEvent: dom.PointerEvent,
  MutationObserver: dom.MutationObserver, ResizeObserver: dom.ResizeObserver,
  getComputedStyle: dom.getComputedStyle.bind(dom), requestAnimationFrame: dom.requestAnimationFrame.bind(dom),
  cancelAnimationFrame: dom.cancelAnimationFrame.bind(dom), IS_REACT_ACT_ENVIRONMENT: true,
})) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { MemoryRouter, useLocation } = await import("react-router-dom");
const { createLegalworkServerClient } = await import("../../src/app/lib/legalwork-server");
const { setLocale } = await import("../../src/i18n");
const smsApi = await import("../../src/lexorder/sms/client");
const { ProjectHome } = await import("../../src/react-app/domains/workspace/project-home");
const { ProjectPersonalisationProvider } = await import("../../src/react-app/domains/workspace/project-personalisation-modal");
const { CaseToolsController } = await import("../../src/lexorder/case-tools-controller");
const { CaseToolsPage } = await import("../../src/lexorder/case-tools-page");
const { caseToolWorkspaceFromPath } = await import("../../src/react-app/shell/workspace-routes");
const { requestCaseTool, useCaseTools } = await import("../../src/lexorder/case-tools");
const { p6Text } = await import("../../src/lexorder/p6-ui");

const pending: SmsMessage = {
  sms: { sourceId: "b".repeat(64), rawText: "（2026）合成乙民初2号，事项待助手核查。", platform: "12368", status: "draft", kind: "unknown", caseNumber: "（2026）合成乙民初2号", caseNumbers: ["（2026）合成乙民初2号"], documentNames: [], needsAssistant: true, basis: [], sourceLinks: [], notes: [] },
  match: { kind: "matched", workspaceId: "synthetic-b", candidates: [{ workspaceId: "synthetic-b", name: "虚构案件乙", caseNumber: "（2026）合成乙民初2号", court: "合成法院", exact: true }], notes: [] },
  candidates: [], receivedAt: "2026-12-07T08:00:00.000Z", notes: [],
};
const parse = spyOn(smsApi, "parseSms").mockResolvedValue({ messages: [pending] });
const assign = spyOn(smsApi, "assignSms").mockResolvedValue({ messages: [{ ...pending, workspaceId: "synthetic-b" }] });
const client = { ...createLegalworkServerClient({ baseUrl: "http://synthetic-project-home.invalid" }),
  projectFolderSources: async () => ({ sources: [] }), calendarOccurrences: async () => ({ occurrences: [] }),
};
// Keep unrelated project panels inert. The routed SMS workspace, parse,
// confirmation and callback are real components.
const cache = new QueryClient({ defaultOptions: { queries: { enabled: false, retry: false, gcTime: 0 }, mutations: { retry: false } } });
cache.setQueryData(["project", "synthetic-a"], { version: 1, revision: 0, fields: [] });
const host = document.createElement("div"); document.body.append(host);
const root = createRoot(host);
const requests: { sourceId: string; rawText: string; workspaceId?: string }[] = [];
const fetcher = spyOn(globalThis, "fetch").mockImplementation(async (resource, init) => {
  const request = new Request(resource, init), url = new URL(request.url);
  assert.equal(url.origin, client.baseUrl, "The isolated fixture must not call an external service");
  assert.equal(request.method, "GET", "Only the explicit SMS spies may write in this fixture");
  if (url.pathname === "/lexorder/workspaces/synthetic-a/sms/inbox") return Response.json({ messages: [] });
  if (url.pathname === "/lexorder/workspaces/synthetic-a/deadline/candidates") return Response.json({ candidates: [], registered: [] });
  if (url.pathname === "/lexorder/workspaces/synthetic-a/service-records") return Response.json({ records: [] });
  if (url.pathname === "/lexorder/workspaces/synthetic-a/legal-context") return Response.json({ context: { version: 1, forum: "cn-mainland", governingLaw: ["cn-mainland"], comparative: [], asOf: null, history: [] }, calculationsNeedingReview: [] });
  throw new Error("Unexpected isolated SMS route: " + url.pathname);
});
async function settle() { for (let turn = 0; turn < 12; turn++) await Promise.resolve(); await new Promise(resolve => setTimeout(resolve, 20)); }
function button(text: string, parent: ParentNode = document) {
  const found = [...parent.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent?.trim() === text);
  assert.ok(found, `Missing ${text}: ${parent.textContent}`); return found;
}
async function click(text: string, parent: ParentNode = document) { await act(async () => { button(text, parent).click(); await settle(); }); }
function Scene() {
  const location = useLocation(), tool = caseToolWorkspaceFromPath(location.pathname);
  return <ProjectPersonalisationProvider groups={[]} client={client}>
    <output data-route>{location.pathname + location.search}</output>
    <ProjectHome client={client} workspaceId="synthetic-a" projectId="synthetic-a" name="虚构案件甲" isRemoteWorkspace inWorkspace active={false} onStartRecording={() => {}} onOpenFile={() => {}} onBeforeDeleteNote={() => true} onNewSession={() => {}} tasksView={<div>合成任务</div>} />
    <CaseToolsController workspaces={[{ id: "synthetic-a", name: "虚构案件甲", path: "/synthetic/a", preset: "starter", workspaceType: "local", displayNameResolved: "虚构案件甲" }]} baseUrl={client.baseUrl} token="" onCreateSession={async () => { throw new Error("SMS must not create sessions"); }} onAskSmsAssistant={input => requests.push(input)} />
    <CaseToolsPage active={Boolean(tool)} client={client} workspaceId="synthetic-a" projectId="synthetic-a" onAskSmsAssistant={input => requests.push(input)} />
  </ProjectPersonalisationProvider>;
}
try {
  setLocale("zh");
  await act(async () => { root.render(<QueryClientProvider client={cache}><MemoryRouter initialEntries={["/workspace/synthetic-a/project"]}><Scene /></MemoryRouter></QueryClientProvider>); await settle(); });
  assert.ok(!host.textContent?.includes(p6Text("lexorder.p6.sms.title")), "ProjectHome must not mount the removed SMS/deadline panel");
  await act(async () => { requestCaseTool("sms", { projectId: "synthetic-a" }, { href: "/workspace/synthetic-a/tools" }); await settle(); });
  const deadline = Date.now() + 2000;
  while (!document.querySelector('[data-case-tool-workspace="sms"] textarea') && Date.now() < deadline) await act(async () => { await settle(); });
  const field = document.querySelector<HTMLTextAreaElement>('[data-case-tool-workspace="sms"] textarea');
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  assert.ok(field && setter);
  assert.equal(host.querySelector("[data-route]")?.textContent, "/workspace/synthetic-a/tools/sms");
  assert.equal(document.querySelector('[role="dialog"]'), null, "The routed SMS leaf must not be wrapped in a dialog");
  await act(async () => { setter.call(field, pending.sms.rawText); field.dispatchEvent(new Event("input", { bubbles: true })); await settle(); });
  await click(p6Text("lexorder.p6.sms.parse"));
  await click(p6Text("lexorder.p6.sms.open_assistant"));
  const dialog = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].at(-1); assert.ok(dialog);
  assert.ok(dialog.textContent?.includes("虚构案件乙"));
  await click("确认并打开助手", dialog);
  assert.equal(parse.mock.calls[0]?.[2], "synthetic-a");
  assert.equal(parse.mock.calls[0]?.[3], undefined, "The SMS tool matches by case number; only the matter intake files a paste in the current matter");
  assert.equal(assign.mock.calls[0]?.[2], "synthetic-b");
  assert.deepEqual(requests, [{ sourceId: pending.sms.sourceId, rawText: pending.sms.rawText, workspaceId: "synthetic-b" }], "The matter action must not overwrite the confirmed B with the displayed A");
  console.log("project-home SMS routing passed");
} finally {
  await act(async () => { root.unmount(); await settle(); }); useCaseTools.setState({ request: null, active: null, file: null, entries: [] }); cache.clear(); parse.mockRestore(); assign.mockRestore(); fetcher.mockRestore(); await dom.happyDOM.close();
}
// App-owned stores can keep timers alive; assertions and component cleanup finished above.
process.exit(0);
