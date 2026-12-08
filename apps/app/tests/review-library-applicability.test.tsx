import "./fixtures/browser-dom";
import { afterAll, afterEach, expect, spyOn, test } from "bun:test";
import { ReviewLibraryEntrySchema, SavedReviewSchema, type ReviewLibraryEntry } from "@legalwork/types/reviews";
const { act, useState, useContext, useEffect } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { currentLocale, setLocale, t } = await import("../src/i18n");
const previousLocale = currentLocale();
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { ReviewPromptLibrary } = await import("../src/react-app/domains/reviews/review-prompt-library");
const { ReviewLibraryDialog } = await import("../src/react-app/domains/reviews/review-library-picker");
const { ReviewLibraryEditor } = await import("../src/react-app/domains/reviews/review-library-editor");
const { ContentLibraryApplicabilityProvider, LibraryApplicabilityControl } = await import("../src/lexorder/library-applicability-context");
const { IntegrationLibraryLayoutContext, IntegrationLibrarySearchContext } = await import("../src/react-app/domains/settings/pages/integration-library");
const { matchesContentApplicability, resolveContentApplicability } = await import("@legalwork/types/content-applicability");
const settle = () => new Promise(resolve => setTimeout(resolve, 25));
const cleanup: (() => Promise<void>)[] = [];
afterEach(async () => { for (const fn of cleanup.splice(0).reverse()) await fn(); });
afterAll(() => { setLocale(previousLocale); });

const personalId = "1c1061ec-dd49-4ea6-9e03-941831f85bd5";
const mixedId = "2c1061ec-dd49-4ea6-9e03-941831f85bd5";
const installedId = "3c1061ec-dd49-4ea6-9e03-941831f85bd5";
function fixtures(): ReviewLibraryEntry[] {
  const base = { version: 1, kind: "set", language: "en", updatedAt: 0, columns: [{ key: "q", label: "Synthetic shared question", question: "What does this synthetic document say?", kind: "text" }] };
  return [
    ReviewLibraryEntrySchema.parse({ ...base, id: "builtin-general", name: "English document NDA", source: "builtin", tags: ["nda"], applicability: { kind: "general", codes: [] }, applicabilityStatement: "Document extraction only." }),
    ReviewLibraryEntrySchema.parse({ ...base, id: personalId, name: "German personal unmarked", source: "personal", language: "de", tags: [] }),
    ReviewLibraryEntrySchema.parse({ ...base, id: mixedId, name: "Synthetic two-region set", source: "personal", language: "de", tags: ["employment"], applicability: { kind: "jurisdictions", codes: ["DE", "cn-mainland"] }, applicabilityStatement: "Synthetic author declaration only." }),
    ReviewLibraryEntrySchema.parse({ ...base, id: "bundled-lexorder:equity-transfer@1.0.0", name: "合成股权草稿原件", source: "bundled", tags: ["zh-Hans", "cn-mainland", "topic:equity-transfer"], applicability: { kind: "jurisdictions", codes: ["cn-mainland"] }, applicabilityStatement: "合成测试来源声明；草稿，未完成适用审核。", bundledPack: { id: "equity-transfer", version: "1.0.0", status: "draft", contentLanguage: "zh-Hans" } }),
  ];
}
function button(text: string, parent: ParentNode = document) {
  const element = [...parent.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent?.trim() === text);
  if (!element) throw new Error("Missing button: " + text);
  return element;
}
async function click(text: string, parent?: ParentNode) { await act(async () => { button(text, parent).focus(); button(text, parent).click(); await settle(); }); }
async function select(label: string, text: string) {
  const trigger = document.querySelector<HTMLElement>(`[role="combobox"][aria-label="${label}"]`);
  if (!trigger) throw new Error("Missing select: " + label);
  await act(async () => { trigger.click(); await settle(); });
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(node => node.textContent?.trim() === text);
  if (!option) throw new Error("Missing option: " + text + " in " + [...document.querySelectorAll('[role="option"]')].map(node => node.textContent).join(" | "));
  await act(async () => { option.focus(); await settle(); });
  await act(async () => { option.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); await settle(); });
}
async function input(label: string, value: string) {
  const element = document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
  if (!element) throw new Error("Missing input: " + label);
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(element, value); element.dispatchEvent(new Event("input", { bubbles: true })); await settle(); });
}
function rowNames() { return [...document.querySelectorAll("tbody tr")].map(row => row.textContent); }
async function setup(mode: "library" | "picker" | "editor" | "team" = "library", failInstall = false) {
  setLocale("zh");
  let entries = fixtures(); let installed = false;
  const teamEntries = [
    ReviewLibraryEntrySchema.parse({ ...fixtures()[2], id: "firm:installed-team", hubItemId: "installed-team", name: "Synthetic installed German team set", source: "firm", applicability: { kind: "jurisdictions", codes: ["DE"] }, tags: ["topic:team-de-contract"] }),
    ReviewLibraryEntrySchema.parse({ ...fixtures()[3], id: "optional-team", name: "Synthetic optional mainland team set", source: "firm", bundledPack: undefined, tags: ["topic:team-cn-procedure"] }),
  ];
  if (mode === "team") entries.push(teamEntries[0]);
  const client = createLegalworkServerClient({ baseUrl: "http://synthetic-review.invalid", hostToken: "synthetic-owner" });
  const library = spyOn(client, "reviewLibrary").mockImplementation(async () => ({ entries: structuredClone(entries) }));
  const lexorder = spyOn(client, "lexorder").mockImplementation(async (path, options) => {
    if (path.endsWith("/review-packs/import")) {
      expect(options?.body).toEqual({ packId: "equity-transfer" });
      if (failInstall) throw new Error("Synthetic installation denied");
      installed = true;
      entries.push(ReviewLibraryEntrySchema.parse({ ...fixtures()[3], id: installedId, source: "personal", version: 3, name: "已添加合成个人副本", bundledPack: undefined, columns: fixtures()[3].columns.map(column => ({ ...column, libraryId: installedId, libraryVersion: 3, libraryColumnKey: column.key })) }));
    } else if (path.endsWith("/review-packs/equity-transfer")) return { id: "equity-transfer", title: "合成股权草稿原件", description: "Synthetic original", version: "1.0.0", status: "draft", jurisdiction: "cn-mainland", jurisdictionVersion: "1.0.0", language: "zh-Hans", columns: Array.from({ length: 7 }, (_, index) => ({ key: `question-${index}`, title: "Synthetic question", question: "What does the synthetic document record?", options: ["未找到", "不适用", "不明确"], citations: [{ law: "Synthetic law", article: "1", url: "https://example.invalid/synthetic", retrievedDate: "2026-12-08" }] })), reviewHistory: [{ date: "2026-12-08", status: "draft", notes: "Synthetic fixture only" }] };
    else if (!path.endsWith("/review-packs")) throw new Error("Synthetic legal context unavailable");
    return { packs: [{ id: "equity-transfer", title: "合成股权草稿原件", version: "1.0.0", status: "draft", state: installed ? "installed" : "removed", installedVersion: installed ? "1.0.0" : null, installedLibraryId: installed ? installedId : null }] };
  });
  const edit = spyOn(client, "editReview").mockResolvedValue(SavedReviewSchema.parse({ id: personalId, name: "Synthetic review", revision: 1, createdAt: 0, updatedAt: 0, settings: { mode: "llm", jev: null, llm: null }, columns: [], documents: [], cells: [], runId: null, status: "draft" }));
  const remove = spyOn(client, "removeReviewLibrary").mockImplementation(async (_workspaceId, id) => { entries = entries.filter(entry => entry.id !== id); return { ok: true }; });
  const save = spyOn(client, "saveReviewLibrary").mockImplementation(async (_workspaceId, value) => ReviewLibraryEntrySchema.parse({ ...value, id: mixedId, version: 2, source: "personal", updatedAt: 1 }));
  const review = SavedReviewSchema.parse({ id: personalId, name: "Synthetic review", revision: 0, createdAt: 0, updatedAt: 0, settings: { mode: "llm", jev: null, llm: null }, columns: [], documents: [], cells: [], runId: null, status: "draft" });
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const teamSummaries = teamEntries.map(entry => ({ id: entry.hubItemId ?? entry.id, name: entry.name, description: entry.description, tags: entry.tags, applicability: resolveContentApplicability(entry) }));
  function TeamCatalog() {
    const context = useContext(IntegrationLibrarySearchContext);
    useEffect(() => { context.onReviewCatalogItems?.(teamSummaries); }, [context.onReviewCatalogItems]);
    return <div>{teamEntries.filter(entry => matchesContentApplicability(entry.applicability ?? { kind: "unspecified", codes: [] }, context.applicabilityFilter ?? "all")
      ).map(entry => <p key={entry.id}>{entry.name}</p>)}</div>;
  }
  function Harness() {
    const [open, setOpen] = useState(false);
    return <QueryClientProvider client={cache}><ContentLibraryApplicabilityProvider><LibraryApplicabilityControl />
      {mode === "editor" ? <ReviewLibraryEditor client={client} workspaceId="synthetic" entry={fixtures()[2]} onClose={() => {}} /> : mode === "team" ? <IntegrationLibraryLayoutContext.Provider value={{ actions: null, search: null, source: "all" }}><ReviewPromptLibrary client={client} workspaceId="synthetic" teamLibrary={<TeamCatalog />} /></IntegrationLibraryLayoutContext.Provider> : <ReviewPromptLibrary client={client} workspaceId="synthetic" />}
      {mode === "picker" && <><button onClick={() => setOpen(true)}>打开合成选列</button>{open && <ReviewLibraryDialog client={client} workspaceId="synthetic" review={review} onClose={() => setOpen(false)} />}</>}
    </ContentLibraryApplicabilityProvider></QueryClientProvider>;
  }
  await act(async () => { root.render(<Harness />); await settle(); });
  await act(async () => { await settle(); });
  cleanup.push(async () => { await act(async () => { root.unmount(); await settle(); }); cache.clear(); for (const mock of [library, lexorder, edit, remove, save]) mock.mockRestore(); host.remove(); });
  return { library, lexorder, edit, remove, save, cache };
}

test("one shared jurisdiction selector keeps the native flat list and search in both views without treating language as law", async () => {
  const api = await setup();
  expect(document.querySelectorAll('[role="combobox"][aria-label="适用法域"]')).toHaveLength(1);
  expect(rowNames()).toHaveLength(3);
  expect(document.querySelectorAll("table")).toHaveLength(1);
  expect(document.querySelector("table")?.textContent).toContain("English document NDA");
  expect(document.querySelector("table")?.textContent).toContain("German personal unmarked");
  expect(document.querySelector("table")?.textContent).not.toContain("合成股权草稿原件");
  await input("搜索列和列集…", "合成股权草稿原件");
  expect(rowNames()).toHaveLength(0);
  await select("适用法域", "中国内地 (0)");
  await input("搜索列和列集…", "");
  expect([...document.querySelectorAll("h1,h2,h3")].some(node => /中文.*(?:可选|问题集|导入)/u.test(node.textContent ?? ""))).toBe(false);
  await select("适用法域", "中国内地 (1)");
  expect(rowNames()).toHaveLength(1);
  expect(rowNames().join()).not.toContain("合成股权草稿原件");
  expect(rowNames().join()).not.toContain("English document NDA");
  expect(document.querySelector('[role="combobox"][aria-label="全部业务分类"]')).toBeNull();
  const promptsTab = [...document.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent?.startsWith("所有提示词"));
  expect(promptsTab).toBeDefined();
  await act(async () => { promptsTab?.click(); await settle(); });
  expect(rowNames()).toHaveLength(1);
  expect(rowNames().join()).not.toContain("随包原件（只读）");
  expect(document.querySelectorAll("table")).toHaveLength(1);
  await input("搜索列和列集…", "missing synthetic term");
  expect(rowNames()).toHaveLength(0);
  await input("搜索列和列集…", "");
  expect(rowNames()).toHaveLength(1);
  expect(api.lexorder.mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(0);
  expect(api.edit).not.toHaveBeenCalled();
});

test("unmarked personal items remain discoverable and a shared prompt retains both declared jurisdictions", async () => {
  await setup();
  await select("适用法域", "未标注 (1)");
  expect(rowNames()).toHaveLength(1);
  expect(rowNames()[0]).toContain("German personal unmarked");
  await select("适用法域", "德国 (1)");
  expect(rowNames()).toHaveLength(1);
  expect(rowNames()[0]).toContain("德国");
  expect(rowNames()[0]).toContain("中国内地");
  expect(rowNames()[0]).not.toContain("English document NDA");
  const promptsTab = [...document.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent?.startsWith("所有提示词"));
  await act(async () => { promptsTab?.click(); await settle(); });
  expect(rowNames()).toHaveLength(1);
  expect(rowNames()[0]).toContain("德国");
  expect(rowNames()[0]).toContain("中国内地");
  await select("适用法域", "全部 (2)");
  expect(rowNames()).toHaveLength(2);
});

test("cancelled deletion writes nothing and a deleted personal entry stays removed after filtering and refresh", async () => {
  const api = await setup();
  const openActions = async () => {
    const row = [...document.querySelectorAll<HTMLTableRowElement>("tbody tr")].find(item => item.textContent?.includes("German personal unmarked"));
    const trigger = row?.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]');
    if (!trigger) throw new Error("Missing personal row actions");
    await act(async () => { trigger.click(); await settle(); });
    const item = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(node => node.textContent?.trim() === t("review.delete_set"));
    if (!item) throw new Error("Missing delete action");
    await act(async () => { item.click(); await settle(); });
  };
  await openActions();
  await click(t("review.cancel"), document.querySelector('[role="dialog"]') ?? document);
  expect(api.remove).not.toHaveBeenCalled();
  await openActions();
  await click(t("review.remove"), document.querySelector('[role="dialog"]') ?? document);
  expect(api.remove).toHaveBeenCalledWith("synthetic", personalId);
  expect(rowNames().join()).not.toContain("German personal unmarked");
  await select("适用法域", "中国内地 (1)");
  await select("适用法域", "全部 (2)");
  await act(async () => { await api.cache.invalidateQueries({ queryKey: ["review-library"] }); await settle(); });
  expect(rowNames().join()).not.toContain("German personal unmarked");
  expect(rowNames().join()).not.toContain("合成股权草稿原件");
  expect(api.lexorder.mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(0);
});

test("the picker shows only available sets, then installs one original and uses its returned personal ID/version", async () => {
  const api = await setup("picker");
  await select("适用法域", "中国内地 (1)");
  await click("打开合成选列");
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
  if (!dialog) throw new Error("Missing review picker");
  expect(dialog.textContent).not.toContain("English document NDA");
  expect(dialog.textContent).not.toContain("合成股权草稿原件");
  await click("随包目录", dialog);
  const discovery = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].at(-1);
  const original = [...(discovery?.querySelectorAll<HTMLButtonElement>("button") ?? [])].find(node => node.textContent?.startsWith("合成股权草稿原件"));
  if (!original) throw new Error("Missing bundled original discovery row");
  await act(async () => { original.click(); await settle(); });
  const preview = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].at(-1);
  expect(preview?.textContent).toContain("草稿");
  expect(api.edit).not.toHaveBeenCalled();
  await click("重新添加此项", preview);
  expect(api.edit).not.toHaveBeenCalled();
  expect(dialog.textContent).toContain("已添加合成个人副本");
  await click("添加列集", dialog);
  expect(api.edit).toHaveBeenCalledTimes(1);
  expect(api.edit.mock.calls[0]?.[2].columns?.[0]).toMatchObject({ libraryId: installedId, libraryVersion: 3, libraryColumnKey: "q" });
  expect(api.edit.mock.calls[0]?.[2].columns?.[0].applicability).toEqual([{ kind: "jurisdictions", codes: ["cn-mainland"] }]);
  expect(api.lexorder.mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(1);
});

test("All prompts copies the combined source scopes while retaining the original column reference", async () => {
  const api = await setup("picker");
  await select("适用法域", "中国内地 (1)");
  await click("打开合成选列");
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
  if (!dialog) throw new Error("Missing review picker");
  await click("所有提示词", dialog);
  const choice = [...dialog.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent?.startsWith("Synthetic shared question") && node.textContent.includes("德国"));
  if (!choice) throw new Error("Missing combined prompt source");
  await act(async () => { choice.click(); await settle(); });
  await click("添加列", dialog);
  expect(api.edit.mock.calls[0]?.[2].columns?.[0]).toMatchObject({ libraryId: personalId, libraryVersion: 1, libraryColumnKey: "q",
    applicability: [{ kind: "unspecified", codes: [] }, { kind: "jurisdictions", codes: ["DE", "cn-mainland"] }] });
  expect(api.lexorder.mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(0);
});

test("failed explicit installation stays visible in the original preview and leaves the review unchanged", async () => {
  const api = await setup("picker", true);
  await click("打开合成选列");
  const picker = document.querySelector<HTMLElement>('[role="dialog"]');
  if (!picker) throw new Error("Missing review picker");
  await click("随包目录", picker);
  const discovery = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].at(-1);
  const original = [...(discovery?.querySelectorAll<HTMLButtonElement>("button") ?? [])].find(node => node.textContent?.startsWith("合成股权草稿原件"));
  if (!original) throw new Error("Missing original discovery row");
  await act(async () => { original.click(); await settle(); });
  const preview = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].at(-1);
  if (!preview) throw new Error("Missing original preview");
  await click("重新添加此项", preview);
  expect(preview.querySelector('[role="alert"]')?.textContent).toContain("Synthetic installation denied");
  expect(api.edit).not.toHaveBeenCalled();
  expect(rowNames()).toHaveLength(3);
  expect(button("关闭", preview).disabled).toBe(false);
});

test("editing a mixed-scope personal set preserves the author declaration without approving or replacing contents", async () => {
  const api = await setup("editor");
  await click("说明和标签（可选）");
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
  expect(dialog?.textContent).toContain("分类依据作者或来源声明");
  expect(dialog?.querySelectorAll('[role="checkbox"][aria-checked="true"]')).toHaveLength(2);
  await click("保存更改", dialog ?? document);
  expect(api.save).toHaveBeenCalledTimes(1);
  expect(api.save.mock.calls[0]?.[1]).toMatchObject({ id: mixedId, applicability: { kind: "jurisdictions", codes: ["DE", "cn-mainland"] }, applicabilityStatement: "Synthetic author declaration only." });
});

test("the available team set counts once and unclaimed team resources stay in discovery", async () => {
  await setup("team");
  await select("适用法域", "全部 (4)");
  await select("适用法域", "德国 (2)");
  expect(document.body.textContent).toContain("Synthetic installed German team set");
  expect(document.body.textContent).not.toContain("Synthetic optional mainland team set");
  expect(rowNames()).toHaveLength(2);
  await select("适用法域", "中国内地 (1)");
  expect(rowNames()).toHaveLength(1);
  expect(document.body.textContent).not.toContain("Synthetic optional mainland team set");
  const promptsTab = [...document.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent?.startsWith("所有提示词"));
  await act(async () => { promptsTab?.click(); await settle(); });
  expect(rowNames().join()).not.toContain("Synthetic optional mainland team set");
});
