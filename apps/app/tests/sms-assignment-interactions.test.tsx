import { afterAll, afterEach, expect, spyOn, test } from "bun:test";
import { Window } from "happy-dom";
import type { SmsCandidate, SmsMessage } from "../src/lexorder/sms/client";
import type { LegalworkWorkspaceInfo } from "../src/app/lib/legalwork-server";

const dom = new Window({ url: "http://synthetic-sms.invalid" });
const restoreGlobals: (() => void)[] = [];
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
  restoreGlobals.push(() => { if (previous) Object.defineProperty(globalThis, name, previous); else Reflect.deleteProperty(globalThis, name); });
}
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { setLocale } = await import("../src/i18n");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const smsApi = await import("../src/lexorder/sms/client");
const { SmsInbox } = await import("../src/lexorder/sms/sms-inbox");

const sourceId = "a".repeat(64);
const matterA = { id: "synthetic-a", name: "虚构案件甲", path: "/synthetic/a", preset: "starter", workspaceType: "local" } satisfies LegalworkWorkspaceInfo;
const matterB = { ...matterA, id: "synthetic-b", name: "虚构案件乙", path: "/synthetic/b" };

function message(matched = true, assigned?: string, candidates: SmsCandidate[] = []): SmsMessage {
  return {
    sms: { sourceId, rawText: "【合成法院】（2026）合成乙民初2号，相关事项请核实。", platform: "12368", status: "draft", kind: "unknown", caseNumber: "（2026）合成乙民初2号", caseNumbers: ["（2026）合成乙民初2号"], documentNames: [], needsAssistant: true, basis: [], sourceLinks: [], notes: [] },
    match: { kind: matched ? "matched" : "selection", ...(matched ? { workspaceId: matterB.id } : {}), candidates: [
      { workspaceId: matterB.id, name: matterB.name, caseNumber: "（2026）合成乙民初2号", court: "合成法院", exact: matched },
      { workspaceId: matterA.id, name: matterA.name, caseNumber: "（2026）合成甲民初1号", court: "合成法院", exact: false },
    ], notes: [] },
    ...(assigned ? { workspaceId: assigned } : {}), candidates, receivedAt: "2026-12-07T08:00:00.000Z", notes: [],
  };
}

function staleCandidate(): SmsCandidate {
  return { id: "synthetic-candidate", workspaceId: matterA.id, kind: "deadline", title: "合成上诉期限", date: "2026-12-20", sourceId, sourceIds: [sourceId], dedupeKey: "synthetic-deadline", status: "draft", state: "pending", reviewRequired: true, reviewReason: "送达事实已更新，请复核。", basis: [], sourceLinks: [], notes: [], history: [] };
}

async function settle() {
  for (let turn = 0; turn < 12; turn++) await Promise.resolve();
  await new Promise(resolve => setTimeout(resolve, 20));
  for (let turn = 0; turn < 12; turn++) await Promise.resolve();
}
function button(text: string, parent: ParentNode = document) {
  const found = [...parent.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent?.trim() === text);
  if (!found) throw new Error(`Missing button ${text}: ${parent.textContent}`);
  return found;
}
const cleanup: (() => Promise<void>)[] = [];
afterEach(async () => { for (const dispose of cleanup.splice(0).reverse()) await dispose(); });
afterAll(async () => { setLocale("en"); await act(async () => { await dom.happyDOM.close(); }); for (const restore of restoreGlobals.reverse()) restore(); });

async function setup(input = message(), initialHistory: SmsMessage[] = []) {
  setLocale("zh");
  let saved = initialHistory;
  const parse = spyOn(smsApi, "parseSms").mockResolvedValue({ messages: [input] });
  const inbox = spyOn(smsApi, "getSmsInbox").mockImplementation(async () => ({ messages: saved }));
  const assign = spyOn(smsApi, "assignSms").mockImplementation(async (_client, id, workspaceId) => {
    const confirmed = { ...input, workspaceId };
    saved = [confirmed];
    return { messages: [confirmed] };
  });
  const review = spyOn(smsApi, "reviewSms").mockImplementation(async () => {
    const candidate = { ...staleCandidate(), date: "2026-12-25", reviewRequired: false, reviewReason: null };
    saved = [message(true, matterA.id, [candidate])];
    return { candidate };
  });
  const register = spyOn(smsApi, "registerSms").mockImplementation(async () => {
    const candidate = { ...staleCandidate(), date: "2026-12-25", state: "registered", reviewRequired: false, reviewReason: null } satisfies SmsCandidate;
    saved = [message(true, matterA.id, [{ ...candidate, calendarItemId: "synthetic-calendar-item" }])];
    return { candidate, calendarItemId: "synthetic-calendar-item" };
  });
  const client = { ...createLegalworkServerClient({ baseUrl: "http://synthetic-sms.invalid" }), listWorkspaces: async () => ({ items: [matterA, matterB] }) };
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  const requests: { sourceId: string; rawText: string; workspaceId: string }[] = [];
  const calendarRequests: { workspaceId: string; itemId: string; day: string; smsId: string; candidateId: string }[] = [];
  await act(async () => { root.render(<QueryClientProvider client={cache}><SmsInbox client={client} workspaceId={matterA.id} onAskAssistant={request => requests.push(request)} onOpenCalendar={request => calendarRequests.push(request)} /></QueryClientProvider>); await settle(); });
  await act(async () => { await settle(); });
  cleanup.push(async () => { await act(async () => { root.unmount(); await settle(); }); cache.clear(); for (const mock of [parse, inbox, assign, review, register]) mock.mockRestore(); host.remove(); });
  const api = {
    parse, inbox, assign, review, register, requests, calendarRequests, host,
    async click(text: string, parent: ParentNode = document) { await act(async () => { button(text, parent).click(); await settle(); }); },
    async parseText() {
      const field = host.querySelector("textarea");
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
      if (!field || !setter) throw new Error("SMS textarea missing");
      await act(async () => { setter.call(field, input.sms.rawText); field.dispatchEvent(new Event("input", { bubbles: true })); await settle(); });
      const form = host.querySelector("form"); if (!form) throw new Error("SMS parse form missing");
      await act(async () => { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); await settle(); });
    },
    dialog() { const node = document.querySelector<HTMLElement>('[role="dialog"]'); if (!node) throw new Error("Assignment dialog missing"); return node; },
    async choose(label: string) {
      const trigger = api.dialog().querySelector<HTMLButtonElement>('[role="combobox"]');
      if (!trigger) throw new Error("Matter selector missing");
      await act(async () => { trigger.click(); await settle(); });
      const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(item => item.textContent?.includes(label));
      if (!option) throw new Error("Matter option missing: " + label);
      await act(async () => { option.focus(); await settle(); });
      await act(async () => { option.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); await settle(); });
      expect(trigger.textContent).toContain(label);
    },
  };
  return api;
}

test("a matched other matter is shown before opening a draft, and cancellation leaves it unassigned", async () => {
  const api = await setup();
  await api.parseText();
  expect(api.parse.mock.calls[0]?.[3]).toBe(true);
  expect(api.host.textContent).toContain("匹配到的案件 · 虚构案件乙");
  expect(api.assign).not.toHaveBeenCalled();
  await api.click("交给助手识别");
  expect(api.dialog().textContent).toContain("虚构案件乙");
  expect(api.requests).toHaveLength(0);
  await api.click("取消", api.dialog());
  expect(document.activeElement?.textContent?.trim()).toBe("交给助手识别");
  expect(api.requests).toHaveLength(0);
  expect(api.assign).not.toHaveBeenCalled();
  expect(api.register).not.toHaveBeenCalled();
  expect(api.host.textContent).toContain("匹配到的案件 · 虚构案件乙");
});

test("confirming the matched matter assigns it first and opens the assistant in B rather than the current A", async () => {
  const api = await setup();
  await api.parseText(); await api.click("交给助手识别");
  await api.click("确认并打开助手", api.dialog());
  expect(api.assign.mock.calls[0]?.[2]).toBe(matterB.id);
  expect(api.requests).toEqual([{ sourceId, rawText: message().sms.rawText, workspaceId: matterB.id }]);
  expect(api.register).not.toHaveBeenCalled();
});

test("an explicit correction uses the assignment response and the selected A for the draft", async () => {
  const api = await setup();
  await api.parseText(); await api.click("交给助手识别");
  await api.choose(matterA.name);
  await api.click("确认并打开助手", api.dialog());
  expect(api.assign.mock.calls[0]?.[2]).toBe(matterA.id);
  expect(api.requests[0]?.workspaceId).toBe(matterA.id);
  expect(api.register).not.toHaveBeenCalled();
});

test("unmatched SMS never adopts the current matter until a lawyer selects one", async () => {
  const api = await setup(message(false));
  await api.parseText(); await api.click("交给助手识别");
  expect(button("确认并打开助手", api.dialog()).disabled).toBe(true);
  await api.click("确认并打开助手", api.dialog());
  expect(api.assign).not.toHaveBeenCalled(); expect(api.requests).toHaveLength(0);
  await api.click("取消", api.dialog());
  expect(api.host.textContent).toContain("尚未归案");
});

test("a mismatched assignment response cannot silently open a draft in either matter", async () => {
  const api = await setup();
  api.assign.mockResolvedValue({ messages: [message(true, matterA.id)] });
  await api.parseText(); await api.click("交给助手识别");
  await api.click("确认并打开助手", api.dialog());
  expect(api.requests).toHaveLength(0);
  expect(api.dialog().textContent).toContain("归案结果未确认");
});

test("closing while an explicitly confirmed assignment is pending does not later open an unwanted chat", async () => {
  const api = await setup();
  let resolve!: (value: { messages: SmsMessage[] }) => void;
  api.assign.mockImplementation(() => new Promise(accept => { resolve = accept; }));
  await api.parseText(); await api.click("交给助手识别");
  await api.click("确认并打开助手", api.dialog());
  await api.click("取消", api.dialog());
  await act(async () => { resolve({ messages: [message(true, matterB.id)] }); await settle(); });
  expect(api.requests).toHaveLength(0);
  expect(api.register).not.toHaveBeenCalled();
});

test("already assigned history stays in its original matter and offers no silent reassignment", async () => {
  const api = await setup(message(true, matterB.id));
  await api.parseText(); await api.click("交给助手识别");
  expect(api.dialog().textContent).toContain("已归到案件 · 虚构案件乙");
  expect(api.dialog().querySelector('[role="combobox"]')).toBeNull();
  await api.click("确认并打开助手", api.dialog());
  expect(api.assign).not.toHaveBeenCalled();
  expect(api.requests[0]?.workspaceId).toBe(matterB.id);
});

test("stale SMS candidates have an actionable recalculation and only the refreshed candidate can register", async () => {
  const api = await setup(message(), [message(true, matterA.id, [staleCandidate()])]);
  const history = api.host.querySelector("details");
  if (history) history.open = true;
  expect(button("登记到日历", api.host).disabled).toBe(true);
  await api.click("按本案资料重新核算");
  expect(api.review.mock.calls[0]?.slice(1)).toEqual(["synthetic-candidate", matterA.id]);
  expect(button("登记到日历", api.host).disabled).toBe(false);
  expect(api.host.textContent).toContain("2026-12-25");
  await api.click("登记到日历");
  expect(api.register.mock.calls[0]?.slice(1)).toEqual(["synthetic-candidate", matterA.id]);
});

test("missing facts keep registration blocked and a failed review can be retried after correction", async () => {
  const api = await setup(message(), [message(true, matterA.id, [staleCandidate()])]);
  api.review.mockRejectedValueOnce(new Error("请补齐送达日期后重新核算。"));
  await api.click("按本案资料重新核算");
  expect(api.host.textContent).toContain("请补齐送达日期");
  expect(button("登记到日历", api.host).disabled).toBe(true);
  expect(button("按本案资料重新核算", api.host).disabled).toBe(false);
  await api.click("按本案资料重新核算");
  expect(button("登记到日历", api.host).disabled).toBe(false);
  expect(api.review).toHaveBeenCalledTimes(2);
  expect(api.register).not.toHaveBeenCalled();
});

test("successful registration offers the returned calendar id before the inbox refresh finishes", async () => {
  const pending = { ...staleCandidate(), reviewRequired: false, reviewReason: null };
  const api = await setup(message(), [message(true, matterA.id, [pending])]);
  let release!: (response: { messages: SmsMessage[] }) => void;
  api.inbox.mockImplementation(() => new Promise(resolve => { release = resolve; }));
  await api.click("登记到日历");
  expect(api.register).toHaveBeenCalledTimes(1);
  await api.click("打开日历项");
  expect(api.calendarRequests).toEqual([{ workspaceId: matterA.id, itemId: "synthetic-calendar-item", day: "2026-12-25", smsId: sourceId, candidateId: pending.id }]);
  await act(async () => { release({ messages: [message(true, matterA.id, [{ ...pending, state: "registered", calendarItemId: "synthetic-calendar-item" }])] }); await settle(); });
});

test("reopened registered SMS uses its persisted calendar id and preserves the hearing's local day", async () => {
  const registered: SmsCandidate = { ...staleCandidate(), kind: "hearing", date: "2026-12-20T09:30:00+08:00", state: "registered", calendarItemId: "synthetic-original-item", reviewRequired: false, reviewReason: null };
  const api = await setup(message(), [message(true, matterA.id, [registered])]);
  await api.click("打开日历项");
  expect(api.calendarRequests).toEqual([{ workspaceId: matterA.id, itemId: registered.calendarItemId, day: "2026-12-20", smsId: sourceId, candidateId: registered.id }]);
  expect(api.register).not.toHaveBeenCalled();
});

test("two undated deadline candidates remain disabled and cannot open or create calendar items", async () => {
  const candidates = ["one", "two"].map(id => ({ ...staleCandidate(), id, dedupeKey: id, date: null, reviewRequired: false, reviewReason: null }));
  const api = await setup(message(), [message(true, matterA.id, candidates)]);
  const registration = [...api.host.querySelectorAll<HTMLButtonElement>("button")].filter(item => item.textContent?.trim() === "登记到日历");
  expect(registration).toHaveLength(2);
  expect(registration.every(item => item.disabled)).toBe(true);
  await act(async () => registration.forEach(item => item.click()));
  expect(api.register).not.toHaveBeenCalled();
  expect(api.calendarRequests).toEqual([]);
});
