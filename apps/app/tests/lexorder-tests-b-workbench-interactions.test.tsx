import { afterAll, afterEach, expect, spyOn, test } from "bun:test";
import { Window } from "happy-dom";
import type { CiteCheckLawyerMarkInput, CiteCheckMarksSnapshot, CiteWorkbenchView } from "@legalwork/types/lexorder-cite-workbench";
import type { CiteCheckScope } from "../src/lexorder/cite-check/cite-check-client";
import type { WorkbenchDocumentInput } from "../src/lexorder/cite-check/workbench-client";

// Set up the DOM before ReactDOM determines which input events the environment supports.
const dom = new Window({ url: "http://synthetic-workbench.invalid" });
const globals: (() => void)[] = [];
for (const [name, value] of Object.entries({
  window: dom, document: dom.document, navigator: dom.navigator,
  HTMLElement: dom.HTMLElement, HTMLInputElement: dom.HTMLInputElement,
  HTMLTextAreaElement: dom.HTMLTextAreaElement, HTMLButtonElement: dom.HTMLButtonElement,
  Node: dom.Node, Element: dom.Element, Document: dom.Document, DocumentFragment: dom.DocumentFragment,
  Text: dom.Text, SVGElement: dom.SVGElement, ShadowRoot: dom.ShadowRoot,
  Event: dom.Event, MouseEvent: dom.MouseEvent, CustomEvent: dom.CustomEvent,
  FocusEvent: dom.FocusEvent, InputEvent: dom.InputEvent, KeyboardEvent: dom.KeyboardEvent, PointerEvent: dom.PointerEvent,
  MutationObserver: dom.MutationObserver, ResizeObserver: dom.ResizeObserver,
  getComputedStyle: dom.getComputedStyle.bind(dom),
  requestAnimationFrame: dom.requestAnimationFrame.bind(dom), cancelAnimationFrame: dom.cancelAnimationFrame.bind(dom),
  IS_REACT_ACT_ENVIRONMENT: true,
})) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  globals.push(() => {
    if (previous) Object.defineProperty(globalThis, name, previous);
    else Reflect.deleteProperty(globalThis, name);
  });
}

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { setLocale } = await import("../src/i18n");
const { createLegalworkServerClient, LegalworkServerError } = await import("../src/app/lib/legalwork-server");
const clientApi = await import("../src/lexorder/cite-check/workbench-client");
const { CiteCheckWorkbench } = await import("../src/lexorder/cite-check/workbench");

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((accept, fail) => { resolve = accept; reject = fail; });
  return { promise, resolve, reject };
}

const identities = {
  a: { documentId: "a".repeat(64), reportId: "20000000-0000-4000-8000-000000000001", title: "合成甲文书" },
  b: { documentId: "b".repeat(64), reportId: "20000000-0000-4000-8000-000000000002", title: "合成乙文书" },
};

function view(key: keyof typeof identities = "a", snapshot?: CiteCheckMarksSnapshot): CiteWorkbenchView {
  const identity = identities[key];
  const rows = [1, 2].map(number => ({
    id: String(number), citation: { kind: "statute", law: "合成程序法", article: number,
      raw: `《合成程序法》第${number}条`, location: { paragraph: number, start: 0, end: `《合成程序法》第${number}条`.length } },
    verification: { lawStatus: "law_not_found", articleStatus: "unresolved", quote: { status: "not_quoted" },
      relevance: "待律师判断", notes: [] }, misidentified: false,
  } satisfies NonNullable<CiteWorkbenchView["result"]>["report"]["rows"][number]));
  return {
    result: { source: "ts", document: { id: identity.documentId, title: identity.title, kind: "text",
      blocks: rows.map(row => ({ id: "paragraph-" + row.id, paragraph: row.citation.location.paragraph, section: 0, text: row.citation.raw })), notes: [] },
      report: { status: "checked", id: identity.reportId, checkedAt: "2026-12-07T00:00:00.000Z", asOf: "2026-12-07", source: "text", rows }, originals: {},
    },
    marks: snapshot ?? { documentId: identity.documentId, reportId: identity.reportId, marks: [], revisions: [] },
  };
}

function snapshot(input: Pick<CiteCheckLawyerMarkInput, "documentId" | "reportId" | "status" | "note">, revision: number, rowId = "1"): CiteCheckMarksSnapshot {
  return { documentId: input.documentId, reportId: input.reportId,
    marks: [{ rowId, revision, status: input.status, note: input.note, actor: "lawyer", updatedAt: "2026-12-07T00:00:00.000Z" }], revisions: [] };
}

async function microtasks() { for (let turn = 0; turn < 12; turn++) await Promise.resolve(); }
async function reply<T>(pending: ReturnType<typeof deferred<T>>, result: T) {
  await act(async () => { pending.resolve(result); await microtasks(); });
}
async function fail<T>(pending: ReturnType<typeof deferred<T>>, error: Error) {
  await act(async () => { pending.reject(error); await microtasks(); });
}

function noteClock() {
  const nativeSetTimeout = globalThis.setTimeout;
  const nativeClearTimeout = globalThis.clearTimeout;
  const timers: { handle: ReturnType<typeof setTimeout>; due: number; active: boolean; run: () => void }[] = [];
  let now = 0;
  const schedule = spyOn(globalThis, "setTimeout").mockImplementation((callback, delay, ...args) => {
    if (typeof callback !== "function") throw new Error("Expected the note debounce callback");
    if (delay !== 650) return nativeSetTimeout(callback, delay, ...args);
    const handle = nativeSetTimeout(() => {}, 60_000);
    timers.push({ handle, due: now + delay, active: true, run: () => callback(...args) });
    return handle;
  });
  const cancel = spyOn(globalThis, "clearTimeout").mockImplementation(handle => {
    for (const timer of timers) if (timer.handle === handle) timer.active = false;
    nativeClearTimeout(handle);
  });
  return {
    async advance(milliseconds: number) {
      await act(async () => {
        now += milliseconds;
        for (const timer of timers) if (timer.active && timer.due <= now) {
          timer.active = false; nativeClearTimeout(timer.handle); timer.run();
        }
        await microtasks();
      });
    },
    restore() {
      schedule.mockRestore(); cancel.mockRestore();
      for (const timer of timers) nativeClearTimeout(timer.handle);
    },
  };
}

type ReadCall = ReturnType<typeof deferred<CiteWorkbenchView>> & { scope: CiteCheckScope; signal?: AbortSignal };
type RunCall = ReadCall & { input: WorkbenchDocumentInput };
type SaveCall = ReturnType<typeof deferred<CiteCheckMarksSnapshot>> & { scope: CiteCheckScope; rowId: string; input: CiteCheckLawyerMarkInput };
type Fixture = {
  reads: ReadCall[]; runs: RunCall[]; saves: SaveCall[]; container: HTMLDivElement;
  clock: ReturnType<typeof noteClock>; scope: CiteCheckScope;
  render(next?: CiteCheckScope): Promise<void>; unmount(): Promise<void>;
  button(label: string, markGroup?: boolean): HTMLButtonElement;
  click(label: string, markGroup?: boolean): Promise<void>; note(): HTMLTextAreaElement;
  typeNote(value: string): Promise<void>; submit(): Promise<void>; cleanup(): Promise<void>;
};
const fixtures: Fixture[] = [];

function fixture(): Fixture {
  setLocale("zh");
  const reads: ReadCall[] = [], runs: RunCall[] = [], saves: SaveCall[] = [];
  const read = spyOn(clientApi, "getCiteWorkbench").mockImplementation((scope, signal) => {
    const call = { ...deferred<CiteWorkbenchView>(), scope, signal }; reads.push(call); return call.promise;
  });
  const run = spyOn(clientApi, "runCiteWorkbench").mockImplementation((scope, input, signal) => {
    const call = { ...deferred<CiteWorkbenchView>(), scope, input, signal }; runs.push(call); return call.promise;
  });
  const save = spyOn(clientApi, "saveCiteWorkbenchMark").mockImplementation((scope, rowId, input) => {
    const call = { ...deferred<CiteCheckMarksSnapshot>(), scope, rowId, input }; saves.push(call); return call.promise;
  });
  const download = spyOn(clientApi, "downloadCiteWorkbench").mockResolvedValue(undefined);
  const clock = noteClock();
  const container = document.createElement("div"); document.body.append(container);
  const root = createRoot(container);
  let mounted = true;
  const client = createLegalworkServerClient({ baseUrl: "http://case-a.invalid", token: "synthetic-token-a" });
  const scope: CiteCheckScope = { client, workspaceId: "synthetic-case-a", sessionId: "synthetic-session-a" };
  const api: Fixture = {
    reads, runs, saves, container, clock, scope,
    async render(next = scope) {
      await act(async () => { root.render(<CiteCheckWorkbench {...next} initialText="合成输入材料。" />); await microtasks(); });
    },
    async unmount() {
      if (!mounted) return;
      mounted = false;
      await act(async () => { root.unmount(); await microtasks(); });
    },
    button(label: string, markGroup = false) {
      const parent = markGroup ? container.querySelector('[role="group"][aria-label="律师标记"]') : container;
      const button = Array.from(parent?.querySelectorAll("button") ?? []).find(element => element.textContent?.trim() === label);
      if (!(button instanceof HTMLButtonElement)) throw new Error(`Missing workbench button: ${label}`);
      return button;
    },
    async click(label: string, markGroup = false) {
      await act(async () => { api.button(label, markGroup).click(); await microtasks(); });
    },
    note() {
      const label = Array.from(container.querySelectorAll("label")).find(element => element.textContent?.trim() === "备注");
      const node = label ? document.getElementById(label.htmlFor) : null;
      if (!(node instanceof HTMLTextAreaElement)) throw new Error("Missing the lawyer note input");
      return node;
    },
    async typeNote(value: string) {
      const textarea = api.note();
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
      if (!setter) throw new Error("Missing the native textarea value setter");
      await act(async () => { setter.call(textarea, value); textarea.dispatchEvent(new Event("input", { bubbles: true })); await microtasks(); });
    },
    async submit() {
      const form = container.querySelector("form");
      if (!form) throw new Error("Missing the document input form");
      await act(async () => { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); await microtasks(); });
    },
    async cleanup() {
      await api.unmount();
      // Settle all synthetic operations, including the final unmount save, without a network or timer wait.
      for (let turn = 0; turn < 4; turn++) await act(async () => {
        for (const call of reads) call.resolve({ result: null, marks: null });
        for (const call of runs) call.resolve({ result: null, marks: null });
        for (const call of saves) call.resolve(snapshot(call.input, call.input.expectedRevision + 1, call.rowId));
        await microtasks();
      });
      clock.restore(); read.mockRestore(); run.mockRestore(); save.mockRestore(); download.mockRestore(); container.remove();
    },
  };
  fixtures.push(api);
  return api;
}

afterEach(async () => { for (const active of fixtures.splice(0).reverse()) await active.cleanup(); });
afterAll(async () => {
  await dom.happyDOM.abort();
  for (const restore of globals.reverse()) restore();
});

const scopeChanges: { label: string; next: (scope: CiteCheckScope) => CiteCheckScope }[] = [
  { label: "case", next: scope => ({ ...scope, workspaceId: "synthetic-case-b" }) },
  { label: "session", next: scope => ({ ...scope, sessionId: "synthetic-session-b" }) },
  { label: "server", next: scope => ({ ...scope, client: createLegalworkServerClient({ baseUrl: "http://case-b.invalid", token: "synthetic-token-a" }) }) },
  { label: "credential", next: scope => ({ ...scope, client: createLegalworkServerClient({ baseUrl: scope.client.baseUrl, token: "synthetic-token-b" }) }) },
];

for (const change of scopeChanges) test(`a ${change.label} change cancels the previous initial read and ignores its late success`, async () => {
  const ui = fixture();
  await ui.render();
  expect(ui.reads).toHaveLength(1);
  const previous = ui.reads[0];
  await ui.render(change.next(ui.scope));
  expect(previous.signal?.aborted).toBe(true);
  expect(ui.reads).toHaveLength(2);
  await reply(ui.reads[1], view("b"));
  expect(ui.container.textContent).toContain(identities.b.title);
  await reply(previous, view("a"));
  expect(ui.container.textContent).toContain(identities.b.title);
  expect(ui.container.textContent).not.toContain(identities.a.title);
  expect(ui.container.querySelector('[role="alert"]')).toBeNull();
});

test("a late error from the previous case cannot replace the new case's loaded screen", async () => {
  const ui = fixture();
  await ui.render();
  const previous = ui.reads[0];
  await ui.render({ ...ui.scope, workspaceId: "synthetic-case-b" });
  await reply(ui.reads[1], view("b"));
  await fail(previous, new LegalworkServerError(503, "synthetic-old-read", "合成旧案读取失败"));
  expect(ui.container.textContent).toContain(identities.b.title);
  expect(ui.container.textContent).not.toContain("合成旧案读取失败");
  expect(ui.container.querySelector('[role="alert"]')).toBeNull();
});

test("unmount aborts a pending initial read and does not restore content after a late response", async () => {
  const ui = fixture();
  await ui.render();
  await ui.unmount();
  expect(ui.reads[0].signal?.aborted).toBe(true);
  await reply(ui.reads[0], view("a"));
  expect(ui.container.childElementCount).toBe(0);
});

test("switching cases during a document run cancels it and ignores its eventual result", async () => {
  const ui = fixture();
  await ui.render();
  await reply(ui.reads[0], { result: null, marks: null });
  await ui.submit();
  expect(ui.runs).toHaveLength(1);
  expect(ui.container.textContent).toContain("正在读取并核对");
  const previous = ui.runs[0];
  await ui.render({ ...ui.scope, workspaceId: "synthetic-case-b" });
  expect(previous.signal?.aborted).toBe(true);
  await reply(ui.reads[1], view("b"));
  await reply(previous, view("a"));
  expect(ui.container.textContent).toContain(identities.b.title);
  expect(ui.container.textContent).not.toContain(identities.a.title);
});

test("unmount cancels a document run and ignores a late failure", async () => {
  const ui = fixture();
  await ui.render();
  await reply(ui.reads[0], { result: null, marks: null });
  await ui.submit();
  expect(ui.runs).toHaveLength(1);
  await ui.unmount();
  expect(ui.runs[0].signal?.aborted).toBe(true);
  await fail(ui.runs[0], new LegalworkServerError(503, "synthetic-run", "合成迟到核对失败"));
  expect(ui.container.childElementCount).toBe(0);
});

test("note autosave keeps later typing and serializes the next write with the returned row revision", async () => {
  const ui = fixture();
  await ui.render();
  await reply(ui.reads[0], view());
  await ui.typeNote("第一份合成备注");
  await ui.clock.advance(649);
  expect(ui.saves).toHaveLength(0);
  await ui.clock.advance(1);
  expect(ui.saves).toHaveLength(1);
  expect(ui.saves[0].input).toMatchObject({ documentId: identities.a.documentId, reportId: identities.a.reportId,
    expectedRevision: 0, status: null, note: "第一份合成备注" });
  await ui.typeNote("保存途中继续输入的合成备注");
  await reply(ui.saves[0], snapshot(ui.saves[0].input, 1));
  expect(ui.note().value).toBe("保存途中继续输入的合成备注");
  expect(ui.saves).toHaveLength(2);
  expect(ui.saves[1].input).toMatchObject({ expectedRevision: 1, status: null, note: "保存途中继续输入的合成备注" });
  expect(ui.saves.map(call => call.rowId)).toEqual(["1", "1"]);
  await reply(ui.saves[1], snapshot(ui.saves[1].input, 2));
  await ui.clock.advance(650);
  expect(ui.saves).toHaveLength(2);
  expect(ui.note().value).toBe("保存途中继续输入的合成备注");
  expect(ui.container.textContent).not.toContain("备注尚未保存");
  expect(ui.container.querySelector('[role="alert"]')).toBeNull();
});

test("a failed row save keeps its note and selected mark until an explicit retry succeeds", async () => {
  const ui = fixture();
  await ui.render();
  await reply(ui.reads[0], view());
  await ui.typeNote("失败后仍需保留的合成备注");
  await ui.click("需修改", true);
  expect(ui.saves).toHaveLength(1);
  await fail(ui.saves[0], new LegalworkServerError(503, "lexorder_cite_mark_save", "合成保存失败"));
  expect(ui.note().value).toBe("失败后仍需保留的合成备注");
  expect(ui.button("需修改", true).getAttribute("aria-pressed")).toBe("true");
  expect(ui.container.textContent).toContain("合成保存失败");
  await ui.click("重试保存");
  expect(ui.reads).toHaveLength(2);
  await reply(ui.reads[1], view());
  expect(ui.saves).toHaveLength(2);
  expect(ui.saves[1].input).toMatchObject({ expectedRevision: 0, status: "needs_change", note: "失败后仍需保留的合成备注" });
  await reply(ui.saves[1], snapshot(ui.saves[1].input, 1));
  expect(ui.note().value).toBe("失败后仍需保留的合成备注");
  expect(ui.container.querySelector('[role="alert"]')).toBeNull();
});

test("revision conflict preserves the draft without automatic retry and explicit retry uses the fresh revision", async () => {
  const ui = fixture();
  const stored: Pick<CiteCheckLawyerMarkInput, "documentId" | "reportId" | "status" | "note"> = {
    documentId: identities.a.documentId, reportId: identities.a.reportId, status: "confirmed", note: "合成原备注",
  };
  await ui.render();
  await reply(ui.reads[0], view("a", snapshot(stored, 2)));
  await ui.typeNote("合成冲突草稿");
  await ui.clock.advance(650);
  expect(ui.saves[0].input.expectedRevision).toBe(2);
  await fail(ui.saves[0], new LegalworkServerError(409, "lexorder_cite_mark_revision", "合成修订冲突"));
  expect(ui.note().value).toBe("合成冲突草稿");
  expect(ui.container.textContent).toContain("本处备注保留");
  await ui.typeNote("冲突后继续输入的合成草稿");
  await ui.clock.advance(2_000);
  expect(ui.saves).toHaveLength(1);
  await ui.click("按最新记录保存本处编辑");
  expect(ui.reads).toHaveLength(2);
  await reply(ui.reads[1], view("a", snapshot({ ...stored, note: "合成他处修订" }, 3)));
  expect(ui.saves).toHaveLength(2);
  expect(ui.saves[1].input).toMatchObject({ expectedRevision: 3, note: "冲突后继续输入的合成草稿" });
  expect(ui.note().value).toBe("冲突后继续输入的合成草稿");
  await reply(ui.saves[1], snapshot(ui.saves[1].input, 4));
  expect(ui.container.querySelector('[role="alert"]')).toBeNull();
  expect(ui.container.textContent).not.toContain("备注尚未保存");
});

test("refreshing to a new report detaches a failed old draft instead of applying it to new row ids", async () => {
  const ui = fixture();
  await ui.render();
  await reply(ui.reads[0], view());
  await ui.typeNote("旧报告未保存的合成备注");
  await ui.click("刷新");
  expect(ui.saves).toHaveLength(1);
  await fail(ui.saves[0], new LegalworkServerError(503, "lexorder_cite_mark_save", "合成保存失败"));
  expect(ui.reads).toHaveLength(2);
  await reply(ui.reads[1], view("b"));
  expect(ui.container.textContent).toContain(identities.b.title);
  const detached = ui.container.querySelector('textarea[readonly]');
  if (!(detached instanceof HTMLTextAreaElement)) throw new Error("Expected a copyable detached draft");
  expect(detached.value).toContain(identities.a.title);
  expect(detached.value).toContain("旧报告未保存的合成备注");
  expect(ui.note().value).toBe("");
  await ui.click("确认无误", true);
  expect(ui.saves).toHaveLength(2);
  expect(ui.saves[1].input).toMatchObject({ documentId: identities.b.documentId, reportId: identities.b.reportId, expectedRevision: 0, note: "" });
  await reply(ui.saves[1], snapshot(ui.saves[1].input, 1));
});

// TESTSB-P10W-02: current reload() omits AbortSignal. This bounded regression is
// expected to fail until refresh reads participate in the component's cancellation lifecycle.
test("regression TESTSB-P10W-02: switching cases aborts an in-flight refresh read", async () => {
  const ui = fixture();
  await ui.render();
  await reply(ui.reads[0], view());
  await ui.click("刷新");
  expect(ui.reads).toHaveLength(2);
  const refresh = ui.reads[1];
  await ui.render({ ...ui.scope, workspaceId: "synthetic-case-b" });
  expect(refresh.signal?.aborted).toBe(true);
});

// TESTSB-P10W-02: current retry() also omits AbortSignal. No pending promise is
// awaited here, so the failure reports the missing cancellation without hanging.
test("regression TESTSB-P10W-02: unmount aborts an in-flight conflict-retry read", async () => {
  const ui = fixture();
  await ui.render();
  await reply(ui.reads[0], view());
  await ui.click("存疑", true);
  expect(ui.saves).toHaveLength(1);
  await fail(ui.saves[0], new LegalworkServerError(409, "lexorder_cite_mark_revision", "合成修订冲突"));
  await ui.click("按最新记录保存本处编辑");
  expect(ui.reads).toHaveLength(2);
  const retryRead = ui.reads[1];
  await ui.unmount();
  expect(retryRead.signal?.aborted).toBe(true);
});
