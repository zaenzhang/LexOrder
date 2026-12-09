import "./fixtures/browser-dom";
import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import type { ReactNode } from "react";
import { ChronologyEventSchema, type ChronologyView } from "@legalwork/types/lexorder-chronology";

// React DOM must initialize after the browser globals for native input/change handling.
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { TooltipProvider } = await import("../src/components/ui/tooltip");
const { setLocale } = await import("../src/i18n");
const { cc } = await import("../src/lexorder/chronology/copy");
const { ChronologyFilePicker } = await import("../src/lexorder/chronology/chronology-file-picker");
const { TauriChronology } = await import("../src/lexorder/chronology/tauri/chronology-workbench");

const cleanups: (() => void | Promise<void>)[] = [];
beforeEach(() => setLocale("zh"));
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
const client = createLegalworkServerClient({ baseUrl: "https://synthetic.invalid", token: "hidden-portals" });
const materialPath = "材料/合成.txt", sha256 = "b".repeat(64), quotation = "2026年10月16日双方讨论合成交付计划。";
function savedView(): ChronologyView {
  const event = ChronologyEventSchema.parse({
    id: "a".repeat(64), date: { precision: "day", start: "2026-10-16", end: null, text: "2026年10月16日" },
    event: "合成人物讨论交付计划，尚待核对。", decision: "pending", note: "", generatedByAi: false,
    extractedAt: "2026-12-08T09:00:00Z", reviewedAt: null,
    source: { path: materialPath, sha256, page: null, section: 1, sectionLabel: "", paragraph: 1,
      start: 0, end: quotation.length, quote: quotation, extraction: "native", complete: true },
  });
  return { record: { version: 1, revision: 1, status: "draft", updatedAt: event.extractedAt, documents: [], events: [event] },
    sources: [{ path: materialPath, currentSha256: sha256 }], exports: [] };
}
const failOperation = async () => { throw new Error("This lifecycle test must not write business data"); };
function workbench(view: ChronologyView, active: boolean) {
  return <TauriChronology scope={{ client, workspaceId: "synthetic-case" }} view={view} active={active} busy={false} extracting={false}
    notice={null} error={null} onRefresh={() => {}} onStop={() => {}} onExtract={failOperation} onCreate={failOperation}
    onStructure={failOperation} onExport={failOperation} onOpenExport={failOperation} onOpenFile={() => {}} onReview={failOperation} />;
}
const settle = () => new Promise(resolve => setTimeout(resolve, 35));
async function mount(content: (active: boolean) => ReactNode, initiallyActive = true) {
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host), cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const render = async (active: boolean) => act(async () => {
    root.render(<QueryClientProvider client={cache}><TooltipProvider><button id="other-tool">另一工具</button>{content(active)}</TooltipProvider></QueryClientProvider>);
    await settle();
  });
  cleanups.push(async () => { await act(async () => { root.unmount(); await settle(); }); cache.clear(); host.remove(); });
  await render(initiallyActive);
  return { render, cache, host };
}
function required<T extends Element>(element: T | null | undefined, label: string): T {
  if (!element) throw new Error("Missing synthetic control: " + label);
  return element;
}
async function click(label: string, parent: ParentNode = document) {
  const button = [...parent.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent?.trim() === label && !button.closest("[hidden]"));
  await act(async () => { required(button, label).click(); await settle(); });
}
async function fill(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")?.set;
  if (!setter) throw new Error("Missing native input setter");
  await act(async () => { setter.call(element, value); element.dispatchEvent(new Event("input", { bubbles: true })); await settle(); });
}
function openDialog(title: string) {
  return required([...document.querySelectorAll<HTMLElement>('[data-slot="dialog-content"][data-open]')]
    .find(dialog => dialog.querySelector('[data-slot="dialog-title"]')?.textContent?.trim() === title), title);
}
function textField(parent: ParentNode, label: string) {
  return required([...parent.querySelectorAll("label")].find(element => element.textContent?.trim() === label)?.querySelector<HTMLTextAreaElement>("textarea"), label);
}
async function hiddenEscape() {
  const outside = required(document.getElementById("other-tool"), "other tool");
  await act(async () => { outside.focus(); outside.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true })); await settle(); });
  expect(document.activeElement === outside).toBe(true);
  expect(document.querySelectorAll('[data-slot="sheet-content"][data-open],[data-slot="dialog-content"][data-open]').length).toBe(0);
}
async function escape() {
  await act(async () => { document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true })); await settle(); });
}
function syntheticMaterials() {
  const requests: string[] = [];
  const mock = spyOn(globalThis, "fetch").mockImplementation(async input => {
    const url = new URL(String(input)); requests.push(url.pathname + url.search);
    if (url.pathname === "/workspace/synthetic-case/files/list") return Response.json({ path: url.searchParams.get("path") ?? "", entries: [
      { kind: "dir", path: "材料", name: "材料" }, { kind: "file", path: materialPath, name: "合成.txt" },
    ] });
    if (url.pathname === "/lexorder/workspaces/synthetic-case/chronology/material") return Response.json({ path: materialPath, sha256, complete: true,
      sections: [{ section: 1, page: null, text: quotation, complete: true, extraction: "native" }] });
    throw new Error("Unexpected synthetic request: " + url.pathname);
  });
  cleanups.push(() => mock.mockRestore());
  return requests;
}
async function pickMaterial(parent: ParentNode) {
  await click(cc("choose"), parent);
  const picker = openDialog(cc("picker"));
  const checkbox = required(picker.querySelector<HTMLElement>('[role="checkbox"][aria-label="合成.txt"]'), "material checkbox");
  // Base UI forwards the visual control to this real checkbox. Happy DOM does
  // not perform default checkbox activation for its forwarded PointerEvent.
  const input = required(checkbox.closest("label")?.querySelector<HTMLInputElement>('input[type="checkbox"]'), "native material checkbox");
  await act(async () => { input.click(); await settle(); });
  expect(checkbox.getAttribute("aria-checked")).toBe("true");
  await click(cc("selected", { n: 1 }), picker);
}

test("hiding a fact drawer releases Escape and focus but retains its editor, disclosure groups and scroll", async () => {
  const view = savedView(), scene = await mount(active => workbench(view, active));
  await click(view.record.events[0].event);
  const drawer = required(document.querySelector<HTMLElement>('[data-slot="sheet-content"][data-open]'), "fact drawer");
  await click("编辑事件", drawer);
  const eventInput = required(drawer.querySelector<HTMLTextAreaElement>('[data-slot="fact-drawer-editor"] textarea'), "event editor");
  const note = required(drawer.querySelector<HTMLTextAreaElement>(".fact-drawer-note"), "review note");
  await fill(eventInput, "仍未保存的合成事件说明"); await fill(note, "仍未保存的合成复核备注");
  const source = required(drawer.querySelector<HTMLDetailsElement>(".fact-drawer-source"), "source disclosure");
  await act(async () => { source.open = false; source.dispatchEvent(new Event("toggle")); await settle(); });
  const body = required(drawer.querySelector<HTMLElement>('[data-slot="fact-drawer-body"]'), "drawer scroll body"); body.scrollTop = 137;
  await scene.render(false);
  expect(drawer.hasAttribute("data-open")).toBe(false); expect(drawer.hidden).toBe(true);
  await hiddenEscape();
  await scene.render(true);
  expect(document.querySelector('[data-slot="fact-drawer-body"]') === body).toBe(true);
  expect(drawer.querySelector('[data-slot="fact-drawer-editor"] textarea') === eventInput).toBe(true);
  expect(eventInput.value).toBe("仍未保存的合成事件说明"); expect(note.value).toBe("仍未保存的合成复核备注");
  expect(source.open).toBe(false); expect(body.scrollTop).toBe(137); expect(drawer.hasAttribute("data-open")).toBe(true);
  await escape();
  expect(document.querySelector('[data-slot="sheet-content"][data-open]') === null).toBe(true);
  expect(document.activeElement?.id).toBe("chronology-event-" + view.record.events[0].id);
});

test("a hidden create form and its nested material picker keep their state without remaining modal", async () => {
  syntheticMaterials();
  const view = savedView(), scene = await mount(active => workbench(view, active));
  await click("记录事件"); const create = openDialog("记录事件");
  await pickMaterial(create); await click(cc("readMaterial"), create);
  const eventInput = textField(create, cc("event")), quoteInput = textField(create, cc("quote"));
  await fill(eventInput, "新事实仍为人工草稿"); await fill(quoteInput, quotation);
  await click(cc("choose"), create); const picker = openDialog(cc("picker"));
  await click("材料", picker);
  const search = required(picker.querySelector<HTMLInputElement>('input[aria-label="搜索当前文件夹"]'), "picker search");
  await fill(search, "合成");
  const selected = required(picker.querySelector('[role="checkbox"][aria-label="合成.txt"]'), "selected material");
  expect(selected.getAttribute("aria-checked")).toBe("true");
  await scene.render(false); await hiddenEscape();
  expect(create.hidden).toBe(true); expect(picker.hidden).toBe(true);
  await scene.render(true);
  expect(openDialog("记录事件") === create).toBe(true); expect(openDialog(cc("picker")) === picker).toBe(true);
  expect(eventInput.value).toBe("新事实仍为人工草稿"); expect(quoteInput.value).toBe(quotation); expect(search.value).toBe("合成");
  expect(selected.getAttribute("aria-checked")).toBe("true"); expect(picker.textContent).toContain("材料");
  await escape();
  expect(document.querySelectorAll('[data-slot="dialog-content"][data-open]').length).toBe(1);
  expect(create.hasAttribute("data-open")).toBe(true); expect(eventInput.value).toBe("新事实仍为人工草稿");
});

test("hiding a timeline editor closes its open choice menu without losing the same event draft", async () => {
  const view = savedView(), scene = await mount(active => workbench(view, active));
  await click(view.record.events[0].event);
  const drawer = required(document.querySelector<HTMLElement>('[data-slot="sheet-content"][data-open]'), "fact drawer");
  await click("编辑事件", drawer);
  const editor = required(drawer.querySelector<HTMLElement>('[data-slot="fact-drawer-editor"]'), "event editor");
  const input = required(editor.querySelector<HTMLTextAreaElement>("textarea"), "event draft");
  await fill(input, "保留未保存的合成日期与事实");
  const choice = required(editor.querySelector<HTMLButtonElement>('[role="combobox"]'), "date precision choice");
  const selected = choice.textContent;
  await act(async () => { choice.click(); await settle(); });
  expect(Boolean(document.querySelector('[data-slot="select-content"][data-open]'))).toBe(true);
  await scene.render(false);
  expect(Boolean(document.querySelector('[data-slot="select-content"][data-open]'))).toBe(false);
  await hiddenEscape();
  await scene.render(true);
  expect(editor.querySelector("textarea") === input).toBe(true);
  expect(input.value).toBe("保留未保存的合成日期与事实");
  expect(choice.textContent).toBe(selected);
});

test("a hidden extraction dialog preserves its material selection and does not treat Escape in another tool as cancellation", async () => {
  syntheticMaterials();
  const scene = await mount(active => workbench(savedView(), active));
  await click("添加材料"); const extract = openDialog("添加材料"); await pickMaterial(extract);
  expect(extract.textContent).toContain(materialPath);
  await scene.render(false); await hiddenEscape(); await scene.render(true);
  expect(openDialog("添加材料") === extract).toBe(true); expect(extract.textContent).toContain(materialPath);
  const run = [...extract.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent === cc("extract", { n: 1 }));
  expect(required(run, "extract selected material").disabled).toBe(false);
});

test("hiding a chronology closes its keyboard hover preview and a later deliberate focus can reopen it", async () => {
  const scene = await mount(active => workbench(savedView(), active));
  const mark = required(document.querySelector<HTMLButtonElement>("[data-fact-mark]"), "timeline marker");
  await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true })); mark.focus(); await settle(); });
  expect(Boolean(document.querySelector('[data-slot="fact-timeline-tooltip"][data-open]'))).toBe(true);
  await scene.render(false);
  expect(Boolean(document.querySelector('[data-slot="fact-timeline-tooltip"][data-open]'))).toBe(false);
  await hiddenEscape();
  await scene.render(true);
  expect(Boolean(document.querySelector('[data-slot="fact-timeline-tooltip"][data-open]'))).toBe(false);
  await act(async () => { mark.focus(); await settle(); });
  expect(Boolean(document.querySelector('[data-slot="fact-timeline-tooltip"][data-open]'))).toBe(true);
});

test("a hidden organize dialog preserves its split parts and reason alongside the selected fact drawer", async () => {
  const view = savedView(), scene = await mount(active => workbench(view, active));
  await click(view.record.events[0].event);
  const drawer = required(document.querySelector<HTMLElement>('[data-slot="sheet-content"][data-open]'), "fact drawer");
  await click(cc("relationships"), drawer); const organize = openDialog(cc("relationships"));
  const reason = textField(organize, cc("reason")); await fill(reason, "保留双方说法并分别核对");
  await click(cc("split"), organize);
  const parts = [...organize.querySelectorAll<HTMLTextAreaElement>("fieldset > label textarea")];
  expect(parts.length).toBeGreaterThanOrEqual(2);
  await fill(parts[0], "第一条尚未保存的拆分记录");
  const scroll = organize; scroll.scrollTop = 91;
  await scene.render(false); await hiddenEscape(); await scene.render(true);
  expect(openDialog(cc("relationships")) === organize).toBe(true); expect(reason.value).toBe("保留双方说法并分别核对");
  expect(parts[0].value).toBe("第一条尚未保存的拆分记录"); expect(scroll.scrollTop).toBe(91);
  expect(drawer.hasAttribute("data-open")).toBe(true);
});

test("an initially inactive material picker does not load or trap focus and resumes the same search and selection", async () => {
  const requests = syntheticMaterials(); let closeCount = 0;
  const scene = await mount(active => <ChronologyFilePicker client={client} workspaceId="synthetic-case" selectedPaths={[materialPath]}
    active={active} onSelect={() => { throw new Error("No hidden selection commit is allowed"); }} close={() => { closeCount++; }} />, false);
  expect(requests).toHaveLength(0); await hiddenEscape(); expect(closeCount).toBe(0);
  await scene.render(true); const picker = openDialog(cc("picker"));
  const search = required(picker.querySelector<HTMLInputElement>('input[aria-label="搜索当前文件夹"]'), "picker search"); await fill(search, "合成");
  const selected = required(picker.querySelector('[role="checkbox"][aria-label="合成.txt"]'), "selected material");
  await scene.render(false); await hiddenEscape();
  const previousRequests = requests.length;
  await act(async () => { await scene.cache.invalidateQueries(); await settle(); });
  expect(requests).toHaveLength(previousRequests); expect(closeCount).toBe(0);
  await scene.render(true);
  expect(openDialog(cc("picker")) === picker).toBe(true); expect(search.value).toBe("合成"); expect(selected.getAttribute("aria-checked")).toBe("true");
  await escape(); expect(closeCount).toBe(1);
});
