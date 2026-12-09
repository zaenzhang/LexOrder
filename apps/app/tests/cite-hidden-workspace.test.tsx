import { afterAll, afterEach, expect, spyOn, test } from "bun:test";
import { Window } from "happy-dom";
import type { ReactNode } from "react";
import type { CitationDetail, CitationSummary } from "../src/lexorder/cite-check/tauri/cite-check-types";
import type { Material } from "../src/lexorder/cite-check/tauri/personal";

const dom = new Window({ url: "http://synthetic-hidden-cite.invalid" });
dom.document.write("<!doctype html><html><body></body></html>");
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
  globals.push(() => { if (previous) Object.defineProperty(globalThis, name, previous); else Reflect.deleteProperty(globalThis, name); });
}
const { act, StrictMode } = await import("react");
const { createRoot } = await import("react-dom/client");
const { setLocale } = await import("../src/i18n");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { DocumentPane } = await import("../src/react-app/domains/session/panel/document-pane");
const { CaseCiteCheck } = await import("../src/lexorder/cite-check/tauri/cite-check");
const { CiteCheckEditor } = await import("../src/lexorder/cite-check/tauri/cite-check-editor");
const { CiteSourceBinding } = await import("../src/lexorder/cite-check/tauri/cite-source-binding");
const { CiteGooseBatch } = await import("../src/lexorder/cite-check/tauri/cite-goose-batch");
const { CiteManuscriptIntake } = await import("../src/lexorder/cite-check/tauri/cite-manuscript-intake");
const { CaseMaterialReader } = await import("../src/lexorder/cite-check/tauri/materials");
const { createCitationRequests } = await import("../src/lexorder/cite-check/tauri/requests");
const { CitationRequestsContext, CiteWorkspaceActiveContext } = await import("../src/lexorder/cite-check/tauri/case-scope");
const { LeaveGate } = await import("../src/lexorder/cite-check/tauri/leave-gate");
const { WorkbenchLeaveContext, WorkbenchLeaveDialog } = await import("../src/lexorder/cite-check/tauri/workbench-leave");

const disposals: (() => void | Promise<void>)[] = [];
afterEach(async () => { for (const dispose of disposals.splice(0).reverse()) await dispose(); });
afterAll(async () => { setLocale("en"); await act(async () => { await dom.happyDOM.close(); }); for (const restore of globals.reverse()) restore(); });
async function settle() { for (let n = 0; n < 8; n++) await Promise.resolve(); await new Promise(resolve => setTimeout(resolve, 25)); }
const reportId = "10000000-0000-4000-8000-000000000001";
const rowId = "20000000-0000-4000-8000-000000000001";
const workspaceId = "synthetic-matter", sessionId = "synthetic-session";
const material: Material = { id: reportId, name: "合成文书.txt", version: 1, isLatest: true, mimeType: "text/plain" };
const row: CitationSummary = {
  id: rowId, revision: 1, manuscript: material, authority: "《合成法》第一条", needsRecheck: false,
  lookup: "NOT_FOUND", quote: "NOT_QUOTED", pin: "UNCHECKED", support: "UNREVIEWED", decision: "PENDING", source: null,
  hasClaimedPin: false, sourceKind: null, sourceUrl: null, lookupNote: "合成检索范围未找到原文。",
  citationLocator: { kind: "NONE", written: "", section: "", inherited: "", recorded: "" },
};
const detail: CitationDetail = {
  ...row, current: true, canWrite: true, canConfirm: true, author: null, savedAt: "2026-12-08T09:00:00.000Z",
  history: [1], quote: "NOT_QUOTED", quoteContext: null, quoteDifference: null,
  manuscript: { document: material, text: "依据《合成法》第一条主张付款。", location: "第 1 段", page: null },
  source: null,
  entry: { authority: "《合成法》第一条", claim: "合成付款主张。", quotedText: "", claimedPin: "",
    manuscript: { documentId: reportId, parseRunId: "synthetic-parse", anchorId: "p1", start: 0, end: 15 },
    lookup: { state: "NOT_FOUND", notes: "合成检索范围未找到原文。" }, pin: { state: "UNCHECKED", observed: "", note: "" },
    support: { state: "UNREVIEWED", note: "" }, decision: { state: "PENDING", note: "" } },
};
function hidden(node: HTMLElement) { return Boolean(node.closest("[hidden]")) || getComputedStyle(node).display === "none"; }
function popup() {
  const node = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].find(item => !hidden(item));
  if (!node) throw new Error("Missing visible actual Base UI popup: " + document.body.textContent);
  return node;
}
async function fill(control: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = control instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  if (!setter) throw new Error("Missing native input setter");
  await act(async () => { setter.call(control, value); control.dispatchEvent(new Event("input", { bubbles: true })); await settle(); });
}
async function fixture(content: (active: boolean) => ReactNode) {
  setLocale("zh");
  const writes: string[] = [];
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (init?.method && init.method !== "GET") { writes.push(url.pathname); throw new Error("No write was requested in this lifecycle test"); }
    if (url.pathname.endsWith("/tauri/history")) return Response.json({ records: [{ document: material, citations: 1, toReview: 1, decided: 0, unchecked: 1, updatedAt: null }], canWrite: true });
    if (url.pathname.endsWith("/research")) return Response.json({ documentId: "a".repeat(64), reportId, sources: [], reviews: [], revisions: [], lookups: [] });
    if (url.pathname.endsWith("/tauri")) return Response.json(url.searchParams.has("citation") ? detail : url.searchParams.get("view") === "marks" ? { items: [], truncated: false } : { items: [row], canWrite: true, canConfirm: true, truncated: false });
    if (url.pathname.endsWith("/tauri/material")) return Response.json({ material, document: { kind: "text", blocks: [] }, items: [] });
    if (url.pathname.endsWith("/tauri/exports")) return Response.json([]);
    throw new Error("Unexpected synthetic read: " + url.pathname);
  });
  disposals.push(() => fetch.mockRestore());
  const client = { ...createLegalworkServerClient({ baseUrl: "http://synthetic-hidden-cite.invalid" }), listWorkspaceDirectory: async () => ({ path: "", entries: [], truncated: false }) };
  const requests = createCitationRequests({ client, workspaceId, sessionId }, {}, reportId);
  const gate = new LeaveGate();
  const host = document.createElement("div"), destination = document.createElement("main");
  document.body.append(host, destination);
  const root = createRoot(host);
  const render = async (active = true) => {
    await act(async () => { root.render(<StrictMode><DocumentPane destination={active ? destination : null}><WorkbenchLeaveContext.Provider value={gate}><CitationRequestsContext.Provider value={requests}><CiteWorkspaceActiveContext.Provider value={active}>{content(active)}</CiteWorkspaceActiveContext.Provider></CitationRequestsContext.Provider></WorkbenchLeaveContext.Provider></DocumentPane><button data-other-page>Other page</button></StrictMode>); await settle(); });
    await act(async () => { await settle(); });
  };
  disposals.push(async () => { await act(async () => { root.unmount(); await settle(); }); requests.dispose(); host.remove(); destination.remove(); });
  await render();
  return { render, destination, gate, writes, async hide() {
    await render(false);
    const other = host.querySelector<HTMLButtonElement>("[data-other-page]"); if (!other) throw new Error("Missing other-page focus target");
    other.focus();
    await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await settle(); });
    expect(document.activeElement).toBe(other);
    expect([...document.querySelectorAll<HTMLElement>('[role="dialog"]')].filter(item => !hidden(item))).toEqual([]);
  } };
}

test("the actual citation detail keeps its unsaved decision and scroll when DocumentPane detaches; hidden Escape never saves or closes it", async () => {
  const api = await fixture(active => <CaseCiteCheck matter={{ id: workspaceId, title: "合成案件", internalCode: "" }} initialReportId={reportId} active={active} />);
  const trigger = document.getElementById("cite-row-" + rowId);
  if (!trigger) throw new Error("Missing actual finding row: " + api.destination.textContent);
  await act(async () => { trigger.click(); await settle(); });
  const dialog = popup(), note = dialog.querySelector<HTMLTextAreaElement>('textarea[aria-label="处理理由"]'), body = dialog.querySelector<HTMLElement>(".cite-review-body");
  if (!note || !body) throw new Error("Missing detail review controls");
  await fill(note, "尚未保存的合成处理理由。"); body.scrollTop = 137;
  await api.hide();
  expect(dialog.isConnected).toBe(true); expect(hidden(dialog)).toBe(true); expect(api.writes).toEqual([]);
  await api.render();
  expect(popup()).toBe(dialog); expect(note.value).toBe("尚未保存的合成处理理由。"); expect(body.scrollTop).toBe(137);
  expect(api.writes).toEqual([]);
});

test("the manuscript intake preserves its expanded choices and scroll without a hidden modal or Escape dismissal", async () => {
  let closed = 0;
  const api = await fixture(() => <CiteManuscriptIntake open busy={false} canImport canChooseFile documents={[material]} status="" error="" onOpenChange={() => closed++} onChoose={() => {}} onDrop={() => {}} onMaterial={() => {}} />);
  const dialog = popup(), choices = dialog.querySelector("details"); if (!choices) throw new Error("Missing existing-material choices");
  choices.open = true; dialog.scrollTop = 91;
  await api.hide(); expect(dialog.isConnected).toBe(true); expect(closed).toBe(0);
  await api.render(); expect(popup()).toBe(dialog); expect(choices.open).toBe(true); expect(dialog.scrollTop).toBe(91); expect(closed).toBe(0);
  await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await settle(); });
  expect(closed).toBe(1);
});

test("the actual citation editor keeps its draft while hidden instead of leaving a body portal active", async () => {
  let closed = 0;
  const api = await fixture(() => <CiteCheckEditor matterId={workspaceId} materials={[material]} detail={detail} canConfirm onClose={() => closed++} onSaved={async () => {}} />);
  const dialog = popup(), claim = dialog.querySelector<HTMLTextAreaElement>('textarea[aria-label="文书主张"]');
  if (!claim) throw new Error("Missing actual editor claim field");
  await fill(claim, "尚未保存的人工主张。"); dialog.scrollTop = 47;
  await api.hide(); expect(dialog.isConnected).toBe(true); expect(closed).toBe(0);
  await api.render(); expect(popup()).toBe(dialog); expect(claim.value).toBe("尚未保存的人工主张。"); expect(dialog.scrollTop).toBe(47); expect(api.writes).toEqual([]);
});

test.each(["binding", "batch", "reader"])("the actual %s popup is retained but cannot consume hidden Escape", async kind => {
  let closed = 0;
  const api = await fixture(() => kind === "binding"
    ? <CiteSourceBinding matterId={workspaceId} binding={{ rows: [row], source: null, label: "合成法源" }} rows={[row]} onClose={() => closed++} onSaved={async () => {}} />
    : kind === "batch" ? <CiteGooseBatch matterId={workspaceId} manuscript={material} rows={[row]} onClose={() => closed++} onUpdated={() => {}} />
      : <CaseMaterialReader matterId={workspaceId} material={material} onClose={() => closed++} />);
  const dialog = popup(); dialog.scrollTop = 63;
  await api.hide(); expect(dialog.isConnected).toBe(true); expect(closed).toBe(0);
  await api.render(); expect(popup()).toBe(dialog); expect(dialog.scrollTop).toBe(63); expect(closed).toBe(0); expect(api.writes).toEqual([]);
});

test("an internal replacement confirmation waits silently while hidden and resumes without discarding the draft", async () => {
  let gate: InstanceType<typeof LeaveGate> | undefined;
  const api = await fixture(active => gate ? <WorkbenchLeaveDialog gate={gate} active={active} /> : null);
  gate = api.gate;
  let discarded = 0, destination = 0;
  const unregister = gate.register(() => ({ dirty: true, discard: () => { discarded++; } }));
  disposals.push(async () => { await act(async () => { unregister(); }); });
  const pending = gate.request(() => { destination++; });
  await api.render(); const dialog = popup();
  await api.hide(); expect(gate.waiting).toBe(true); expect(discarded).toBe(0); expect(destination).toBe(0);
  await api.render(); expect(popup()).toBe(dialog);
  const cancel = [...dialog.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent === "继续编辑");
  if (!cancel) throw new Error("Missing real continue-editing control");
  await act(async () => { cancel.click(); await settle(); });
  expect(await pending).toBe(false); expect(discarded).toBe(0); expect(destination).toBe(0); expect(gate.waiting).toBe(false);
});
