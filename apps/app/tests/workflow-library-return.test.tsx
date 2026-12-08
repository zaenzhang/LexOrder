import "./fixtures/browser-dom";
import { expect, spyOn, test } from "bun:test";
const { act, useState } = await import("react");
const { createRoot } = await import("react-dom/client");
const { MemoryRouter, useLocation, useNavigate } = await import("react-router-dom");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { setLocale } = await import("../src/i18n");
const { StartWorkflowDialog } = await import("../src/react-app/domains/tasks/start-workflow-dialog");
import type { StartWorkflowPickerState } from "../src/react-app/domains/tasks/start-workflow-dialog";
const { rememberTaskWorkflowLibraryReturn, TaskWorkflowLibraryReturnBar } = await import("../src/react-app/domains/tasks/task-workflow-library-return");
const { useTaskSessionReturn } = await import("../src/react-app/domains/tasks/task-session-return");

const settle = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)); }); };
const click = async (label: string) => {
  const button = [...document.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent?.trim() === label);
  if (!button) throw new Error(`Missing button: ${label}`);
  await act(async () => button.click()); await settle();
};

test("library management returns to the original task and scope, retaining only an executable selection", async () => {
  setLocale("zh");
  const client = createLegalworkServerClient({ baseUrl: "http://synthetic-workflow-return.invalid", token: "synthetic-owner" });
  const workspace = { id: "synthetic-project", name: "Synthetic project", path: "/synthetic", preset: "starter", workspaceType: "local" } satisfies import("../src/react-app/shell/route-workspaces").RouteWorkspace;
  let entries = [{ name: "workflow-synthetic-de", title: "Synthetic German workflow", path: "/synthetic/workflow", kind: "workflow", description: "Synthetic German scope", applicability: { kind: "jurisdictions", codes: ["DE"] } }];
  const transport = spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ items: entries }));
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  const initial: StartWorkflowPickerState = { workspaceId: workspace.id, workflowName: entries[0].name, applicabilityFilter: "jurisdiction:DE" };
  let wrongConnection = false;
  const otherClient = createLegalworkServerClient({ baseUrl: client.baseUrl, token: "other-synthetic-user" });
  function Harness() {
    const location = useLocation(); const navigate = useNavigate();
    const [open, setOpen] = useState(true);
    const selection = useTaskSessionReturn(state => state.selection);
    return <><p>{location.pathname}</p>{location.pathname === "/workflows" ? <TaskWorkflowLibraryReturnBar client={wrongConnection ? otherClient : client} /> : <StartWorkflowDialog mode={open ? "workflow" : null} taskTitle="Synthetic original task" onClose={() => setOpen(false)} workspaces={[workspace]} defaultWorkspaceId={workspace.id} linkedProjectId={workspace.id} baseUrl={client.baseUrl} token="synthetic-owner" busy={false} initialSelection={selection?.workflowPicker ?? initial} onStart={() => {}}
      onManageWorkflows={picker => { rememberTaskWorkflowLibraryReturn({ relay: { serverUrl: client.baseUrl, credentialScope: client.credentialScope, workspaceId: workspace.id }, taskId: "synthetic-task", taskTitle: "Synthetic original task", href: "/synthetic-tasks", paneScope: "synthetic-original-scope", picker }); navigate("/workflows"); }} />}</>;
  }
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={["/synthetic-tasks"]}><QueryClientProvider client={cache}><Harness /></QueryClientProvider></MemoryRouter>)); await settle(); await settle();
    expect(document.body.textContent).toContain("Synthetic German workflow");
    expect(document.querySelector('[aria-label="适用法域"]')?.textContent).toContain("德国 (1)");
    await click("管理工作流");
    expect(host.textContent).toContain("/workflows");
    wrongConnection = true;
    await act(async () => root.render(<MemoryRouter initialEntries={["/synthetic-tasks"]}><QueryClientProvider client={cache}><Harness /></QueryClientProvider></MemoryRouter>));
    expect(host.textContent).not.toContain("返回原任务");
    wrongConnection = false;
    await act(async () => root.render(<MemoryRouter initialEntries={["/synthetic-tasks"]}><QueryClientProvider client={cache}><Harness /></QueryClientProvider></MemoryRouter>));
    await click("返回原任务：Synthetic original task");
    expect(host.textContent).toContain("/synthetic-tasks");
    expect(useTaskSessionReturn.getState().selection).toMatchObject({ taskId: "synthetic-task", paneScope: "synthetic-original-scope", workflowPicker: initial });
    expect(document.body.textContent).toContain("Synthetic German workflow");
    expect(document.querySelector('[aria-label="适用法域"]')?.textContent).toContain("德国 (1)");
    await click("管理工作流");
    entries = [];
    await act(async () => { await cache.invalidateQueries({ queryKey: ["intake-workflow-library"] }); });
    await click("返回原任务：Synthetic original task"); await settle();
    expect(document.querySelector('[aria-label="适用法域"]')?.textContent).toContain("德国 (0)");
    const start = [...document.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent?.trim() === "开始");
    expect(start?.disabled).toBe(true);
  } finally {
    await act(async () => root.unmount()); cache.clear(); transport.mockRestore(); host.remove(); setLocale("en");
    useTaskSessionReturn.setState({ selection: null });
  }
});
