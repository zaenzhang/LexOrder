import "./fixtures/browser-dom";
import { afterEach, expect, spyOn, test } from "bun:test";
import { act, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, useLocation, useNavigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createLegalworkServerClient } from "../src/app/lib/legalwork-server";
import { TasksPane } from "../src/react-app/domains/tasks/tasks-pane";
import { TaskSessionReturnBar, useTaskSessionReturn } from "../src/react-app/domains/tasks/task-session-return";
import { useTaskFilterStore } from "../src/react-app/domains/tasks/task-filter-store";
import { PANEL_OPEN_TAB_EVENT } from "../src/react-app/domains/session/panel/panel-tab-request";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { nativeTaskFixture } from "./fixtures/case-tools-native-task";
import { setLocale } from "../src/i18n";
import type { TaskRun } from "@legalwork/types/task-runs";
import { defaultBackOfficeModel } from "@legalwork/types/back-office";
import type { RouteWorkspace } from "../src/react-app/shell/route-workspaces";

const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); useTaskSessionReturn.setState({ runs: {}, selection: null }); setLocale("en"); });
const client = createLegalworkServerClient({ baseUrl: "https://task-routing.synthetic.invalid", token: "synthetic", hostToken: "synthetic-host" });
const workspace = { id: "case-a", name: "Synthetic case", path: "/synthetic/case-a", preset: "starter", workspaceType: "local", displayNameResolved: "Synthetic case" } satisfies RouteWorkspace;
const task = { ...nativeTaskFixture, sessions: [{ sessionId: "session-1", workspaceId: workspace.id, workflowName: "due-diligence", kind: "workflow", startedAt: "2026-12-08T08:00:00Z" }] } satisfies typeof nativeTaskFixture;
const run: TaskRun = { id: "11111111-1111-4111-8111-111111111111", taskId: task.id, workspaceId: workspace.id, sessionId: "session-1", workflowName: "due-diligence", model: null,
  task: { title: task.title, description: task.description, projectId: workspace.id, assignmentNote: null, updatedAt: task.updatedAt },
  createdAt: "2026-12-08T08:00:00Z", updatedAt: "2026-12-08T08:00:00Z", createdByUserId: null, orgId: null, inputs: [], outputs: [], sessionStatus: "created", dispatchStatus: "sent", associationStatus: "linked", error: null };
const settle = async (ms = 25) => { await act(async () => { await new Promise(resolve => setTimeout(resolve, ms)); }); };

function ProjectReady({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setReady(true), 180); return () => clearTimeout(timer); }, []);
  return ready ? <div data-visible-tasks>{children}</div> : <p>Loading routed project</p>;
}
function NativeTaskRoute() {
  const location = useLocation(), navigate = useNavigate();
  const tasks = location.pathname === "/workspace/case-a/tasks";
  const pane = (panel = false) => <TasksPane client={client} workspaceId={workspace.id} projectId={workspace.id} detailMode={panel ? "panel" : "inline"}
    baseUrl={client.baseUrl} token="synthetic" hostToken="synthetic-host" workspaces={[workspace]} defaultModel={null}
    onOpenSession={(id, session) => navigate(`/workspace/${id}/session/${session}`)} />;
  return <>
    <output data-route>{location.pathname + location.search}</output>
    {/* A retained workspace Tasks tab must not take the overview's return. */}
    <div hidden data-retained-task-tab>{pane(true)}</div>
    {tasks ? <ProjectReady>{pane()}</ProjectReady> : <TaskSessionReturnBar client={client} workspaceId={workspace.id} sessionId="session-1" />}
  </>;
}
async function mount(route: string) {
  setLocale("zh");
  const previousFilters = useTaskFilterStore.getState(); useTaskFilterStore.getState().clear();
  useTaskFilterStore.getState().setStatuses(["open"]); useTaskFilterStore.getState().setSort("due");
  cleanups.push(() => useTaskFilterStore.setState(previousFilters));
  const original = window.location.href;
  window.history.replaceState(null, "", `/native-shell/index.html#${route}`);
  const transport = spyOn(globalThis, "fetch").mockImplementation(async input => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/tasks")) return Response.json({ tasks: [task], nextCursor: null });
    if (url.pathname.endsWith(`/tasks/${task.id}`)) { await new Promise(resolve => setTimeout(resolve, 90)); return Response.json({ task, notes: [], submission: null, conflicts: [] }); }
    if (url.pathname.endsWith(`/tasks/${task.id}/runs`)) return Response.json({ runs: [run] });
    if (url.pathname.includes("/task-runs/")) return Response.json({ run });
    if (url.pathname.endsWith("/task-members")) return Response.json({ members: [] });
    if (url.pathname.endsWith("/task-tags")) return Response.json({ tags: [] });
    if (url.pathname.endsWith("/task-endpoints")) return Response.json({ endpoints: [] });
    if (url.pathname.endsWith("/task-sync")) return Response.json({ connected: false, lastSyncAt: null });
    if (url.pathname.endsWith("/entitlements")) return Response.json({ connected: false, entitlements: null, account: null, platformURL: null });
    if (url.pathname === "/back-office") return Response.json({ model: defaultBackOfficeModel(), records: [], views: [], permissions: { userId: "synthetic", model: false, edit: false, finance: false }, sync: { enabled: false, cursor: 0, pending: 0, error: null } });
    throw new Error("Unexpected request " + url.pathname);
  });
  const panelRequests: Event[] = [], listener = (event: Event) => panelRequests.push(event);
  window.addEventListener(PANEL_OPEN_TAB_EVENT, listener);
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  cleanups.push(async () => { await act(async () => root.unmount()); cache.clear(); transport.mockRestore(); host.remove(); window.removeEventListener(PANEL_OPEN_TAB_EVENT, listener); window.history.replaceState(null, "", original); });
  await act(async () => root.render(<HashRouter><QueryClientProvider client={cache}><TooltipProvider><NativeTaskRoute /></TooltipProvider></QueryClientProvider></HashRouter>));
  await settle(250);
  return { host, panelRequests, cache };
}
async function click(host: Element, text: string) {
  const button = [...host.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent?.includes(text));
  if (!button) throw new Error(`Missing ${text}`);
  await act(async () => button.click()); await settle();
}
async function assertStableDetail(host: Element, cache: QueryClient) {
  for (let sample = 0; sample < 4; sample++) {
    await settle(650);
    expect(host.querySelector("[data-route]")?.textContent).toContain("/workspace/case-a/tasks");
    const detail = host.querySelector("[data-visible-tasks]");
    expect(detail?.textContent).toContain("逐次运行与产物");
    expect(detail?.textContent).toContain("再次运行");
    expect(useTaskFilterStore.getState().statuses).toEqual(["open"]);
    expect(useTaskFilterStore.getState().sort).toBe("due");
    if (sample === 0) await act(async () => { await cache.invalidateQueries({ queryKey: ["task", workspace.id, task.id] }); });
  }
}

test("HashRouter cold run recovery opens the routed task detail after project loading and keeps it stable", async () => {
  const { host, panelRequests, cache } = await mount("/workspace/case-a/session/session-1");
  expect(Object.values(useTaskSessionReturn.getState().runs)).toHaveLength(0);
  await click(host, "返回原任务");
  await assertStableDetail(host, cache);
  expect(useTaskSessionReturn.getState().selection?.panelWorkspaceId).toBeUndefined();
  expect(panelRequests).toHaveLength(0);
}, 10_000);

test("HashRouter warm history return records the router path and restores the same stable task and filters", async () => {
  const { host, panelRequests, cache } = await mount("/workspace/case-a/tasks?status=open");
  const row = host.querySelector<HTMLButtonElement>(`[data-visible-tasks] [data-task-row="${task.id}"]`); if (!row) throw new Error("Missing real task row");
  await act(async () => row.click()); await settle(150);
  const detail = host.querySelector("[data-visible-tasks]"); if (!detail) throw new Error("Missing task detail");
  await click(detail, "打开运行记录");
  expect(Object.values(useTaskSessionReturn.getState().runs)[0]?.href).toBe("/workspace/case-a/tasks?status=open");
  await settle(120); await click(host, "返回原任务");
  await assertStableDetail(host, cache);
  expect(window.location.hash).toBe("#/workspace/case-a/tasks?status=open");
  expect(panelRequests).toHaveLength(0);
}, 10_000);
