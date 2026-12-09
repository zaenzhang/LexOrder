import "./fixtures/browser-dom";
import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import type { ReactNode } from "react";
import { ReviewLibraryEntrySchema, SavedReviewSchema } from "@legalwork/types/reviews";

const { act, useRef } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { MemoryRouter, useLocation } = await import("react-router-dom");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { setLocale, t } = await import("../src/i18n");
const { TooltipProvider } = await import("../src/components/ui/tooltip");
const { ReviewNameDialog } = await import("../src/react-app/domains/reviews/review-documents");
const { ReviewSettingsDialog } = await import("../src/react-app/domains/reviews/review-settings");
const { ReviewColumnDialog, SaveReviewPromptDialog } = await import("../src/react-app/domains/reviews/review-columns");
const { ReviewLibraryDialog } = await import("../src/react-app/domains/reviews/review-library-picker");
const { ReviewLibraryEditor } = await import("../src/react-app/domains/reviews/review-library-editor");
const { ProjectReviews } = await import("../src/react-app/domains/reviews/project-reviews");
const { ReviewActiveScope } = await import("../src/react-app/domains/reviews/review-active");
const { ReviewFilePicker } = await import("../src/react-app/domains/reviews/review-file-intake");
const { ReviewFilterControls, emptyReviewFilters } = await import("../src/react-app/domains/reviews/review-filters");
const { ReviewCellPreview } = await import("../src/react-app/domains/reviews/review-cell");
const { Dialog, DialogContent, DialogTitle, DialogTrigger } = await import("../src/components/ui/dialog");
const client = createLegalworkServerClient({ baseUrl: "https://synthetic.invalid", token: "hidden-review" });
const review = SavedReviewSchema.parse({ id: "f919a280-3b55-4a56-9efb-f97445c2f80b", name: "合成审阅", revision: 1, createdAt: 0, updatedAt: 0,
  settings: { mode: "jev", jev: null, llm: null }, columns: [{ key: "q", label: "合成问题", question: "合成材料是否签字？", kind: "yes_no" }],
  documents: [], cells: [], runId: null, status: "draft" });
const cleanups: (() => void | Promise<void>)[] = [];
const settle = () => new Promise(resolve => setTimeout(resolve, 25));
beforeEach(() => {
  setLocale("zh");
  const capabilities = spyOn(client, "reviewCapabilities").mockResolvedValue({ settings: review.settings, models: [], allowedKinds: ["yes_no", "classification"], errors: [] });
  const library = spyOn(client, "reviewLibrary").mockResolvedValue({ entries: [] });
  const list = spyOn(client, "listReviews").mockResolvedValue({ reviews: [] });
  const lexorder = spyOn(client, "lexorder").mockImplementation(async path => {
    if (path.endsWith("/legal-context")) return { context: { version: 1, forum: "cn-mainland", governingLaw: ["cn-mainland"], comparative: [], asOf: null, history: [] }, calculationsNeedingReview: [] };
    throw new Error("Unexpected synthetic domain read: " + path);
  });
  const network = spyOn(globalThis, "fetch").mockRejectedValue(new Error("No real network in hidden review tests"));
  cleanups.push(() => { capabilities.mockRestore(); library.mockRestore(); list.mockRestore(); lexorder.mockRestore(); network.mockRestore(); });
});
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
function Route() { const location = useLocation(); return <output data-route>{location.pathname + location.search}</output>; }
async function mount(content: (active: boolean) => ReactNode) {
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host), cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const render = async (active: boolean) => act(async () => {
    root.render(<MemoryRouter initialEntries={["/workspace/case-a/reviews"]}><QueryClientProvider client={cache}><TooltipProvider>
      <button id="other-review-tool">另一工具</button><Route />{content(active)}
    </TooltipProvider></QueryClientProvider></MemoryRouter>); await settle();
  });
  cleanups.push(async () => { await act(async () => { root.unmount(); await settle(); }); cache.clear(); host.remove(); });
  await render(true); await act(async () => { await settle(); });
  return { host, render, cache };
}
function required<T extends Element>(element: T | null | undefined, label: string): T {
  if (!element) throw new Error("Missing synthetic review control: " + label); return element;
}
const live = () => document.querySelectorAll('[data-slot="dialog-content"][data-open],[data-slot="alert-dialog-content"][data-open],[data-slot="select-content"][data-open],[data-slot="dropdown-menu-content"][data-open],[data-slot="popover-content"][data-open]');
async function fill(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")?.set;
  if (!setter) throw new Error("Missing native review input setter");
  await act(async () => { setter.call(field, value); field.dispatchEvent(new Event("input", { bubbles: true })); await settle(); });
}
async function hiddenEscape() {
  const outside = required(document.getElementById("other-review-tool"), "other tool");
  await act(async () => { outside.focus(); outside.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true })); await settle(); });
  expect(live().length).toBe(0); expect(document.activeElement === outside).toBe(true);
}
const forms: { kind: string; render(active: boolean, close: () => void): ReactNode }[] = [
  { kind: "name", render: (active, onClose) => <ReviewNameDialog active={active} client={client} workspaceId="case-a" onClose={onClose} onSaved={() => {}} /> },
  { kind: "settings", render: (active, onClose) => <ReviewSettingsDialog active={active} client={client} workspaceId="case-a" review={review} onClose={onClose} /> },
  { kind: "column", render: (active, onClose) => <ReviewColumnDialog active={active} client={client} workspaceId="case-a" review={review} column={review.columns[0]} onClose={onClose} /> },
  { kind: "save-prompt", render: (active, onClose) => <SaveReviewPromptDialog active={active} client={client} workspaceId="case-a" columns={review.columns} onClose={onClose} /> },
  { kind: "library", render: (active, onClose) => <ReviewLibraryDialog active={active} client={client} workspaceId="case-a" onClose={onClose} /> },
  { kind: "library-editor", render: (active, onClose) => <ReviewLibraryEditor active={active} client={client} workspaceId="case-a" kind="set" onClose={onClose} /> },
];
test.each(forms)("hiding the actual $kind dialog releases its portal and focus while retaining the same unsubmitted field and scroll", async form => {
  let closed = 0;
  const scene = await mount(active => form.render(active, () => { closed++; }));
  const dialog = required(document.querySelector<HTMLElement>('[data-slot="dialog-content"][data-open]'), form.kind);
  const fieldSelector = form.kind === "settings" ? 'input[type="number"]' : 'input:not([type="hidden"]),textarea';
  const field = required(dialog.querySelector<HTMLInputElement | HTMLTextAreaElement>(fieldSelector), "draft input");
  const value = field.type === "number" ? "83" : "合成未保存内容";
  await fill(field, value); dialog.scrollTop = 117;
  await scene.render(false); await hiddenEscape(); expect(closed).toBe(0);
  await scene.render(true);
  expect(dialog.hasAttribute("data-open")).toBe(true); expect(dialog.querySelector(fieldSelector) === field).toBe(true);
  expect(field.value).toBe(value); expect(dialog.scrollTop).toBe(117);
});

test("the actual column kind selector closes with its hidden dialog and keeps its unsaved question", async () => {
  const scene = await mount(active => <ReviewColumnDialog active={active} client={client} workspaceId="case-a" review={review} column={review.columns[0]} onClose={() => {}} />);
  const question = required(document.querySelector<HTMLTextAreaElement>("textarea"), "question"); await fill(question, "新的合成待保存问题？");
  await act(async () => { required(document.querySelector<HTMLElement>(`[aria-label="${t("review.kind")}"]`), "kind selector").click(); await settle(); });
  expect(document.querySelectorAll('[data-slot="select-content"][data-open]').length).toBe(1);
  await scene.render(false); await hiddenEscape(); await scene.render(true);
  expect(question.value).toBe("新的合成待保存问题？"); expect(document.body.contains(question)).toBe(true);
});

test("the set editor's add-question menu stays inactive without losing the same set-name draft", async () => {
  const scene = await mount(active => <ReviewLibraryEditor active={active} client={client} workspaceId="case-a" kind="set" onClose={() => {}} />);
  const name = required(document.querySelector<HTMLInputElement>('[data-slot="dialog-content"] input'), "set name"); await fill(name, "仍未保存的合成问题集");
  await act(async () => { required(document.querySelector<HTMLElement>(`[aria-label="${t("review.add_prompt")}"]`), "add question menu").click(); await settle(); });
  expect(document.querySelectorAll('[data-slot="dropdown-menu-content"][data-open]').length).toBe(1);
  await scene.render(false); await hiddenEscape(); await scene.render(true); expect(name.value).toBe("仍未保存的合成问题集");
});

test("an already authorized create may finish in its original case while hidden without navigating the other page", async () => {
  let finish: ((value: typeof review) => void) | undefined;
  const pending = new Promise<typeof review>(resolve => { finish = resolve; });
  const create = spyOn(client, "createReview").mockImplementation(() => pending);
  cleanups.push(() => create.mockRestore());
  const scene = await mount(active => <ProjectReviews active={active} client={client} workspaceId="case-a" projectName="合成案件" onOpenSession={() => { throw new Error("Hidden review must not open another page"); }} />);
  const button = [...scene.host.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent?.trim() === t("review.new"));
  await act(async () => { required(button, "new review").click(); await settle(); });
  const field = required(document.getElementById("review-name"), "review name");
  if (!(field instanceof HTMLInputElement)) throw new Error("Expected the real review-name input");
  await fill(field, "已授权保存的合成审阅");
  await act(async () => { required([...document.querySelectorAll<HTMLButtonElement>('button[type="submit"]')].find(button => button.textContent?.trim() === t("review.create")), "create review").click(); await settle(); });
  expect(create.mock.calls.length).toBe(1); expect(create.mock.calls[0]?.[0]).toBe("case-a");
  await scene.render(false);
  await act(async () => { if (!finish) throw new Error("Missing authorized create response"); finish({ ...review, name: "已授权保存的合成审阅" }); await settle(); });
  expect(scene.host.querySelector("[data-route]")?.textContent).toBe("/workspace/case-a/reviews"); expect(create.mock.calls.length).toBe(1);
});

test("the actual filter and cell popovers release hidden keyboard/focus handlers without clearing the selected filters", async () => {
  const filters = { ...emptyReviewFilters, search: "合成签字材料", status: "attention" };
  const scene = await mount(active => <ReviewActiveScope active={active}>
    <ReviewFilterControls review={review} value={filters} onChange={() => {}} />
    <ReviewCellPreview cell={{ documentId: "synthetic-document", columnKey: "q", status: "pending" }} label="合成材料：合成问题" onDetails={() => {}} />
  </ReviewActiveScope>);
  await act(async () => { required([...scene.host.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent?.startsWith(t("review.filters"))), "filter popup").click(); await settle(); });
  expect(document.querySelectorAll('[data-slot="popover-content"][data-open]').length).toBe(1);
  await scene.render(false); await hiddenEscape(); await scene.render(true);
  expect(scene.host.querySelector<HTMLInputElement>(`input[aria-label="${t("review.search_results")}"]`)?.value).toBe("合成签字材料");
  expect(document.querySelectorAll('[data-slot="popover-content"][data-open]').length).toBe(0);
  await act(async () => { required(scene.host.querySelector<HTMLElement>('[aria-label="合成材料：合成问题"]'), "cell preview").click(); await settle(); });
  expect(document.querySelectorAll('[data-slot="popover-content"][data-open]').length).toBe(1);
  await scene.render(false); await hiddenEscape();
});

test("a native file chooser returning after detach cannot start a new intake", async () => {
  let intakes = 0;
  const scene = await mount(active => <ReviewActiveScope active={active}><ReviewFilePicker onFiles={() => { intakes++; }} /></ReviewActiveScope>);
  const input = required(scene.host.querySelector<HTMLInputElement>('input[type="file"]'), "native review file input");
  await scene.render(false);
  Object.defineProperty(input, "files", { configurable: true, value: [new window.File(["Synthetic only"], "合成材料.txt", { type: "text/plain" })] });
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); await settle(); });
  expect(intakes).toBe(0); expect(input.disabled).toBe(true);
  await scene.render(true);
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); await settle(); });
  expect(intakes).toBe(1); expect(scene.host.querySelector('input[type="file"]') === input).toBe(true);
});

test("a pending delete confirmation hides without submitting or clearing its exact review target", async () => {
  const listing = spyOn(client, "listReviews").mockResolvedValue({ reviews: [{ ...review, documents: 0, columns: 1, completed: 0, total: 0 }] });
  const remove = spyOn(client, "deleteReview").mockResolvedValue({ ok: true });
  cleanups.push(() => { remove.mockRestore(); listing.mockRestore(); });
  const scene = await mount(active => <ProjectReviews active={active} client={client} workspaceId="case-a" projectName="合成案件" onOpenSession={() => {}} />);
  await act(async () => { required(scene.host.querySelector<HTMLElement>(`[aria-label="${t("review.delete_named", { name: review.name })}"]`), "delete exact review").click(); await settle(); });
  const dialog = required(document.querySelector<HTMLElement>('[data-slot="alert-dialog-content"][data-open]'), "delete confirmation");
  expect(dialog.textContent).toContain(review.name);
  await scene.render(false); await hiddenEscape(); expect(remove.mock.calls.length).toBe(0);
  await scene.render(true);
  expect(document.querySelector('[data-slot="alert-dialog-content"][data-open]') === dialog).toBe(true); expect(dialog.textContent).toContain(review.name);
  expect(remove.mock.calls.length).toBe(0);
});

test("the actual bundled discovery, jurisdiction selector and original preview stay retained but inactive with their review", async () => {
  const entry = ReviewLibraryEntrySchema.parse({ id: "bundled-lexorder:equity-transfer@1.0.0", name: "合成股权草稿原件", version: 1, source: "bundled", kind: "set", language: "en", updatedAt: 0,
    columns: review.columns, applicability: { kind: "jurisdictions", codes: ["cn-mainland"] }, bundledPack: { id: "equity-transfer", version: "1.0.0", status: "draft", contentLanguage: "zh-Hans" } });
  const library = spyOn(client, "reviewLibrary").mockResolvedValue({ entries: [entry] });
  const lexorder = spyOn(client, "lexorder").mockImplementation(async path => {
    if (path.endsWith("/review-packs")) return { packs: [{ id: "equity-transfer", title: entry.name, version: "1.0.0", status: "draft", state: "removed", installedVersion: null, installedLibraryId: null }] };
    if (path.endsWith("/review-packs/equity-transfer")) return { id: "equity-transfer", title: entry.name, description: "Synthetic original", version: "1.0.0", status: "draft", jurisdiction: "cn-mainland", jurisdictionVersion: "1.0.0", language: "zh-Hans", columns: Array.from({ length: 7 }, (_, index) => ({ key: `question-${index}`, title: "合成问题", question: "合成原文是什么？", options: ["未找到", "不适用", "不明确"], citations: [{ law: "Synthetic law", article: "1", url: "https://example.invalid/synthetic", retrievedDate: "2026-12-08" }] })), reviewHistory: [{ date: "2026-12-08", status: "draft", notes: "Synthetic fixture only" }] };
    if (path.endsWith("/legal-context")) return { context: { version: 1, forum: "cn-mainland", governingLaw: ["cn-mainland"], comparative: [], asOf: null, history: [] }, calculationsNeedingReview: [] };
    throw new Error("Unexpected synthetic pack read");
  });
  cleanups.push(() => { library.mockRestore(); lexorder.mockRestore(); });
  const scene = await mount(active => <ReviewLibraryDialog active={active} client={client} workspaceId="case-a" onClose={() => {}} />);
  await act(async () => { required([...document.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent?.trim() === "随包目录"), "open discovery").click(); await settle(); });
  const discovery = required([...document.querySelectorAll<HTMLElement>('[data-slot="dialog-content"][data-open]')].find(dialog => dialog.querySelector('[data-slot="dialog-title"]')?.textContent === "随包目录"), "discovery");
  const search = required(discovery.querySelector<HTMLInputElement>(`input[aria-label="${t("review.search_library")}"]`), "discovery search"); await fill(search, "合成股权");
  await act(async () => { required(discovery.querySelector<HTMLElement>('[aria-label="适用法域"]'), "discovery scope").click(); await settle(); });
  expect(document.querySelectorAll('[data-slot="select-content"][data-open]').length).toBe(1);
  await scene.render(false); await hiddenEscape(); await scene.render(true);
  expect(search.value).toBe("合成股权"); expect(document.body.contains(search)).toBe(true);
  expect(discovery.closest('[inert],[hidden],[aria-hidden="true"]') === null).toBe(true);
  await act(async () => { required([...discovery.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent?.includes(entry.name)), "open bundled original").click(); await settle(); });
  const original = required([...document.querySelectorAll<HTMLElement>('[data-slot="dialog-content"][data-open]')].find(dialog => dialog.querySelector('[data-slot="dialog-title"]')?.textContent === entry.name), "bundled preview");
  expect(original.textContent).toContain("合成原文是什么？");
  await scene.render(false); await hiddenEscape(); await scene.render(true);
  expect(original.hasAttribute("data-open")).toBe(true); expect(original.textContent).toContain("合成原文是什么？");
  expect(original.closest('[inert],[hidden],[aria-hidden="true"]') === null).toBe(true);
  original.scrollTop = 180;
  await scene.render(false); await hiddenEscape(); await scene.render(true);
  expect(document.body.contains(original)).toBe(true); expect(original.scrollTop).toBe(180);
  expect(original.closest('[inert],[hidden],[aria-hidden="true"]') === null).toBe(true);
  expect(original.contains(document.activeElement)).toBe(true);
  const previewClose = required(original.querySelector<HTMLButtonElement>('[data-slot="dialog-close"]'), "restored preview close");
  await act(async () => { previewClose.focus(); await settle(); }); expect(document.activeElement === previewClose).toBe(true);
  await act(async () => { previewClose.click(); await settle(); });
  expect(document.body.contains(original)).toBe(false);
  expect(discovery.closest('[inert],[hidden],[aria-hidden="true"]') === null).toBe(true);
  expect(discovery.contains(document.activeElement)).toBe(true);
  const discoveryClose = required(discovery.querySelector<HTMLButtonElement>('[data-slot="dialog-close"]'), "restored discovery close");
  await act(async () => { required([...discovery.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent?.includes(entry.name)), "open preview for Escape").click(); await settle(); });
  const escapePreview = required([...document.querySelectorAll<HTMLElement>('[data-slot="dialog-content"][data-open]')].find(dialog => dialog.querySelector('[data-slot="dialog-title"]')?.textContent === entry.name), "Escape preview");
  await scene.render(false); await hiddenEscape(); await scene.render(true);
  expect(escapePreview.contains(document.activeElement)).toBe(true);
  await act(async () => { escapePreview.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true })); await settle(); });
  expect(document.body.contains(escapePreview)).toBe(false); expect(discovery.hasAttribute("data-open")).toBe(true);
  expect(discovery.contains(document.activeElement)).toBe(true);
  await act(async () => { discoveryClose.focus(); discoveryClose.click(); await settle(); });
  const libraryDialog = required(document.querySelector<HTMLElement>('[data-slot="dialog-content"][data-open]'), "restored library picker");
  expect(libraryDialog.querySelector('[data-slot="dialog-title"]')?.textContent).toBe(t("review.library"));
  expect(libraryDialog.closest('[inert],[hidden],[aria-hidden="true"]') === null).toBe(true);
  expect(lexorder.mock.calls.some(([, options]) => options?.method === "POST")).toBe(false);
});

test("a genuine close clears the retained opener so a different trigger owns the next return", async () => {
  const scene = await mount(() => <Dialog><DialogTrigger id="review-opener-a">合成入口A</DialogTrigger><DialogTrigger id="review-opener-b">合成入口B</DialogTrigger>
    <DialogContent keepMounted focusNestedDialogs><DialogTitle>合成重开</DialogTitle><input aria-label="合成重开内容" /></DialogContent>
  </Dialog>);
  for (const id of ["review-opener-a", "review-opener-b"]) {
    const trigger = required(scene.host.querySelector<HTMLButtonElement>("#" + id), id);
    await act(async () => { trigger.focus(); trigger.click(); await settle(); });
    const popup = required(document.querySelector<HTMLElement>('[data-slot="dialog-content"][data-open]'), "genuine reopen");
    await act(async () => { required(popup.querySelector<HTMLButtonElement>('[data-slot="dialog-close"]'), "genuine close").click(); await settle(); });
    expect(document.activeElement === trigger).toBe(true);
  }
});

test.each(["disabled", "ref", "callback"])("explicit %s finalFocus remains authoritative with nested-dialog focus enabled", async mode => {
  let called = 0;
  function ExplicitReturn() {
    const target = useRef<HTMLButtonElement>(null);
    return <><button ref={target}>指定返回位置</button><Dialog><DialogTrigger>打开指定返回弹窗</DialogTrigger>
      <DialogContent focusNestedDialogs finalFocus={mode === "disabled" ? false : mode === "ref" ? target : () => { called++; return target.current; }}>
        <DialogTitle>合成显式返回</DialogTitle><input aria-label="合成显式返回内容" />
      </DialogContent>
    </Dialog></>;
  }
  const scene = await mount(() => <ExplicitReturn />);
  const trigger = required(scene.host.querySelector<HTMLButtonElement>('[data-slot="dialog-trigger"]'), "explicit return trigger");
  await act(async () => { trigger.focus(); trigger.click(); await settle(); });
  const popup = required(document.querySelector<HTMLElement>('[data-slot="dialog-content"][data-open]'), "explicit return popup");
  await act(async () => { required(popup.querySelector<HTMLButtonElement>('[data-slot="dialog-close"]'), "explicit return close").click(); await settle(); });
  const target = required([...scene.host.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent === "指定返回位置"), "explicit return target");
  expect(document.activeElement === target).toBe(mode !== "disabled");
  expect(called).toBe(mode === "callback" ? 1 : 0);
});

test.each(["mouse", "touch", "disabled", "ref", "callback"])("single retained-dialog focus preserves Base UI's %s initial-focus contract", async mode => {
  let callbackType = "";
  function Single() {
    const explicit = useRef<HTMLInputElement>(null);
    return <Dialog><DialogTrigger>打开合成单层</DialogTrigger><DialogContent focusNestedDialogs initialFocus={mode === "disabled" ? false : mode === "ref" ? explicit : mode === "callback" ? type => { callbackType = type; return explicit.current; } : undefined}>
      <DialogTitle>合成单层</DialogTitle><input aria-label="默认合成输入" /><input ref={explicit} aria-label="指定合成输入" />
    </DialogContent></Dialog>;
  }
  const scene = await mount(() => <Single />);
  const trigger = required(scene.host.querySelector<HTMLButtonElement>('[data-slot="dialog-trigger"]'), "single trigger");
  await act(async () => {
    trigger.focus(); trigger.dispatchEvent(new PointerEvent("pointerdown", { pointerType: mode === "touch" ? "touch" : "mouse", bubbles: true })); trigger.dispatchEvent(new MouseEvent("click", { detail: 1, bubbles: true })); await settle();
  });
  const popup = required(document.querySelector<HTMLElement>('[data-slot="dialog-content"][data-open]'), "single popup");
  const expected = mode === "disabled" ? trigger : mode === "touch" ? popup : popup.querySelector<HTMLInputElement>(`input[aria-label="${mode === "ref" || mode === "callback" ? "指定合成输入" : "默认合成输入"}"]`);
  expect(document.activeElement === expected).toBe(true);
  if (mode === "callback") expect(callbackType).toBe("mouse");
});
