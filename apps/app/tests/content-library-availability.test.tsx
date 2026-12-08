import "./fixtures/browser-dom";
import { expect, spyOn, test } from "bun:test";
const { act, useState } = await import("react");
const { createRoot } = await import("react-dom/client");
const { MemoryRouter } = await import("react-router-dom");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureBundledWorkflows, BUNDLED_WORKFLOW_NAMES } from "../../server/src/bundled-workflows";
import { listSkillsInDir } from "../../server/src/skills";
import { globalSkillsDir } from "../../server/src/workspace-files";
import { installLexorderSkill, listLexorderSkillCatalog } from "../../server/src/lexorder/skills-install";
import { LexorderSkillInstallSchema } from "@legalwork/types/lexorder-content-catalog";
import type { ServerConfig, WorkspaceInfo } from "../../server/src/types";
import { closeCloudPluginConfig } from "../../server/src/cloud-plugins";
import { closeRuntimeOpencodeConfig } from "../../server/src/runtime-opencode-config-store";
import { closeEigenweltConnectionForTests } from "../../server/src/eigenwelt-connection-store";
import { resetOrgPolicyRuntimeForTests } from "../../server/src/org-policy";
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { createJurisdictionLibraryFixture } = await import("../src/library-jurisdictions-fixture");
const { WorkflowsView } = await import("../src/react-app/domains/settings/pages/workflows-view");
const { StartWorkflowDialog } = await import("../src/react-app/domains/tasks/start-workflow-dialog");
import type { StartWorkflowPickerState } from "../src/react-app/domains/tasks/start-workflow-dialog";
import { setLocale } from "../src/i18n";

const settle = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)); }); };
const findButton = (text: string, parent: ParentNode = document) => {
  const button = [...parent.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent?.trim() === text);
  if (!button) throw new Error(`Missing button: ${text}`);
  return button;
};
async function waitFor(condition: () => boolean) { for (let attempt = 0; attempt < 50 && !condition(); attempt++) await settle(); expect(condition()).toBe(true); }
async function click(button: HTMLElement) { await act(async () => button.click()); await settle(); }
async function enter(input: HTMLInputElement, value: string) {
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); });
  await settle();
}
async function discover(title = "生成事实时间线") {
  await click(findButton("添加"));
  const item = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(item => item.textContent?.trim() === "随包目录");
  if (!item) throw new Error("Missing bundled catalog menu action");
  await click(item);
  const dialog = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].at(-1);
  if (!dialog) throw new Error("Missing discovery dialog");
  await waitFor(() => Boolean(dialog.textContent?.includes(title)));
  return dialog;
}

test("real server seeds keep the library and task picker aligned through discovery cancellation and a single install", async () => {
  setLocale("zh");
  const temporary = await mkdtemp(join(tmpdir(), "lexorder-library-availability-"));
  const environment = Object.fromEntries(["LEGALWORK_RUNTIME_DB", "XDG_CONFIG_HOME", "LEGALWORK_DATA_DIR"].map(key => [key, process.env[key]]));
  process.env.LEGALWORK_RUNTIME_DB = join(temporary, "runtime.sqlite"); process.env.XDG_CONFIG_HOME = join(temporary, "config"); process.env.LEGALWORK_DATA_DIR = join(temporary, "data");
  const workspace: WorkspaceInfo = { id: "synthetic-seed-library", name: "Synthetic seed library", path: join(temporary, "case"), preset: "starter", workspaceType: "local" };
  const config: ServerConfig = { host: "127.0.0.1", port: 0, token: "synthetic", hostToken: "synthetic-host", configPath: join(temporary, "server.json"), approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [workspace], authorizedRoots: [temporary], readOnly: false, startedAt: 0, tokenSource: "cli", hostTokenSource: "cli", logFormat: "pretty", logRequests: false };
  await mkdir(join(workspace.path, ".git"), { recursive: true });
  await ensureBundledWorkflows();
  let native = await listSkillsInDir(globalSkillsDir(), "global");
  const seedNames = native.map(item => item.name).sort();
  expect(seedNames).toEqual([...BUNDLED_WORKFLOW_NAMES].sort());
  expect(seedNames).toHaveLength(4);
  const catalogReads: string[] = [];
  const writes: string[] = [];
  const transport = spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    if (url.pathname.endsWith("/skill-catalog")) { catalogReads.push(url.pathname); return Response.json(await listLexorderSkillCatalog(config, workspace, "project")); }
    if (url.pathname.endsWith("/install")) {
      const name = decodeURIComponent(url.pathname.split("/").at(-2) ?? "");
      const parsed = LexorderSkillInstallSchema.parse(JSON.parse(String(init?.body)));
      writes.push(name);
      return Response.json(await installLexorderSkill(config, workspace, name, parsed));
    }
    if (url.pathname.endsWith("/skills")) return Response.json({ items: native });
    return Response.json({ items: [] });
  });
  const fixture = createJurisdictionLibraryFixture();
  const client = createLegalworkServerClient({ baseUrl: "http://synthetic-seeded-library.invalid", token: "synthetic" });
  let rerender = () => {};
  const extensions = { ...fixture.store, skills: () => native, refreshSkills: async () => { native = [...await listSkillsInDir(globalSkillsDir(), "global"), ...await listSkillsInDir(join(workspace.path, ".opencode", "skills"), "project")]; rerender(); } };
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const seedPicker: StartWorkflowPickerState = { workspaceId: workspace.id, workflowName: "workflow-assistant-due-diligence", applicabilityFilter: "all" };
  let startedWorkflow: string | null = null;
  let openPicker = () => {};
  function Harness() {
    const [, refresh] = useState(0); rerender = () => refresh(value => value + 1);
    const [picker, setPicker] = useState(false); openPicker = () => setPicker(true);
    return <MemoryRouter><QueryClientProvider client={cache}><WorkflowsView workspaceId={workspace.id} reviewWorkspaceId={workspace.id} reviewClient={client} workspaceName="Synthetic" busy={false} canInstallSkillCreator canUseDesktopTools={false} extensions={extensions} onOpenLink={() => {}} createSessionAndOpen={() => {}} />
      <StartWorkflowDialog mode={picker ? "workflow" : null} taskTitle="Synthetic task" onClose={() => setPicker(false)} workspaces={[workspace]} defaultWorkspaceId={workspace.id} baseUrl={client.baseUrl} token="synthetic" busy={false} initialSelection={seedPicker} onStart={selection => { startedWorkflow = selection.workflowName; }} />
    </QueryClientProvider></MemoryRouter>;
  }
  try {
    await act(async () => root.render(<Harness />)); await settle(); await settle();
    const rowNames = () => [...host.querySelectorAll('[data-library-rows="workflows"] button[aria-pressed]')].map(button => button.textContent);
    expect(rowNames()).toHaveLength(seedNames.length);
    for (const title of ["尽职调查", "整理知识库", "设置账单模板", "整理工时建议"])
      expect(rowNames().some(text => text?.includes(title))).toBe(true);
    expect(catalogReads).toHaveLength(0);
    const search = host.querySelector<HTMLInputElement>('input[type="search"]'); if (!search) throw new Error("Missing workflow search");
    await enter(search, "时间线"); expect(rowNames()).toHaveLength(0);
    await enter(search, "核引"); expect(rowNames()).toHaveLength(0);
    await enter(search, "立案准备"); expect(rowNames()).toHaveLength(0);
    const originalSearch = search.value;
    const discovery = await discover();
    expect(discovery.textContent).toContain("生成事实时间线");
    await click(findButton("关闭", discovery));
    expect(search.value).toBe(originalSearch);
    expect(document.activeElement).toBe(findButton("添加"));
    expect(writes).toEqual([]);
    await enter(search, "");
    expect(rowNames()).toHaveLength(seedNames.length);
    await act(async () => openPicker()); await settle();
    const seededPicker = document.querySelector<HTMLElement>('[role="dialog"]');
    if (!seededPicker) throw new Error("Missing actual seeded workflow picker");
    const selectedTitle = () => seededPicker.querySelector('[aria-label="要运行的工作流"] [data-slot="select-value"]')?.textContent;
    await waitFor(() => selectedTitle() === "尽职调查");
    expect(selectedTitle()).toBe("尽职调查");
    expect(seededPicker.textContent).toContain("按本案尽调范围筛选和审阅资料，使用附带或律所提供的模板，生成有来源支持的报告。");
    const pickerScope = document.querySelector<HTMLElement>('[role="dialog"] button[aria-label="适用法域"]'); if (!pickerScope) throw new Error("Missing picker scope");
    await click(pickerScope);
    expect([...document.querySelectorAll('[role="option"]')].some(item => item.textContent?.trim() === `全部 (${seedNames.length})`)).toBe(true);
    await act(async () => pickerScope.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))); await settle();
    await click(findButton("开始", seededPicker));
    expect(startedWorkflow).toBe("workflow-assistant-due-diligence");
    await click(findButton("取消", document.querySelector('[role="dialog"]') ?? document));
    const catalog = await discover();
    const chronology = [...catalog.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent?.startsWith("生成事实时间线")); if (!chronology) throw new Error("Missing chronology original");
    await click(chronology);
    const preview = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].at(-1); if (!preview) throw new Error("Missing original preview");
    await click(findButton("选装", preview));
    await waitFor(() => Boolean(preview.textContent?.includes("已选装")));
    expect(writes).toEqual(["workflow-cn-chronology"]);
    await click(findButton("关闭", preview)); await click(findButton("关闭", catalog));
    expect(rowNames()).toHaveLength(seedNames.length + 1);
    const installed = native.find(item => !seedNames.includes(item.name)); if (!installed) throw new Error("Missing installed execution identity");
    expect(installed.title).toBe("生成事实时间线");
    expect(native.some(item => item.name.includes("cite-check"))).toBe(false);
    await act(async () => openPicker()); await settle();
    await cache.invalidateQueries({ queryKey: ["intake-workflow-library"] }); await settle();
    const scope = document.querySelector<HTMLElement>('[role="dialog"] button[aria-label="适用法域"]'); if (!scope) throw new Error("Missing refreshed picker scope");
    await click(scope);
    expect([...document.querySelectorAll('[role="option"]')].some(item => item.textContent?.trim() === `全部 (${seedNames.length + 1})`)).toBe(true);
    await act(async () => scope.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))); await settle();
    await click(findButton("取消", document.querySelector('[role="dialog"]') ?? document));
    await click(findButton("Skills（技能）"));
    const skillOriginal = (await listLexorderSkillCatalog(config, workspace, "project")).items.find(item => item.name === "cn-civil-deadlines");
    if (!skillOriginal) throw new Error("Missing bundled skill");
    const skillSearch = host.querySelector<HTMLInputElement>('input[type="search"]'); if (!skillSearch) throw new Error("Missing skill search");
    await enter(skillSearch, skillOriginal.title);
    expect(host.querySelectorAll('[data-library-rows="skills"] button[aria-haspopup="dialog"]')).toHaveLength(0);
    const skillDiscovery = await discover(skillOriginal.title);
    const skillRow = [...skillDiscovery.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent?.startsWith(skillOriginal.title));
    if (!skillRow) throw new Error("Missing explicit skill discovery row");
    await click(skillRow);
    const skillPreview = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].at(-1); if (!skillPreview) throw new Error("Missing skill preview");
    await click(findButton("选装", skillPreview));
    await waitFor(() => Boolean(skillPreview.textContent?.includes("已选装")));
    await click(findButton("关闭", skillPreview)); await click(findButton("关闭", skillDiscovery));
    expect(writes).toEqual(["workflow-cn-chronology", "cn-civil-deadlines"]);
    expect(host.querySelectorAll('[data-library-rows="skills"] button[aria-haspopup="dialog"]')).toHaveLength(1);
  } finally {
    await act(async () => root.unmount()); cache.clear(); transport.mockRestore(); host.remove(); setLocale("en");
    await Promise.all([closeCloudPluginConfig(config), closeRuntimeOpencodeConfig(config), closeEigenweltConnectionForTests(config), resetOrgPolicyRuntimeForTests(config)]);
    Bun.gc(true);
    for (const [key, value] of Object.entries(environment)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
    await rm(temporary, { recursive: true, force: true, maxRetries: 3, retryDelay: 30 });
  }
});
