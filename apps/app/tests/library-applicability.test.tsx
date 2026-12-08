import "./fixtures/browser-dom";
import { afterEach, expect, spyOn, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ContentApplicabilitySchema, bundledContentDeclaration, contentApplicabilityScopes, matchesContentApplicability, resolveContentApplicability, skillContentApplicability } from "@legalwork/types/content-applicability";
import { createLegalworkServerClient } from "../src/app/lib/legalwork-server";
import { WorkflowsView } from "../src/react-app/domains/settings/pages/workflows-view";
import { createJurisdictionLibraryFixture } from "../src/library-jurisdictions-fixture";
import { hubContentMetadata } from "../src/lexorder/library-file-metadata";
import { localizedBundledContent } from "../src/lexorder/content-catalog-labels";
import { setLocale } from "../src/i18n";
import { StartWorkflowDialog, type StartWorkflowSelection } from "../src/react-app/domains/tasks/start-workflow-dialog";
import { isInstalledCatalogOriginal } from "../src/lexorder/content-catalog";
import { LexorderSkillCatalogEntrySchema, LexorderSkillCatalogSchema } from "@legalwork/types/lexorder-content-catalog";
import { HubDownloadSection } from "../src/react-app/domains/settings/pages/hub-download-section";
import { eigenweltEntitlementsQueryKey } from "../src/react-app/domains/connections/eigenwelt-entitlements";
import { FIRM_HUB_QUERY_KEY } from "../src/react-app/domains/connections/firm-hub";

const cleanups: (() => void | Promise<void>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); setLocale("en"); });
const settle = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); }); };
const clickText = async (label: string) => {
  const element = Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find(button => button.textContent?.trim() === label);
  if (!element) throw new Error(`Missing button: ${label}`);
  await act(async () => element.click()); await settle();
};
const chooseScope = async (label: string) => {
  const trigger = document.querySelector<HTMLButtonElement>('button[aria-label="适用法域"]');
  if (!trigger) throw new Error("Missing shared scope selector");
  await act(async () => trigger.click()); await settle();
  const option = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]')).find(element => element.textContent?.startsWith(label));
  if (!option) throw new Error(`Missing scope option: ${label}`);
  await act(async () => option.focus()); await settle();
  await act(async () => option.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))); await settle();
};

test("scope requires an explicit declaration; language and arbitrary names do not choose a legal system", () => {
  expect(resolveContentApplicability({ tags: ["de", "zh-Hans", "english", "CN Civil"] }).kind).toBe("unspecified");
  expect(resolveContentApplicability({ tags: ["jurisdiction:GB-EAW", "US-FED"] })).toEqual({ kind: "jurisdictions", codes: ["GB-EW", "US-FED"] });
  expect(resolveContentApplicability({ applicability: null, tags: ["jurisdiction:DE"] }).kind).toBe("unspecified");
  expect(resolveContentApplicability({ applicability: { kind: "general", codes: ["DE"] }, tags: ["jurisdiction:DE"] }).kind).toBe("unspecified");
  expect(ContentApplicabilitySchema.safeParse({ kind: "jurisdictions", codes: ["invented"] }).success).toBe(false);
  const mixed = [{ kind: "general", codes: [] }, { kind: "jurisdictions", codes: ["DE", "cn-mainland"] }].map(applicability => resolveContentApplicability({ applicability }));
  expect(contentApplicabilityScopes([...mixed, ...mixed])).toHaveLength(2);
  expect(matchesContentApplicability(mixed, "general")).toBe(true);
  expect(matchesContentApplicability(mixed, "jurisdiction:DE")).toBe(true);
  expect(matchesContentApplicability(mixed, "jurisdiction:GB-EW")).toBe(false);
});

test("unchanged source declarations and localized descriptions do not overwrite personal edits", () => {
  setLocale("zh");
  const original = { contentDigest: "4defd4daa82ec535c55ad045699786e0a2650f9e5e02f5809340308ea03ba2e2" };
  expect(bundledContentDeclaration(original.contentDigest)?.id).toBe("workflow-assistant-due-diligence");
  expect(skillContentApplicability(original).kind).toBe("general");
  expect(localizedBundledContent(original)?.title).toBe("尽职调查");
  expect(localizedBundledContent({ contentDigest: "edited-body" })).toBeUndefined();
  expect(skillContentApplicability({ contentDigest: "edited-body" }).kind).toBe("unspecified");
  expect(skillContentApplicability({ ...original, applicability: null }).kind).toBe("unspecified");
});

test("team scopes read actual prompt and base64 skill payloads rather than summary names", () => {
  expect(hubContentMetadata({ set: { applicability: { kind: "jurisdictions", codes: ["DE"] }, tags: ["topic:contracts"] } })).toEqual({ applicability: { kind: "jurisdictions", codes: ["DE"] }, tags: ["topic:contracts"] });
  const content = "---\nname: english-skill\napplicability:\n  kind: jurisdictions\n  codes: [cn-mainland]\n---\n# Source";
  expect(hubContentMetadata({ files: [{ path: "SKILL.md", contentBase64: Buffer.from(content).toString("base64") }] }).applicability).toEqual({ kind: "jurisdictions", codes: ["cn-mainland"] });
  expect(hubContentMetadata({ files: [{ path: "SKILL.md", contentBase64: "invalid==" }] }).applicability.kind).toBe("unspecified");
});

test("one native scope selector filters only available resources across all tabs and makes no writes", async () => {
  setLocale("zh");
  const fixture = createJurisdictionLibraryFixture();
  const transport = spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    const response = fixture.response(url, init?.method ?? "GET");
    if (!url.pathname.endsWith("/skill-catalog")) return response;
    const catalog = LexorderSkillCatalogSchema.parse(await response.json());
    const original = LexorderSkillCatalogEntrySchema.parse({ name: "reviewed-original", title: "不得重复显示的已装原件", description: "Unchanged source", kind: "workflow", version: "v1", state: "installed", installedName: "workflow-assistant-due-diligence", installedDigest: "v1", contentDigest: "4defd4daa82ec535c55ad045699786e0a2650f9e5e02f5809340308ea03ba2e2", content: "# Source" });
    return Response.json({ ...catalog, items: [...catalog.items, original, { ...original, name: "updated-original", title: "新版尽调原件（合成）", version: "v2", contentDigest: "new-source-version", state: "update-available", applicability: { kind: "general", codes: [] } }] });
  });
  const client = createLegalworkServerClient({ baseUrl: "http://synthetic-library.invalid", token: "synthetic", hostToken: "synthetic-host" });
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const team = { id: "synthetic-team-workflow", kind: "workflow", name: "synthetic-team-workflow", description: "团队可选流程（合成）", version: 1, createdByUserId: "synthetic-author", updatedAt: "2026-12-08" } satisfies import("../src/app/lib/legalwork-server").EigenweltHubItem;
  cache.setQueryData(eigenweltEntitlementsQueryKey(), { entitlements: { features: ["admin_hub"] }, connected: true });
  cache.setQueryData(["eigenwelt-hub", "workflow", "synthetic-library"], [team]);
  cache.setQueryData(["eigenwelt-hub-installs", "synthetic-library"], {});
  cache.setQueryData(FIRM_HUB_QUERY_KEY, { connected: true, items: [{ ...team, installation: "optional", added: false }] });
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  cleanups.push(async () => { await act(async () => root.unmount()); cache.clear(); transport.mockRestore(); host.remove(); });
  await act(async () => root.render(<MemoryRouter><QueryClientProvider client={cache}><WorkflowsView workspaceId="synthetic-library" reviewWorkspaceId="synthetic-library" reviewClient={client} workspaceName="合成资料库" busy={false} canInstallSkillCreator canUseDesktopTools extensions={fixture.store} firmDownloadView={<HubDownloadSection legalworkClient={client} workspaceId="synthetic-library" kind="workflow" />} onOpenLink={() => {}} createSessionAndOpen={() => {}} /></QueryClientProvider></MemoryRouter>));
  await settle(); await settle();
  expect(document.querySelectorAll('button[aria-label="适用法域"]')).toHaveLength(1);
  expect(host.textContent).toContain("尽职调查");
  expect(host.textContent).not.toContain("可选内地工作流（合成）");
  expect(host.querySelectorAll("h3")).toHaveLength(0);
  expect(host.textContent).not.toContain("中文办案工作流（可选）");
  const allRows = host.querySelector('[data-library-rows="workflows"]');
  expect(allRows?.textContent).toContain("尽职调查");
  expect(allRows?.textContent).not.toContain("团队可选流程（合成）");
  expect(allRows?.textContent).not.toContain("新版尽调原件（合成）");
  expect(host.textContent).not.toContain("不得重复显示的已装原件");
  await chooseScope("中国内地");
  expect(host.textContent).toContain("合成：中国内地案件规则演示。");
  expect(host.textContent).not.toContain("可选内地工作流（合成）");
  expect(host.textContent).not.toContain("合成：德国规则演示。");
  expect(host.textContent).not.toContain("尽职调查");
  await clickText("Skills（技能）");
  expect(document.querySelectorAll('button[aria-label="适用法域"]')).toHaveLength(1);
  expect(host.textContent).toContain("synthetic-cn-skill");
  expect(host.textContent).not.toContain("synthetic-de-skill");
  expect(host.textContent).not.toContain("DOCX Redline");
  await chooseScope("德国");
  expect(host.textContent).toContain("synthetic-de-skill");
  expect(host.textContent).not.toContain("可选德国技能（合成）");
  const rows = host.querySelector('[data-library-rows="skills"]');
  expect(rows?.textContent).toContain("synthetic-de-skill");
  expect(rows?.textContent).not.toContain("可选德国技能（合成）");
  expect(rows?.querySelectorAll("h3")).toHaveLength(0);
  expect(host.textContent).not.toContain("中文办案技能（可选）");
  expect(host.textContent).not.toContain("synthetic-cn-skill");
  await clickText("审阅提示词"); await settle();
  expect(document.querySelectorAll('button[aria-label="适用法域"]')).toHaveLength(1);
  expect(host.textContent).toContain("德国合同审阅（合成）");
  expect(host.textContent).not.toContain("内地程序审阅（合成）");
  await clickText("工作流");
  expect(host.textContent).toContain("合成：德国规则演示。");
  await chooseScope("未标注");
  expect(host.textContent).toContain("Synthetic English instructions with no legal declaration.");
  expect(host.textContent).not.toContain("合成：德国规则演示。");
  expect(fixture.writes).toEqual([]);
});

test("the original task workflow picker keeps exact executable identities and retains empty foreign scopes", async () => {
  setLocale("zh");
  const fixture = createJurisdictionLibraryFixture();
  const selections: StartWorkflowSelection[] = [];
  const transport = spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ items: fixture.store.skills() }));
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  cleanups.push(async () => { await act(async () => root.unmount()); cache.clear(); transport.mockRestore(); host.remove(); });
  const workspace = { id: "synthetic-case", name: "合成目标案件", path: "/synthetic/case", preset: "starter", workspaceType: "local", displayNameResolved: "合成目标案件" } satisfies import("../src/react-app/shell/route-workspaces").RouteWorkspace;
  await act(async () => root.render(<QueryClientProvider client={cache}><StartWorkflowDialog mode="workflow" taskTitle="合成任务" onClose={() => {}} workspaces={[workspace]} defaultWorkspaceId={workspace.id} linkedProjectId={workspace.id} baseUrl="http://synthetic-workflow.invalid" token="synthetic" busy={false} onStart={selection => selections.push(selection)} /></QueryClientProvider>));
  await settle(); await settle();
  const trigger = document.querySelector<HTMLButtonElement>('button[aria-label="适用法域"]');
  if (!trigger) throw new Error("Missing installed-workflow scope filter");
  await act(async () => trigger.click()); await settle();
  expect(Array.from(document.querySelectorAll('[role="option"]')).some(option => option.textContent?.trim() === "法国 (0)")).toBe(true);
  await act(async () => trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))); await settle();
  expect(selections).toHaveLength(0);
  await chooseScope("德国");
  expect(document.body.textContent).toContain("合成：德国规则演示。");
  await clickText("开始");
  expect(selections.map(selection => ({ workspaceId: selection.workspace.id, workflowName: selection.workflowName }))).toEqual([{ workspaceId: "synthetic-case", workflowName: "workflow-synthetic-de" }]);
  expect(fixture.writes).toEqual([]);
});

test("catalog deduplication requires the same installed source and fingerprint, preserving updates and edited versions", () => {
  const source = LexorderSkillCatalogEntrySchema.parse({ name: "original", title: "Same readable title", kind: "workflow", description: "Source", version: "v1", state: "installed", installedName: "exact-installed-id", installedDigest: "v1", content: "# Source", contentDigest: "reviewed-original" });
  const installed = [{ name: "exact-installed-id", contentDigest: "reviewed-original" }];
  expect(isInstalledCatalogOriginal(source, installed)).toBe(true);
  expect(isInstalledCatalogOriginal({ ...source, contentDigest: "new-source-version", state: "update-available" }, installed)).toBe(false);
  expect(isInstalledCatalogOriginal({ ...source, state: "modified" }, installed)).toBe(false);
  expect(isInstalledCatalogOriginal(source, [{ name: "exact-installed-id", contentDigest: "edited-body" }])).toBe(false);
  expect(isInstalledCatalogOriginal(source, [{ name: "same-title-other-source", contentDigest: "reviewed-original" }])).toBe(false);
});
