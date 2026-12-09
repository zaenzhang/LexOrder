import "./fixtures/browser-dom";
import { afterEach, expect, spyOn, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { createLegalworkServerClient } from "../src/app/lib/legalwork-server";
import { TaskSuggestionCards } from "../src/components/chat/task-suggestions";
import { CaseToolCards } from "../src/lexorder/case-tool-cards";
import { openCaseTool, requestCaseTool, requestCaseToolFile, sameCaseToolScope, useCaseTools, type CaseToolScope } from "../src/lexorder/case-tools";
import { CaseToolsController, resolveCaseToolWorkspace } from "../src/lexorder/case-tools-controller";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { rememberTaskSessionReturn, taskSessionReturnKey, useTaskSessionReturn, type TaskSessionReturn } from "../src/react-app/domains/tasks/task-session-return";
import { saveTaskSessionAssociation } from "../src/react-app/domains/tasks/task-session-association";
import { workspaceViewRoute, projectViewFromPath } from "../src/react-app/shell/workspace-routes";
import { currentLocale, setLocale } from "../src/i18n";
import { CaseToolsNativeTaskScene, nativeTaskFixture } from "./fixtures/case-tools-native-task";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { defaultBackOfficeModel } from "@legalwork/types/back-office";
import { calendarValueDay } from "../src/react-app/domains/calendar/calendar-format";

const cleanups: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  useCaseTools.setState({ request: null, active: null, file: null, entries: [] });
  useTaskSessionReturn.setState({ runs: {}, selection: null });
});
const client = createLegalworkServerClient({ baseUrl: "https://synthetic.invalid", token: "synthetic", hostToken: "synthetic-host" });
const scope: CaseToolScope = { client, projectId: "case-a", workspaceId: "case-a", sessionId: "session-a", document: { path: "文书/完整路径/草稿.docx", expectedSha256: "a".repeat(64) } };

test("calendar return accepts real date and timestamp values, and rejects malformed or impossible query dates", () => {
  expect(calendarValueDay("2026-12-07")).toBe("2026-12-07");
  expect(calendarValueDay("2026-12-07T09:30:00+08:00")).toBe("2026-12-07");
  expect(calendarValueDay("2026-12-07T09:30:00Z")).toBe("2026-12-07");
  expect(calendarValueDay("2026-02-31")).toBeNull();
  expect(calendarValueDay("2026-02-31T09:30:00")).toBeNull();
  expect(calendarValueDay("not-a-day")).toBeNull();
  expect(calendarValueDay(undefined)).toBeNull();
});

test("file results keep their original matter, host credential scope and exact document version", () => {
  requestCaseTool("draft", scope, { href: "/workspace/case-a/tools", triggerId: "draft-origin" });
  const request = useCaseTools.getState().request;
  if (!request) throw new Error("Missing request");
  expect(openCaseTool(request, scope)).toBe(true);
  expect(requestCaseToolFile(scope, { kind: "file", name: "草稿.docx", path: scope.document?.path ?? "" }, request.id)).toBe(true);
  const file = useCaseTools.getState().file;
  if (!file) throw new Error("Missing file result");
  expect(file.scope.document).toEqual({ path: "文书/完整路径/草稿.docx", expectedSha256: "a".repeat(64) });
  expect(sameCaseToolScope(file.scope, { projectId: "case-a", workspaceId: "case-a", client })).toBe(true);
  expect(sameCaseToolScope(file.scope, { projectId: "case-b", workspaceId: "case-b", client })).toBe(false);
  const otherCredential = createLegalworkServerClient({ baseUrl: client.baseUrl, token: "another-synthetic" });
  expect(sameCaseToolScope(file.scope, { projectId: "case-a", workspaceId: "case-a", client: otherCredential })).toBe(false);
  expect(useCaseTools.getState().active?.origin.triggerId).toBe("draft-origin");
});

test("cancelled preparation and late results cannot replace a newer action", () => {
  requestCaseTool("draft", scope, { href: "/workspace/case-a/tools" });
  const old = useCaseTools.getState().request;
  if (!old) throw new Error("Missing request");
  requestCaseTool("sms", { projectId: "case-b" }, { href: "/workspace/case-b/tools" });
  expect(openCaseTool(old, scope)).toBe(false);
  const latest = useCaseTools.getState().request;
  if (!latest) throw new Error("Missing latest request");
  expect(openCaseTool(latest, { client, projectId: "case-b", workspaceId: "case-b" })).toBe(true);
  expect(requestCaseToolFile(scope, { kind: "file", name: "old.docx", path: "文书/old.docx" }, old.id)).toBe(false);
  expect(useCaseTools.getState().active?.tool).toBe("sms");
  expect(useCaseTools.getState().file).toBeNull();
  const active = useCaseTools.getState().active;
  if (!active) throw new Error("Missing active action");
  useCaseTools.setState({ active: { ...active, blocked: true } });
  expect(requestCaseToolFile(active.scope, { kind: "file", name: "same-name.docx", path: "文书/same-name.docx" }, active.id)).toBe(false);
  expect(useCaseTools.getState().file).toBeNull();
});

test("chat matter resolution uses the real server and host credential scope", () => {
  const workspace = { id: "case-a", name: "合成案件 A", path: "/synthetic/a", preset: "starter", workspaceType: "local", displayNameResolved: "合成案件 A" } satisfies import("../src/react-app/shell/route-workspaces").RouteWorkspace;
  const local = { workspaces: [workspace], baseUrl: client.baseUrl, token: "synthetic", hostToken: "synthetic-host" };
  const context = { workspaceId: "case-a", serverUrl: client.baseUrl, credentialScope: client.credentialScope };
  expect(resolveCaseToolWorkspace(context, local)?.id).toBe("case-a");
  expect(resolveCaseToolWorkspace(context, { ...local, hostToken: undefined })).toBeUndefined();
  expect(resolveCaseToolWorkspace({ ...context, serverUrl: "https://other.invalid" }, local)).toBeUndefined();
  expect(resolveCaseToolWorkspace({ ...context, projectId: "case-a", credentialScope: "stale" }, local)).toBeUndefined();
  expect(resolveCaseToolWorkspace({ ...context, projectId: "case-a", workspaceId: "case-b" }, local)).toBeUndefined();
});

test("real preparation blocks changed connections and cannot move an old same-name document to another matter", async () => {
  const workspace = { id: "case-a", name: "合成案件 A", path: "/synthetic/a", preset: "starter", workspaceType: "local", displayNameResolved: "合成案件 A" } satisfies import("../src/react-app/shell/route-workspaces").RouteWorkspace;
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async () => { throw new Error("Changed scope must not be queried"); });
  cleanups.push(async () => { await act(async () => root.unmount()); cache.clear(); fetch.mockRestore(); host.remove(); });
  for (const binding of [{ serverUrl: "https://old.invalid", credentialScope: client.credentialScope }, { serverUrl: client.baseUrl, credentialScope: "old-credential" }, { serverUrl: client.baseUrl, credentialScope: client.credentialScope, workspaceId: "case-b" }]) {
    await act(async () => { requestCaseTool("cite", { projectId: "case-a", workspaceId: "case-a", ...binding,
      sessionId: "old-session", reportId: "old-report", document: { path: "文书/同名.docx", expectedSha256: "b".repeat(64) } }, { href: "/workspace/case-a/files" }); });
    await act(async () => root.render(<MemoryRouter><QueryClientProvider client={cache}><CaseToolsController
      workspaces={[workspace, { ...workspace, id: "case-b", name: "合成案件 B", displayNameResolved: "合成案件 B" }]} baseUrl={client.baseUrl} token="synthetic" hostToken="synthetic-host"
      onCreateSession={async () => { throw new Error("Must not create a replacement session"); }} onAskSmsAssistant={() => {}}
    /></QueryClientProvider></MemoryRouter>));
    expect(document.body.textContent).toContain("原案件或连接已变化");
    const project = document.getElementById("case-tool-project");
    expect(project?.getAttribute("disabled")).not.toBeNull();
    const next = [...document.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent === "继续");
    expect(next?.disabled).toBe(true);
    expect(useCaseTools.getState().active).toBeNull();
    expect(useCaseTools.getState().request?.context.document?.path).toBe("文书/同名.docx");
  }
  expect(fetch).not.toHaveBeenCalled();
});

const sessionChoiceLocales: { locale: Parameters<typeof setLocale>[0]; unnamed: string }[] = [
  { locale: "zh", unnamed: "新建会话" }, { locale: "en", unnamed: "New session" }, { locale: "de", unnamed: "Neue Session" },
];
test.each(sessionChoiceLocales)("citation session choices display native optional titles in $locale and keep the selected id", async ({ locale, unnamed }) => {
  const previousLocale = currentLocale();
  setLocale(locale);
  cleanups.push(() => setLocale(previousLocale));
  const workspace = { id: "case-a", name: "合成案件 A", path: "/synthetic/a", preset: "starter", workspaceType: "local", displayNameResolved: "合成案件 A" } satisfies import("../src/react-app/shell/route-workspaces").RouteWorkspace;
  const nativeSession = { projectID: "native-project", location: { directory: "/synthetic/a" }, time: { created: 1, updated: 2 } };
  const requests: string[] = [];
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    requests.push(String(input));
    if (String(input) !== "https://synthetic.invalid/workspace/case-a/sessions" || (init?.method && init.method !== "GET")) throw new Error("Only the existing matter's sessions may be read");
    return Response.json({ items: [
      { ...nativeSession, id: "native-untitled" },
      { ...nativeSession, id: "native-whitespace", title: "   " },
      { ...nativeSession, id: "native-generated", title: "New session - 2026-12-08T09:00:00.000Z" },
      { ...nativeSession, id: "native-named", title: " 合成本案核引 " },
    ] });
  });
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  cleanups.push(async () => { await act(async () => root.unmount()); cache.clear(); fetch.mockRestore(); host.remove(); });
  requestCaseTool("cite", { projectId: workspace.id }, { href: "/workspace/case-a/tools" });
  await act(async () => root.render(<MemoryRouter initialEntries={["/workspace/case-a/tools"]}><QueryClientProvider client={cache}><CaseToolsController
    workspaces={[workspace]} baseUrl={client.baseUrl} token="synthetic" hostToken="synthetic-host"
    onCreateSession={async () => { throw new Error("Must select the existing native session"); }} onAskSmsAssistant={() => {}}
  /></QueryClientProvider></MemoryRouter>));
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); });
  const trigger = document.getElementById("case-tool-session");
  if (!trigger) throw new Error("Missing citation session selector");
  await act(async () => { trigger.click(); await new Promise(resolve => setTimeout(resolve, 25)); });
  const options = [...document.querySelectorAll<HTMLElement>('[role="option"]')];
  expect(options.map(option => option.textContent?.trim())).toEqual([unnamed, unnamed, unnamed, "合成本案核引"]);
  const option = options[0];
  if (!option) throw new Error("Missing existing native session option");
  await act(async () => { option.focus(); option.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); await new Promise(resolve => setTimeout(resolve, 25)); });
  expect(trigger.querySelector('[data-slot="select-value"]')?.textContent?.trim()).toBe(unnamed);
  const next = [...document.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent === "继续");
  if (!next) throw new Error("Missing continue button");
  expect(next.disabled).toBe(false);
  await act(async () => next.click());
  expect(useCaseTools.getState().active?.scope.sessionId).toBe("native-untitled");
  expect(requests).toEqual(["https://synthetic.invalid/workspace/case-a/sessions"]);
});

test("two runs of the same native task retain independent session return records", () => {
  const run: TaskSessionReturn = { taskId: "task-a", taskTitle: "合成任务", projectId: "case-a", sessionId: "run-1", workflowName: "cn-factual-chronology",
    relay: { serverUrl: client.baseUrl, credentialScope: client.credentialScope, workspaceId: "relay-a" },
    target: { serverUrl: client.baseUrl, credentialScope: client.credentialScope, workspaceId: "case-a" }, href: "/workspace/case-a/tasks", paneScope: "native-pane-a", linked: true };
  rememberTaskSessionReturn(run, client);
  rememberTaskSessionReturn({ ...run, sessionId: "run-2" }, client);
  expect(Object.values(useTaskSessionReturn.getState().runs).map(value => value.sessionId)).toEqual(["run-1", "run-2"]);
  expect(useTaskSessionReturn.getState().runs[taskSessionReturnKey(run.target, "run-1")]?.paneScope).toBe("native-pane-a");
  expect(useTaskSessionReturn.getState().runs[taskSessionReturnKey({ ...run.target, credentialScope: "other" }, "run-1")]).toBeUndefined();
});

test("association retry sends only the same link and never creates or reruns a workflow", async () => {
  const requests: { url: string; body: BodyInit | null | undefined }[] = [];
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    requests.push({ url: String(input), body: init?.body });
    return new Response(JSON.stringify(requests.length === 1 ? { error: "synthetic interrupted link" } : { ok: true, task: {} }), { status: requests.length === 1 ? 503 : 200, headers: { "content-type": "application/json" } });
  });
  cleanups.push(() => fetch.mockRestore());
  const link = { relay: { workspaceId: "relay-a" }, taskId: "task-a", sessionId: "existing-run-a", projectId: "case-a", workflowName: "cn-factual-chronology" };
  await expect(saveTaskSessionAssociation(client, link)).rejects.toThrow();
  await saveTaskSessionAssociation(client, link);
  expect(requests).toHaveLength(2);
  expect(requests[0]).toEqual(requests[1]);
  expect(requests[0]?.url).toBe("https://synthetic.invalid/workspace/relay-a/tasks/task-a/sessions");
  expect(requests[0]?.body).toBe(JSON.stringify({ sessionId: "existing-run-a", workspaceId: "case-a", kind: "workflow", workflowName: "cn-factual-chronology" }));
});

test("real suggestion cards retain general prompts and share six tools with the three directory groups", async () => {
  setLocale("zh");
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  cleanups.push(async () => { await act(async () => root.unmount()); host.remove(); });
  const prompts: string[] = [];
  await act(async () => root.render(<TaskSuggestionCards caseContext={{ projectId: "case-a" }} providerConnectedCount={1} onConnect={() => {}} onSelect={prompt => prompts.push(prompt)} />));
  expect(host.querySelectorAll(".lw-task-card")).toHaveLength(9);
  const tool = [...host.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent?.includes("整理证据目录"));
  if (!tool) throw new Error("Missing native tool card");
  await act(async () => tool.click());
  expect(useCaseTools.getState().request?.context.projectId).toBe("case-a");
  expect(useCaseTools.getState().request?.tool).toBe("evidence");
  expect(host.querySelectorAll<HTMLButtonElement>(".lw-task-card")[0]?.textContent).toContain("表格审阅");
  const general = host.querySelectorAll<HTMLButtonElement>(".lw-task-card")[0];
  if (!general) throw new Error("Missing original general suggestion");
  await act(async () => general.click());
  expect(prompts).toHaveLength(1);
  await act(async () => root.render(<CaseToolCards context={{ projectId: "case-a" }} directory />));
  expect([...host.querySelectorAll(".case-tool-grid")].map(grid => grid.children.length)).toEqual([3, 3, 1]);
  expect(projectViewFromPath(workspaceViewRoute("case-a", "tools"))).toBe("tools");
});

for (const [locale, heading, title] of [
  ["zh", "事实与证据", "整理证据目录"],
  ["en", "Facts and evidence", "Prepare evidence catalog"],
  ["de", "Sachverhalt und Beweise", "Beweisverzeichnis erstellen"],
] satisfies ["zh" | "en" | "de", string, string][]) test(`localized ${locale} tool directory retains groups and routes the chosen action`, async () => {
  const previous = currentLocale(); setLocale(locale);
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  cleanups.push(async () => { await act(async () => root.unmount()); host.remove(); setLocale(previous); });
  await act(async () => root.render(<CaseToolCards context={{ projectId: "synthetic-matter" }} directory />));
  expect(host.textContent).toContain(heading);
  expect([...host.querySelectorAll(".case-tool-grid")].map(grid => grid.children.length)).toEqual([3, 3, 1]);
  const button = [...host.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent?.includes(title));
  if (!button) throw new Error("Missing localized evidence action");
  await act(async () => button.click());
  expect(useCaseTools.getState().request).toMatchObject({ tool: "evidence", context: { projectId: "synthetic-matter" } });
});

test("the native task detail opens both run histories and returns selection and focus to the same task", async () => {
  setLocale("zh");
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const directory = spyOn(client, "backOffice").mockResolvedValue({ scope: "local", model: defaultBackOfficeModel(), records: [], views: [], permissions: { userId: "synthetic", model: true, edit: true, finance: true }, sync: { enabled: false, cursor: 0, pending: 0, error: null } });
  const taskRead = spyOn(client, "getTask").mockResolvedValue({ task: nativeTaskFixture, submission: null, notes: [], conflicts: [] });
  const runRead = spyOn(client, "getTaskRunForSession").mockResolvedValue({ run: null });
  cleanups.push(async () => { await act(async () => root.unmount()); cache.clear(); directory.mockRestore(); taskRead.mockRestore(); runRead.mockRestore(); host.remove(); });
  await act(async () => root.render(<MemoryRouter initialEntries={["/native-task"]}><QueryClientProvider client={cache}><TooltipProvider><CaseToolsNativeTaskScene client={client} /></TooltipProvider></QueryClientProvider></MemoryRouter>));
  for (const index of [0, 1]) {
    const buttons = [...host.querySelectorAll<HTMLButtonElement>("li button")].filter(button => button.textContent?.includes("打开运行记录"));
    expect(buttons).toHaveLength(2);
    const button = buttons[index];
    if (!button) throw new Error("Missing native history run");
    await act(async () => button.click());
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 15)); });
    expect(host.textContent).toContain(index === 0 ? "synthetic-run-2" : "synthetic-run-1");
    const back = [...host.querySelectorAll<HTMLButtonElement>("button")].find(value => value.textContent?.includes("返回原任务"));
    if (!back) throw new Error("Missing original task return");
    await act(async () => back.click());
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 35)); });
    expect(useTaskSessionReturn.getState().selection?.taskId).toBe("synthetic-task");
    expect(document.activeElement?.getAttribute("data-task-detail-id")).toBe("synthetic-task");
  }
  expect(Object.values(useTaskSessionReturn.getState().runs)).toHaveLength(2);
});
