import { afterAll, afterEach, expect, spyOn, test } from "bun:test";
import { Window } from "happy-dom";
import type { ReactNode } from "react";
import type { DocumentDraftResult, DraftingCatalog } from "../src/lexorder/drafting/drafting-client";
import type { SmsMessage } from "../src/lexorder/sms/client";
import type { ServiceRecord } from "@legalwork/types/lexorder-service";

const dom = new Window({ url: "http://synthetic-fixed-tools.invalid" });
const globals: (() => void)[] = [];
for (const [name, value] of Object.entries({
  window: dom, document: dom.document, navigator: dom.navigator,
  HTMLElement: dom.HTMLElement, HTMLInputElement: dom.HTMLInputElement,
  HTMLTextAreaElement: dom.HTMLTextAreaElement, HTMLButtonElement: dom.HTMLButtonElement,
  Node: dom.Node, Element: dom.Element, Document: dom.Document, DocumentFragment: dom.DocumentFragment,
  Text: dom.Text, SVGElement: dom.SVGElement, ShadowRoot: dom.ShadowRoot, NodeFilter: dom.NodeFilter,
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
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { setLocale } = await import("../src/i18n");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const drafting = await import("../src/lexorder/drafting/drafting-client");
const sms = await import("../src/lexorder/sms/client");
const services = await import("../src/lexorder/sms/service-records-client");
const { DraftingPanel } = await import("../src/lexorder/drafting/template-picker");
const { SmsWorkspaceContent } = await import("../src/lexorder/sms/sms-inbox");

const disposals: (() => void | Promise<void>)[] = [];
afterEach(async () => { for (const dispose of disposals.splice(0).reverse()) await dispose(); });
afterAll(async () => { setLocale("en"); await act(async () => { await dom.happyDOM.close(); }); for (const restore of globals.reverse()) restore(); });
async function settle() {
  for (let n = 0; n < 8; n++) await Promise.resolve();
  await new Promise(resolve => setTimeout(resolve, 20));
}
function deferred<T>() {
  let resolve: (value: T) => void = () => { throw new Error("Deferred promise was not initialized"); };
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve: (value: T) => resolve(value) };
}
const client = { ...createLegalworkServerClient({ baseUrl: "http://synthetic-fixed-tools.invalid" }), listWorkspaces: async () => ({ items: [] }) };
const workspaceId = "synthetic-matter";
async function mount(content: (active: boolean) => ReactNode) {
  setLocale("zh");
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  const render = async (active = true) => {
    await act(async () => { root.render(<StrictMode><QueryClientProvider client={cache}><div hidden={!active}>{content(active)}</div><button data-other-page>Other page</button></QueryClientProvider></StrictMode>); await settle(); });
    await act(async () => { await settle(); });
  };
  disposals.push(async () => { await act(async () => { root.unmount(); await settle(); }); cache.clear(); host.remove(); });
  await render();
  return { host, render, cache };
}
function button(text: string, parent: ParentNode = document) {
  const found = [...parent.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent?.trim() === text);
  if (!found) throw new Error("Missing button " + text);
  return found;
}
async function click(text: string, parent: ParentNode = document) {
  await act(async () => { button(text, parent).click(); await settle(); });
}
function field(label: string, parent: ParentNode = document) {
  const caption = [...parent.querySelectorAll("label")].find(item => item.textContent?.includes(label));
  const control = caption?.htmlFor ? document.getElementById(caption.htmlFor) : caption?.querySelector("input, textarea");
  if (!(control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement)) throw new Error("Missing field " + label);
  return control;
}
async function fill(control: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = control instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  if (!setter) throw new Error("Missing native input setter");
  await act(async () => { setter.call(control, value); control.dispatchEvent(new Event("input", { bubbles: true })); await settle(); });
}
async function submit(form: HTMLFormElement | null) {
  if (!form) throw new Error("Missing form");
  await act(async () => { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); await settle(); });
}

const catalog: DraftingCatalog = {
  resourceVersion: "synthetic-resource-v1",
  templates: [{ id: "synthetic-template", kind: "civil-complaint", version: "template-v1", title: "合成文书模板", description: "", fields: [
    { key: "party", type: "text", label: "合成人名", required: true, description: "", example: "" },
    { key: "facts", type: "multiline", label: "合成事实", required: true, description: "", example: "" },
  ] }],
  styles: [{ id: "court-common", version: "style-v1", name: "合成法院样式", description: "" }],
};
const result: DocumentDraftResult = {
  relativePath: "合成产物/测试草稿.docx", sha256: "a".repeat(64), contentId: null,
  labelStatus: "not-applicable", warnings: [], message: "文书已生成",
  fonts: { source: "unverified", title: "Synthetic", body: "Synthetic", heading1: "Synthetic", heading2: "Synthetic", letterhead: "Synthetic", signature: "Synthetic", pageNumber: "Synthetic", unverified: [] },
};
async function chooseTemplate(host: HTMLElement) {
  const selector = host.querySelector<HTMLButtonElement>('[role="combobox"]');
  if (!selector) throw new Error("Missing real template selector");
  // The template field is a search box: the arrow key opens its list.
  await act(async () => { selector.click(); selector.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); selector.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })); await settle(); });
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(item => item.textContent === "合成文书模板");
  if (!option) throw new Error("Missing template option");
  await act(async () => { option.focus(); option.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); await settle(); });
}

test("the inline drafting form keeps edits and the retry identity while hidden, and a hidden completion never opens a file", async () => {
  const read = spyOn(drafting, "listDraftingTemplates").mockResolvedValue(catalog);
  const completion = deferred<DocumentDraftResult>();
  const generate = spyOn(drafting, "createDocumentDraft")
    .mockRejectedValueOnce(new Error("synthetic interrupted response"))
    .mockImplementationOnce(() => completion.promise);
  disposals.push(() => { read.mockRestore(); generate.mockRestore(); });
  const opened: string[] = [], generated: DocumentDraftResult[] = [];
  const api = await mount(active => <DraftingPanel client={client} workspaceId={workspaceId} active={active} onOpenFile={entry => opened.push(entry.path)} onGenerated={value => generated.push(value)} />);
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  await chooseTemplate(api.host);
  const name = field("合成人名", api.host), facts = field("合成事实", api.host);
  await fill(name, "合成甲"); await fill(facts, "尚未提交的合成事实。");
  await submit(api.host.querySelector("form"));
  expect(generate).toHaveBeenCalledTimes(1);
  const first = generate.mock.calls[0]?.[2];
  expect(first?.fields).toEqual({ party: "合成甲", facts: "尚未提交的合成事实。" });
  expect(first?.draftId).toBeTruthy();
  await api.render(false); await api.render(true);
  expect(field("合成人名", api.host)).toBe(name);
  expect(name.value).toBe("合成甲"); expect(facts.value).toBe("尚未提交的合成事实。");
  await submit(api.host.querySelector("form"));
  expect(generate).toHaveBeenCalledTimes(2);
  expect(generate.mock.calls[1]?.[2]).toEqual(first);
  await api.render(false);
  await act(async () => { completion.resolve(result); await settle(); });
  expect(generated).toEqual([result]); expect(opened).toEqual([]);
  await api.render(true);
  expect(opened).toEqual([]); expect(field("合成事实", api.host).value).toBe("尚未提交的合成事实。");
});

test("an active inline drafting completion still opens the exact generated file under StrictMode", async () => {
  const read = spyOn(drafting, "listDraftingTemplates").mockResolvedValue(catalog);
  const generate = spyOn(drafting, "createDocumentDraft").mockResolvedValue(result);
  disposals.push(() => { read.mockRestore(); generate.mockRestore(); });
  const opened: string[] = [];
  const api = await mount(active => <DraftingPanel client={client} workspaceId={workspaceId} active={active} onOpenFile={entry => opened.push(entry.path)} />);
  await chooseTemplate(api.host); await fill(field("合成人名", api.host), "合成乙"); await fill(field("合成事实", api.host), "合成事实。");
  await submit(api.host.querySelector("form"));
  expect(opened).toEqual([result.relativePath]); expect(generate).toHaveBeenCalledTimes(1);
});

const message: SmsMessage = {
  sms: { sourceId: "b".repeat(64), rawText: "【合成法院】事项需律师判断。", platform: "12368", status: "draft", kind: "unknown", caseNumbers: [], documentNames: [], needsAssistant: true, basis: [], sourceLinks: [], notes: [] },
  match: { kind: "matched", workspaceId: "synthetic-other-matter", candidates: [{ workspaceId: "synthetic-other-matter", name: "合成案件乙", caseNumber: "", court: "", exact: true }], notes: [] },
  receivedAt: "2026-12-08T09:00:00.000Z", notes: [], candidates: [],
};

test("hiding the SMS workspace cancels only the assistant handoff, retaining the assigned record and unsent text", async () => {
  const assignment = deferred<{ messages: SmsMessage[] }>();
  let records = [message];
  const read = spyOn(sms, "getSmsInbox").mockImplementation(async () => ({ messages: records }));
  const assign = spyOn(sms, "assignSms").mockImplementation(() => assignment.promise);
  disposals.push(() => { read.mockRestore(); assign.mockRestore(); });
  const requests: string[] = [];
  const api = await mount(active => <SmsWorkspaceContent client={client} workspaceId={workspaceId} active={active} initialText="初始合成短信" onAskAssistant={input => requests.push(input.workspaceId)} />);
  const raw = field("法院短信原文", api.host);
  await fill(raw, "尚未提交的新短信。");
  const history = api.host.querySelector("details"); if (!history) throw new Error("Missing SMS history"); history.open = true;
  await click("交给助手识别", api.host);
  await click("确认并打开助手", document.querySelector('[role="dialog"]') ?? document);
  expect(assign).toHaveBeenCalledTimes(1);
  await api.render(false);
  expect([...document.querySelectorAll('[role="dialog"]')].some(node => !node.closest('[hidden]'))).toBe(false);
  const other = api.host.querySelector<HTMLButtonElement>("[data-other-page]"); if (!other) throw new Error("Missing other-page focus target");
  other.focus();
  records = [{ ...message, workspaceId: "synthetic-other-matter" }];
  await act(async () => { assignment.resolve({ messages: records }); await settle(); });
  expect(requests).toEqual([]); expect(document.activeElement === other).toBe(true);
  await api.render(true);
  expect(field("法院短信原文", api.host)).toBe(raw); expect(raw.value).toBe("尚未提交的新短信。");
  expect(api.host.textContent).toContain("自动归到"); expect(requests).toEqual([]);
});

test("service edits survive workspace switches and a save completed on another page does not steal focus", async () => {
  const readSms = spyOn(sms, "getSmsInbox").mockResolvedValue({ messages: [] });
  const read = spyOn(services, "getServiceRecords").mockResolvedValue({ records: [] });
  const saved = deferred<{ record: ServiceRecord }>();
  const save = spyOn(services, "saveServiceRecord").mockImplementation(() => saved.promise);
  disposals.push(() => { readSms.mockRestore(); read.mockRestore(); save.mockRestore(); });
  const api = await mount(active => <SmsWorkspaceContent client={client} workspaceId={workspaceId} active={active} showServiceRecords />);
  // Service records live on their own tab, which stays mounted.
  const tab = [...api.host.querySelectorAll<HTMLElement>('[role="tab"]')].at(-1);
  if (!tab) throw new Error("Missing service records tab");
  await act(async () => { tab.click(); await settle(); });
  const section = [...api.host.querySelectorAll<HTMLElement>('[role="tabpanel"]')].find(node => node.textContent?.includes("新增送达"));
  if (!section) throw new Error("Missing service records section");
  await click("新增送达", section);
  const name = field("文书名称", section); await fill(name, "合成送达文书");
  await api.render(false); await api.render(true);
  expect(field("文书名称", section)).toBe(name); expect(name.value).toBe("合成送达文书");
  await submit(name.closest("form")); expect(save).toHaveBeenCalledTimes(1);
  await api.render(false);
  const other = api.host.querySelector<HTMLButtonElement>("[data-other-page]"); if (!other) throw new Error("Missing other-page focus target");
  other.focus();
  await act(async () => { saved.resolve({ record: { id: "synthetic-service", status: "draft", documentName: "合成送达文书", method: "electronic", deadlineIds: [], sourceIds: [], basis: "合成资料", createdAt: "2026-12-08T09:00:00.000Z", serviceUpdatedAt: "2026-12-08T09:00:00.000Z", updatedAt: "2026-12-08T09:00:00.000Z" } }); await settle(); });
  expect(document.activeElement).toBe(other); expect(name.isConnected).toBe(false);
});
