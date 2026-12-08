import "./fixtures/browser-dom";
import { afterEach, expect, spyOn, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createLegalworkServerClient } from "../src/app/lib/legalwork-server";
import { resumeTaskRun } from "../src/react-app/domains/tasks/start-workflow";
import { TaskRunFiles, TaskRunHistory } from "../src/react-app/domains/tasks/task-run-history";
import { rememberTaskSessionReturn, TaskSessionReturnBar, useTaskSessionReturn } from "../src/react-app/domains/tasks/task-session-return";
import { nativeTaskFixture } from "./fixtures/case-tools-native-task";
import { taskRunMessageId, type TaskRun, type TaskRunFile } from "@legalwork/types/task-runs";
import { setLocale } from "../src/i18n";
import { taskRunFileTab } from "../src/react-app/domains/tasks/task-run-file-tab";
import { ArtifactPanel } from "../src/react-app/domains/session/artifacts/artifact-panel";
import { TooltipProvider } from "../src/components/ui/tooltip";

const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); useTaskSessionReturn.setState({ runs: {}, selection: null }); setLocale("en"); });
const client = createLegalworkServerClient({ baseUrl: "https://task-runs.synthetic.invalid", token: "synthetic", hostToken: "synthetic-host" });
const file = (id: string, value: string): TaskRunFile => ({ id, attachmentId: id, filename: "contract.txt", contentType: "text/plain", size: 5, sha256: value.repeat(64), path: `inputs/${id}/contract.txt`, kind: "input", reportId: null, revision: value.repeat(64), createdAt: "2026-12-08T08:00:00Z" });
function run(number = 1): TaskRun { return { id: `11111111-1111-4111-8111-11111111111${number}`, taskId: nativeTaskFixture.id, workspaceId: "case-a", sessionId: `session-${number}`, workflowName: "due-diligence", model: null,
  createdAt: `2026-12-08T08:0${number}:00Z`, updatedAt: "2026-12-08T08:00:00Z", createdByUserId: "synthetic", orgId: null,
  task: { title: `Synthetic run ${number}`, description: `Purpose for run ${number}`, projectId: "case-a", updatedAt: "2026-12-08T08:00:00Z", assignmentNote: null },
  inputs: [file(`input-${number}`, number === 1 ? "a" : "b")], outputs: [], sessionStatus: "created", dispatchStatus: "unknown", associationStatus: "linked", error: null }; }

test("dispatch recovery reads authoritative state and never resends an already admitted task", async () => {
  const saved = run(), get = spyOn(client, "getTaskRun").mockResolvedValue({ run: saved });
  const reconcile = spyOn(client, "reconcileTaskRun").mockResolvedValue({ run: { ...saved, dispatchStatus: "sent" } });
  const dispatch = spyOn(client, "dispatchSession").mockResolvedValue({ accepted: true, staged: true });
  const materialize = spyOn(client, "materializeTaskRun").mockResolvedValue({ run: saved });
  cleanups.push(() => { get.mockRestore(); reconcile.mockRestore(); dispatch.mockRestore(); materialize.mockRestore(); });
  expect((await resumeTaskRun(client, saved.id, saved.workspaceId)).dispatchStatus).toBe("sent");
  expect(dispatch).not.toHaveBeenCalled(); expect(materialize).not.toHaveBeenCalled();
  reconcile.mockRejectedValue(new Error("State unavailable"));
  await expect(resumeTaskRun(client, saved.id, saved.workspaceId)).rejects.toThrow("State unavailable");
  expect(dispatch).not.toHaveBeenCalled();
});

test("a verified missing dispatch uses the existing session and stable message ID once", async () => {
  const saved = run(), get = spyOn(client, "getTaskRun").mockResolvedValue({ run: saved });
  const reconcile = spyOn(client, "reconcileTaskRun").mockResolvedValue({ run: { ...saved, dispatchStatus: "failed" } });
  const materialize = spyOn(client, "materializeTaskRun").mockResolvedValue({ run: saved });
  const dispatch = spyOn(client, "dispatchSession").mockResolvedValue({ accepted: true, staged: true });
  const update = spyOn(client, "updateTaskRun").mockResolvedValue({ run: { ...saved, dispatchStatus: "sent" } });
  cleanups.push(() => { get.mockRestore(); reconcile.mockRestore(); materialize.mockRestore(); dispatch.mockRestore(); update.mockRestore(); });
  await resumeTaskRun(client, saved.id, saved.workspaceId);
  expect(dispatch).toHaveBeenCalledTimes(1);
  expect(dispatch.mock.calls[0]?.slice(0, 2)).toEqual(["case-a", "session-1"]);
  expect(dispatch.mock.calls[0]?.[2]).toMatchObject({ id: taskRunMessageId(saved.id), kind: "prompt" });
  expect(materialize).toHaveBeenCalledTimes(1);
});

async function mount(element: React.ReactNode) {
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  cleanups.push(async () => { await act(async () => root.unmount()); queries.clear(); host.remove(); });
  await act(async () => root.render(<MemoryRouter><QueryClientProvider client={queries}>{element}</QueryClientProvider></MemoryRouter>));
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
  return host;
}

test("history opens each same-name input and only the first run's actual report", async () => {
  setLocale("zh");
  const first = run(1), second = run(2);
  first.dispatchStatus = "sent"; second.dispatchStatus = "sent";
  first.outputs = [{ ...file("actual-report", "c"), filename: "report.docx", kind: "export", attachmentId: null }];
  const list = spyOn(client, "listTaskRuns").mockResolvedValue({ runs: [second, first] }); cleanups.push(() => list.mockRestore());
  const opened: string[] = [], sessions: string[] = [];
  const host = await mount(<TaskRunHistory client={client} workspaceId="case-a" task={nativeTaskFixture} onOpenFile={async (current, value) => { opened.push(`${current.id}:${value.id}`); }} onOpenSession={value => sessions.push(value.sessionId)} />);
  expect(host.querySelectorAll("article")).toHaveLength(2);
  expect(host.textContent).toContain("Purpose for run 1"); expect(host.textContent).toContain("Purpose for run 2");
  expect(host.querySelectorAll("article")[0]?.textContent).toContain("本次尚未关联实际产物");
  expect(host.querySelectorAll("article")[1]?.textContent).toContain("report.docx");
  const inputs = [...host.querySelectorAll<HTMLButtonElement>("button")].filter(button => button.textContent === "contract.txt");
  for (const button of inputs) await act(async () => button.click());
  expect(opened).toEqual([`${second.id}:input-2`, `${first.id}:input-1`]);
  for (const button of [...host.querySelectorAll<HTMLButtonElement>("button")].filter(button => button.textContent?.includes("打开运行记录"))) await act(async () => button.click());
  expect(sessions).toEqual(["session-2", "session-1"]);
});

test("two matter materials are counted separately from five frozen workflow files", async () => {
  setLocale("zh"); const saved = run();
  saved.inputs = [file("material-a", "a"), file("material-b", "b"), ...["SKILL.md", "packages/0-due-diligence/SKILL.md", "packages/0-due-diligence/references/report.md", "packages/0-due-diligence/references/fields.json", "packages/0-due-diligence/resources/template.docx"].map((path, index) => ({ ...file(`workflow-${index}`, "c"), attachmentId: null, path: `.legalwork/tasks/task/runs/run/workflow/${path}`, filename: path.split("/").at(-1) ?? path }))];
  saved.workflowSnapshot = { path: ".legalwork/tasks/task/runs/run/workflow/SKILL.md", sha256: "d".repeat(64) };
  const host = await mount(<TaskRunFiles run={saved} onOpen={async () => {}} />);
  expect(host.textContent).toContain("本次输入 · 2"); expect(host.textContent).not.toContain("本次输入 · 7");
  expect(host.querySelector("summary")?.textContent).toBe("工作流版本／模板 · 5");
  expect(host.textContent).toContain("packages/0-due-diligence/references/report.md");
  const old = await mount(<TaskRunFiles run={run(2)} onOpen={async () => {}} />);
  expect(old.textContent).toContain("当次工作流版本未记录");
});

test("the global task entry calls the explicit global service while a project detail stays project scoped", async () => {
  const project = spyOn(client, "listTaskRuns").mockResolvedValue({ runs: [run(1)] });
  const global = spyOn(client, "listGlobalTaskRuns").mockResolvedValue({ runs: [run(1), run(2)] });
  cleanups.push(() => { project.mockRestore(); global.mockRestore(); });
  const all = await mount(<TaskRunHistory client={client} workspaceId="relay" task={nativeTaskFixture} scope="global" onOpenFile={async () => {}} />);
  expect(all.querySelectorAll("article")).toHaveLength(2); expect(global).toHaveBeenCalledWith(nativeTaskFixture.id); expect(project).not.toHaveBeenCalled();
  const one = await mount(<TaskRunHistory client={client} workspaceId="case-a" task={nativeTaskFixture} onOpenFile={async () => {}} />);
  expect(one.querySelectorAll("article")).toHaveLength(1); expect(project).toHaveBeenCalledWith("case-a", nativeTaskFixture.id);
});

test("a persisted return revalidates the run before displaying its task and does not cross credentials", async () => {
  setLocale("zh"); const saved = { ...run(), dispatchStatus: "sent" } satisfies TaskRun;
  rememberTaskSessionReturn({ taskId: saved.taskId, taskTitle: "Persisted task title", projectId: "case-a", sessionId: "session-1", workflowName: saved.workflowName, runId: saved.id,
    relay: { serverUrl: client.baseUrl, credentialScope: client.credentialScope, workspaceId: "case-a" }, target: { serverUrl: client.baseUrl, credentialScope: client.credentialScope, workspaceId: "case-a" }, href: "/workspace/case-a/tasks?status=open", paneScope: "original-tasks", linked: true }, client);
  const read = spyOn(client, "getTaskRun").mockResolvedValue({ run: saved }); cleanups.push(() => read.mockRestore());
  const host = await mount(<TaskSessionReturnBar client={client} workspaceId="case-a" sessionId="session-1" />);
  expect(read).toHaveBeenCalledWith("case-a", saved.id);
  expect(host.textContent).toContain("返回原任务"); expect(host.textContent).toContain("Persisted task title");
  const other = createLegalworkServerClient({ baseUrl: client.baseUrl, token: "different-synthetic" });
  const otherRead = spyOn(other, "getTaskRun").mockRejectedValue(new Error("Permission revoked")); cleanups.push(() => otherRead.mockRestore());
  const otherHost = await mount(<TaskSessionReturnBar client={other} workspaceId="case-a" sessionId="session-1" />);
  expect(otherHost.textContent).not.toContain("Persisted task title");
  read.mockRejectedValue(new Error("Permission revoked"));
  const denied = await mount(<TaskSessionReturnBar client={client} workspaceId="case-a" sessionId="session-1" />);
  expect(denied.textContent).not.toContain("Persisted task title");
});

test("an authorized reader previews a saved run without writing a temporary project file", async () => {
  setLocale("zh"); const saved = run(), input = saved.inputs[0]; if (!input) throw new Error("Missing input");
  const tab = taskRunFileTab(client, saved, input);
  const download = spyOn(client, "downloadTaskRunFile").mockResolvedValue({ data: new TextEncoder().encode("Exact saved input version").buffer, contentType: "text/plain" });
  const write = spyOn(client, "writeWorkspaceBinaryFile").mockRejectedValue(new Error("Read only"));
  const stat = spyOn(client, "statWorkspaceFile").mockRejectedValue(new Error("No working copy exists"));
  const copy = spyOn(client, "copyTaskRunFile").mockRejectedValue(new Error("Write permission required"));
  cleanups.push(() => { download.mockRestore(); write.mockRestore(); stat.mockRestore(); copy.mockRestore(); });
  const host = await mount(<TooltipProvider><ArtifactPanel tab={tab} sessionId="session-1" client={client} workspaceId="case-a" workspaceRoot="" onClose={() => {}} /></TooltipProvider>);
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)); });
  expect(host.textContent).toContain("Exact saved input version");
  expect(host.textContent).toContain("正在查看当次保存版本，只读");
  expect(download).toHaveBeenCalledWith("case-a", saved.id, input.id);
  expect(write).not.toHaveBeenCalled(); expect(stat).not.toHaveBeenCalled(); expect(copy).not.toHaveBeenCalled();
  const edit = [...host.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent?.includes("另存可编辑副本")); if (!edit) throw new Error("Missing explicit copy action");
  await act(async () => edit.click());
  const save = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(button => button.textContent === "保存"); if (!save) throw new Error("Missing copy Save");
  await act(async () => save.click());
  expect(copy).toHaveBeenCalledTimes(1); expect(document.body.textContent).toContain("Write permission required");
  expect(write).not.toHaveBeenCalled();
});
