import "./fixtures/browser-dom";
import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import type { CaseTool, CaseToolContext } from "../src/lexorder/case-tools";
import type { RouteWorkspace } from "../src/react-app/shell/route-workspaces";

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { MemoryRouter, useLocation, useNavigate } = await import("react-router-dom");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const dialog = await import("../src/components/ui/dialog");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { CaseToolsController, CaseToolReturnBar } = await import("../src/lexorder/case-tools-controller");
const { caseToolRoute, openCaseTool, requestCaseTool, useCaseTools } = await import("../src/lexorder/case-tools");

const cleanups: (() => void | Promise<void>)[] = [];
const token = "preparation-test", hostToken = "preparation-host";
const client = createLegalworkServerClient({ baseUrl: "https://synthetic.invalid", token, hostToken });
const workspace = { id: "case-a", name: "合成案件 A", path: "/synthetic/a", preset: "starter", workspaceType: "local", displayNameResolved: "合成案件 A" } satisfies RouteWorkspace;
const context: CaseToolContext = { projectId: workspace.id, workspaceId: workspace.id, serverUrl: client.baseUrl, credentialScope: client.credentialScope };
const origin = { href: "/workspace/case-a/tools", triggerId: "preparation-origin" };
const settle = () => new Promise(resolve => setTimeout(resolve, 25));
const noCreateSession = async () => { throw new Error("Preparation must not create a replacement session"); };

beforeEach(() => useCaseTools.setState({ request: null, active: null, file: null, entries: [] }));
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  useCaseTools.setState({ request: null, active: null, file: null, entries: [] });
});

function deferred<T>() {
  let complete: ((value: T) => void) | undefined;
  const promise = new Promise<T>(resolve => { complete = resolve; });
  return { promise, resolve(value: T) { if (!complete) throw new Error("Missing deferred response"); complete(value); } };
}
function ObserveRoute() {
  const location = useLocation();
  return <output data-route>{location.pathname + location.search}</output>;
}
function TransitionProbe() {
  const navigate = useNavigate(), active = useCaseTools(state => state.active);
  return <><div data-return-bar><CaseToolReturnBar /></div>
    <button id="commit-tool-route" onClick={() => { if (active) navigate(caseToolRoute(active.tool, active.scope)); }}>Commit tool route</button>
    <button id="leave-tool-route" onClick={() => navigate("/workspace/case-a/calendar")}>Another project view</button>
  </>;
}
async function mount(transition = false) {
  const calls = spyOn(dialog, "Dialog"); cleanups.push(() => calls.mockRestore());
  const trigger = document.createElement("button"); trigger.id = origin.triggerId; trigger.textContent = "原工具入口";
  const host = document.createElement("div"); document.body.append(trigger, host); trigger.focus();
  const root = createRoot(host), cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  cleanups.push(async () => { await act(async () => { root.unmount(); await settle(); }); cache.clear(); trigger.remove(); host.remove(); });
  await act(async () => {
    root.render(<MemoryRouter initialEntries={[origin.href]}><QueryClientProvider client={cache}>
      <ObserveRoute />{transition && <TransitionProbe />}<CaseToolsController workspaces={[workspace]} baseUrl={client.baseUrl} token={token} hostToken={hostToken}
        onCreateSession={noCreateSession} onAskSmsAssistant={() => {}} />
    </QueryClientProvider></MemoryRouter>);
    await settle();
  });
  await act(async () => { await settle(); });
  return { calls, trigger, host };
}
function mockFetch(handler: (url: URL) => Promise<Response>) {
  const requests: string[] = [];
  const fetch = spyOn(globalThis, "fetch").mockImplementation(input => {
    const url = new URL(String(input)); requests.push(url.pathname + url.search); return handler(url);
  });
  cleanups.push(() => fetch.mockRestore());
  return requests;
}
const sessionList = (id = "session-a") => Response.json({ items: [{ id, title: "合成本案核引", projectID: "native-project", location: { directory: "/synthetic/a" }, time: { created: 1, updated: 2 } }] });
function continueButton() {
  const next = [...document.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent === "继续");
  if (!next) throw new Error("Missing real preparation Continue button");
  return next;
}

const automaticTools: CaseTool[] = ["evidence", "chronology", "redaction", "draft", "sms", "review"];

test.each<CaseTool>([...automaticTools, "cite"])("%s keeps the directory layout until navigation commits and preserves the later return bar", async tool => {
  const requested = { ...context, ...(tool === "cite" ? { sessionId: "session-a" } : {}) };
  requestCaseTool(tool, requested, origin);
  const request = useCaseTools.getState().request;
  if (!request) throw new Error("Missing transition request");
  expect(openCaseTool(request, { ...requested, client, projectId: workspace.id, workspaceId: workspace.id })).toBe(true);
  const scene = await mount(true), bar = scene.host.querySelector("[data-return-bar]");
  expect(scene.host.querySelector("[data-route]")?.textContent).toBe(origin.href);
  expect(bar?.textContent).toBe("");
  await act(async () => { document.getElementById("commit-tool-route")?.click(); await settle(); });
  expect(useCaseTools.getState().active?.entered).toBe(true);
  expect(bar?.textContent?.includes("返回原位置")).toBe(tool === "review");
  await act(async () => { document.getElementById("leave-tool-route")?.click(); await settle(); });
  expect(bar?.textContent).toContain("返回原位置");
  const original = useCaseTools.getState().active;
  if (!original) throw new Error("Missing entered tool");
  // A reused card publishes a fresh handoff although its workspace has already been visited.
  await act(async () => {
    requestCaseTool(tool, requested, origin);
    const again = useCaseTools.getState().request;
    if (!again) throw new Error("Missing repeated handoff");
    openCaseTool(again, original.scope); await settle();
  });
  expect(useCaseTools.getState().active?.entered).toBeUndefined();
  expect(bar?.textContent).toBe("");
  await act(async () => {
    useCaseTools.setState({ active: { ...original, entered: false, blocked: true } });
    await settle();
  });
  expect(bar?.textContent).toContain("原案件或连接已变化");
  expect(bar?.textContent).toContain("返回原位置");
});

test.each(automaticTools)("a bound %s opens its existing route without constructing a modal or moving focus", async tool => {
  const requests = mockFetch(async () => { throw new Error("A non-citation handoff must not fetch"); });
  requestCaseTool(tool, context, origin);
  const scene = await mount(), active = useCaseTools.getState().active;
  expect(scene.calls).not.toHaveBeenCalled();
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(document.activeElement === scene.trigger).toBe(true);
  expect(active?.tool).toBe(tool);
  if (!active) throw new Error("Missing automatic tool handoff");
  expect(scene.host.querySelector("[data-route]")?.textContent).toBe(caseToolRoute(tool, active.scope));
  expect(requests).toEqual([]);
});

test("a generic cached citation still verifies its owning session before resuming the same target without a modal", async () => {
  const saved = { ...context, sessionId: "session-a", reportId: "saved-report" };
  requestCaseTool("cite", saved, origin);
  const first = useCaseTools.getState().request;
  if (!first) throw new Error("Missing saved citation fixture");
  expect(openCaseTool(first, { ...saved, client, projectId: workspace.id, workspaceId: workspace.id })).toBe(true);
  const savedId = useCaseTools.getState().active?.id;
  useCaseTools.setState({ active: null });
  const pending = deferred<Response>();
  cleanups.push(async () => { await act(async () => { pending.resolve(sessionList()); await settle(); }); });
  const requests = mockFetch(async url => {
    if (url.pathname !== "/workspace/case-a/sessions") throw new Error("Only the owning session list may be read");
    return pending.promise;
  });
  requestCaseTool("cite", saved, origin);
  const scene = await mount();
  expect(requests).toEqual(["/workspace/case-a/sessions?roots=true"]);
  expect(useCaseTools.getState().active).toBeNull();
  expect(scene.calls).not.toHaveBeenCalled();
  expect(document.activeElement === scene.trigger).toBe(true);
  await act(async () => { pending.resolve(sessionList()); await settle(); });
  const resumed = useCaseTools.getState().active;
  expect(resumed?.id).toBe(savedId); expect(resumed?.scope.sessionId).toBe("session-a");
  expect(resumed?.scope.reportId).toBe("saved-report"); expect(useCaseTools.getState().entries).toHaveLength(1);
  expect(scene.calls).not.toHaveBeenCalled(); expect(requests).toHaveLength(1);
});

test("automatic citation waits for the saved file hash, and a superseding request rejects the late result", async () => {
  const pending = deferred<Response>(), path = "文书/合成.md";
  cleanups.push(async () => { await act(async () => { pending.resolve(new Response("合成保存稿")); await settle(); }); });
  const requests = mockFetch(async url => {
    if (url.pathname === "/workspace/case-a/sessions") return sessionList();
    if (url.pathname === "/workspace/case-a/files/raw" && url.searchParams.get("path") === path) return pending.promise;
    throw new Error("Unexpected automatic citation request");
  });
  requestCaseTool("cite", { ...context, sessionId: "session-a", document: { path } }, origin);
  const scene = await mount();
  expect(useCaseTools.getState().active).toBeNull(); expect(requests).toHaveLength(2);
  expect(scene.calls).not.toHaveBeenCalled(); expect(document.activeElement === scene.trigger).toBe(true);
  await act(async () => { requestCaseTool("sms", { ...context, smsText: "新的合成事项" }, origin); await settle(); });
  const replacement = useCaseTools.getState().active;
  expect(replacement?.tool).toBe("sms");
  await act(async () => { pending.resolve(new Response("合成保存稿")); await settle(); });
  expect(useCaseTools.getState().active?.id).toBe(replacement?.id);
  expect(useCaseTools.getState().entries.map(entry => entry.tool)).toEqual(["sms"]);
  expect(useCaseTools.getState().file).toBeNull(); expect(scene.calls).not.toHaveBeenCalled();
});

test("automatic saved-file handoff pins the actual bytes and preserves its file-opening ownership gate", async () => {
  const path = "文书/合成.md", sha256 = "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824";
  const requests = mockFetch(async url => {
    if (url.pathname === "/workspace/case-a/sessions") return sessionList();
    if (url.pathname === "/workspace/case-a/files/raw" && url.searchParams.get("path") === path) return new Response("hello");
    throw new Error("Unexpected saved-file handoff request");
  });
  requestCaseTool("cite", { ...context, sessionId: "session-a", document: { path }, openDocument: true }, origin);
  const scene = await mount(), active = useCaseTools.getState().active, file = useCaseTools.getState().file;
  expect(scene.calls).not.toHaveBeenCalled(); expect(requests).toHaveLength(2);
  expect(active?.scope.document).toEqual({ path, expectedSha256: sha256 });
  expect(file?.entry.path).toBe(path); expect(file?.scope.document).toEqual(active?.scope.document);
  expect(file?.actionId).toBe(active?.id); expect(file?.scope.credentialScope).toBe(client.credentialScope);
});

test("an automatic file-read error exposes the real picker and does not open a partially prepared citation", async () => {
  mockFetch(async url => url.pathname.endsWith("/sessions") ? sessionList()
    : Response.json({ code: "file_unreadable", message: "合成保存稿不可读" }, { status: 403 }));
  requestCaseTool("cite", { ...context, sessionId: "session-a", document: { path: "文书/拒绝.md" } }, origin);
  const scene = await mount();
  expect(scene.calls).toHaveBeenCalled();
  expect(document.body.textContent).toContain("合成保存稿不可读");
  expect(document.getElementById("case-tool-session")).not.toBeNull();
  expect(useCaseTools.getState().active).toBeNull(); expect(useCaseTools.getState().entries).toHaveLength(0);
});

test("missing matter or citation session keeps the existing selection dialog", async () => {
  const requests = mockFetch(async () => sessionList());
  requestCaseTool("evidence", {}, origin);
  const scene = await mount();
  expect(scene.calls).toHaveBeenCalled(); expect(document.getElementById("case-tool-project")).not.toBeNull();
  expect(continueButton().disabled).toBe(true); expect(useCaseTools.getState().active).toBeNull(); expect(requests).toEqual([]);
  await act(async () => { requestCaseTool("cite", { ...context, reportId: "saved-report" }, origin); await settle(); });
  expect(document.getElementById("case-tool-session")).not.toBeNull(); expect(continueButton().disabled).toBe(true);
  expect(useCaseTools.getState().active).toBeNull(); expect(requests).toEqual(["/workspace/case-a/sessions?roots=true"]);
});

test("an absent owning report session never auto-opens or substitutes another session", async () => {
  const requests = mockFetch(async () => sessionList("another-session"));
  requestCaseTool("cite", { ...context, sessionId: "session-missing", reportId: "saved-report" }, origin);
  const scene = await mount();
  expect(scene.calls).toHaveBeenCalled(); expect(document.body.textContent).toContain("原报告所属会话当前不可用");
  expect(continueButton().disabled).toBe(true); expect(useCaseTools.getState().active).toBeNull(); expect(requests).toHaveLength(1);
});

test("a failed session query exposes retry and never bypasses the owning-session check", async () => {
  const requests = mockFetch(async () => Response.json({ code: "sessions_unavailable", message: "合成会话暂不可用" }, { status: 503 }));
  requestCaseTool("cite", { ...context, sessionId: "session-a", reportId: "saved-report" }, origin);
  const scene = await mount();
  expect(scene.calls).toHaveBeenCalled(); expect(document.body.textContent).toContain("无法读取本案会话");
  expect(continueButton().disabled).toBe(true); expect(useCaseTools.getState().active).toBeNull(); expect(requests).toHaveLength(1);
});

test("a changed credential scope preserves the mismatch dialog without querying or opening another matter", async () => {
  const requests = mockFetch(async () => { throw new Error("Mismatched credentials must not be queried"); });
  requestCaseTool("cite", { ...context, credentialScope: "old-scope", sessionId: "session-a", reportId: "saved-report" }, origin);
  const scene = await mount();
  expect(scene.calls).toHaveBeenCalled(); expect(document.body.textContent).toContain("原案件或连接已变化");
  expect(continueButton().disabled).toBe(true); expect(useCaseTools.getState().active).toBeNull(); expect(requests).toEqual([]);
});
