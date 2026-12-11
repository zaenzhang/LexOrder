import { afterAll, afterEach, expect, spyOn, test } from "bun:test";
import { Window } from "happy-dom";
import { DateCandidateSchema, RegisteredDeadlineSchema, type CaseDates, type DateCandidate } from "@legalwork/types/lexorder-dates";
import type { LegalContextView } from "@legalwork/types/lexorder-legal-context";
import { MatterFactsSchema } from "@legalwork/types/lexorder-matter";

const dom = new Window({ url: "http://synthetic-deadline.invalid" });
const restores: (() => void)[] = [];
for (const [name, value] of Object.entries({
  window: dom, document: dom.document, navigator: dom.navigator,
  HTMLElement: dom.HTMLElement, HTMLInputElement: dom.HTMLInputElement, HTMLTextAreaElement: dom.HTMLTextAreaElement, HTMLButtonElement: dom.HTMLButtonElement,
  Node: dom.Node, Element: dom.Element, Document: dom.Document, DocumentFragment: dom.DocumentFragment, Text: dom.Text, SVGElement: dom.SVGElement, ShadowRoot: dom.ShadowRoot,
  Event: dom.Event, MouseEvent: dom.MouseEvent, CustomEvent: dom.CustomEvent, FocusEvent: dom.FocusEvent, InputEvent: dom.InputEvent, KeyboardEvent: dom.KeyboardEvent, PointerEvent: dom.PointerEvent,
  MutationObserver: dom.MutationObserver, ResizeObserver: dom.ResizeObserver, getComputedStyle: dom.getComputedStyle.bind(dom),
  requestAnimationFrame: dom.requestAnimationFrame.bind(dom), cancelAnimationFrame: dom.cancelAnimationFrame.bind(dom), IS_REACT_ACT_ENVIRONMENT: true,
})) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  restores.push(() => { if (previous) Object.defineProperty(globalThis, name, previous); else Reflect.deleteProperty(globalThis, name); });
}
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { setLocale } = await import("../src/i18n");
const deadlineApi = await import("../src/lexorder/deadlines/deadline-client");
const legalApi = await import("../src/lexorder/legal-context-client");
const { personalLegalPreferenceKey } = await import("../src/lexorder/personal-preferences-client");
const { DeadlineCandidatesPanel } = await import("../src/lexorder/deadlines/deadline-candidates-panel");
const { DocumentPane } = await import("../src/react-app/domains/session/panel/document-pane");
const nativeQuery = deadlineApi.caseDeadlineQuery;

const cases = { a: "synthetic-case-a", b: "synthetic-case-b" };
function candidate(key: keyof typeof cases = "a", fields: Partial<DateCandidate> = {}): DateCandidate {
  return DateCandidateSchema.parse({
    kind: "candidate", id: key === "a" ? "10000000-0000-4000-8000-000000000001" : "10000000-0000-4000-8000-000000000002",
    workspaceId: cases[key], ruleId: "civil-defense-15d", triggerDate: "2026-12-01", title: "合成期限" + key, due: "2026-12-16",
    sourceKind: "calculation", sourceId: "20000000-0000-4000-8000-000000000001", calculatedAt: "2026-12-01T08:00:00.000Z",
    matterSnapshot: { version: 1, workspaceId: cases[key], forum: "cn-mainland", forumDetails: { kind: "court" } },
    dedupeKey: "synthetic-" + key, timeZone: "Asia/Shanghai", calendarItemId: null, createdAt: "2026-12-01T08:00:00.000Z", updatedAt: "2026-12-01T08:00:00.000Z", reviewRequired: false, reviewReason: null, history: [], ...fields,
  });
}
function context(): LegalContextView {
  return { context: { version: 1, forum: "cn-mainland", governingLaw: ["cn-mainland"], comparative: ["DE"], asOf: null,
    history: [{ at: "2026-12-07T08:00:00.000Z", from: "cn-mainland", to: "cn-mainland" }] }, calculationsNeedingReview: [] };
}
async function settle() { for (let turn = 0; turn < 12; turn++) await Promise.resolve(); await new Promise(resolve => setTimeout(resolve, 20)); }
function button(text: string, parent: ParentNode) {
  const found = [...parent.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent?.trim() === text);
  if (!found) throw new Error(`Missing ${text}: ${parent.textContent}`); return found;
}
const disposals: (() => Promise<void>)[] = [];
afterEach(async () => { for (const dispose of disposals.splice(0).reverse()) await dispose(); });
afterAll(async () => { setLocale("en"); await act(async () => { await dom.happyDOM.close(); }); for (const restore of restores.reverse()) restore(); });

async function setup(first = candidate(), twoCases = false) {
  setLocale("zh");
  const values = new Map<string, CaseDates>([[cases.a, { candidates: [first], registered: [] }], [cases.b, { candidates: [candidate("b")], registered: [] }]]);
  const client = createLegalworkServerClient({ baseUrl: "http://synthetic-deadline.invalid" });
  const query = spyOn(deadlineApi, "caseDeadlineQuery").mockImplementation((target, id) => ({ ...nativeQuery(target, id), queryFn: async () => values.get(id) ?? { candidates: [], registered: [] } }));
  const contextRead = spyOn(legalApi, "getLegalContext").mockResolvedValue(context());
  const rules = spyOn(deadlineApi, "getMatterDeadlineRules").mockResolvedValue({ forum: "cn-mainland", skill: "cn-civil-deadlines", rules: [{ id: "civil-defense-15d", name: "合成答辩期限" }] });
  const recalculate = spyOn(deadlineApi, "recalculateDeadlineCandidate").mockImplementation(async (_client, workspaceId, id, facts) => {
    const updated = candidate("a", { triggerDate: facts.triggerDate, due: "2026-12-22", reviewRequired: false, reviewReason: null });
    values.set(workspaceId, { candidates: [updated], registered: values.get(workspaceId)?.registered ?? [] });
    return { status: "calculated", candidate: updated, warnings: [] };
  });
  const register = spyOn(deadlineApi, "registerDeadlineCandidate").mockImplementation(async (_client, id) => ({ candidate: id === cases.a ? candidate() : candidate("b"), calendarItemId: "30000000-0000-4000-8000-000000000001", registeredDate: "2026-12-16", timeZone: "Asia/Shanghai", reused: false }));
  const facts = MatterFactsSchema.parse({ version: 1, parties: [], caseNumber: "（2026）合成民初1号", court: "合成法院", cause: "合成纠纷", instance: "一审", judge: "", lawyer: "" });
  const readFacts = spyOn(legalApi, "getMatterFacts").mockResolvedValue(facts);
  const saveFacts = spyOn(legalApi, "putMatterFacts").mockResolvedValue(facts);
  const fetch = spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ courts: { courts: [] }, causes: { causes: [] }, regions: { regions: [{ code: "synthetic-region", name: "合成地区" }] } }));
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  const host = document.createElement("div"), rootHost = document.createElement("div"); document.body.append(rootHost, host);
  const root = createRoot(rootHost);
  const smsRequests: { workspaceId: string; smsId: string }[] = [];
  const render = async (active = true) => { await act(async () => { root.render(<QueryClientProvider client={cache}><DocumentPane destination={active ? host : null}><div data-case="a"><DeadlineCandidatesPanel client={client} workspaceId={cases.a} active={active} onOpenSms={input => smsRequests.push(input)} /></div>{twoCases && <div data-case="b"><DeadlineCandidatesPanel client={client} workspaceId={cases.b} active={active} onOpenSms={input => smsRequests.push(input)} /></div>}</DocumentPane><button data-other-page>Other tool</button></QueryClientProvider>); await settle(); }); await act(async () => { await settle(); }); };
  disposals.push(async () => { await act(async () => { root.unmount(); await settle(); }); cache.clear(); for (const mocked of [query, contextRead, rules, recalculate, register, readFacts, saveFacts, fetch]) mocked.mockRestore(); host.remove(); rootHost.remove(); });
  await render();
  const area = (key = "a") => { const found = host.querySelector<HTMLElement>(`[data-case="${key}"]`); if (!found) throw new Error("Missing case " + key); return found; };
  return { values, cache, client, recalculate, register, rules, saveFacts, render, area, smsRequests, rootHost,
    async change(key: keyof typeof cases, value: DateCandidate) { values.set(cases[key], { candidates: [value], registered: [] }); await act(async () => { cache.setQueryData(nativeQuery(client, cases[key]).queryKey, values.get(cases[key])); await settle(); }); },
    async click(label: string, parent: ParentNode = area()) { await act(async () => { button(label, parent).click(); await settle(); }); },
  };
}

test("server-current candidates stay registerable after newer comparison history and a personal default change", async () => {
  const api = await setup(candidate(), true);
  expect(button("登记到案件日历", api.area()).disabled).toBe(false);
  expect(api.area().textContent).not.toContain("核对并重新计算");
  await act(async () => { api.cache.setQueryData(personalLegalPreferenceKey(api.client), { forum: "DE", hasOwnForum: true, source: "personal", revision: 2, writable: true, reason: null }); await settle(); });
  await api.render();
  expect(button("登记到案件日历", api.area()).disabled).toBe(false);
  expect(button("登记到案件日历", api.area("b")).disabled).toBe(false);
  expect(api.recalculate).not.toHaveBeenCalled(); expect(api.register).not.toHaveBeenCalled();
});

test("only the changed matter needs an explicit recalculation, which refreshes the same candidate without registering", async () => {
  const api = await setup(candidate(), true);
  await api.change("a", candidate("a", { reviewRequired: true, reviewReason: "本案受理机关已改变，请核对后重算。" }));
  expect(button("登记到案件日历", api.area()).disabled).toBe(true);
  expect(button("登记到案件日历", api.area("b")).disabled).toBe(false);
  expect(api.area().textContent).toContain("本案受理机关已改变");
  await api.click("核对并重新计算");
  expect(api.area().querySelector('input[type="date"]')?.getAttribute("type")).toBe("date");
  await api.click("按当前本案重新计算");
  expect(api.recalculate.mock.calls[0]?.slice(1)).toEqual([cases.a, candidate().id, { ruleId: "civil-defense-15d", triggerDate: "2026-12-01" }]);
  expect(button("登记到案件日历", api.area()).disabled).toBe(false);
  expect(api.area().textContent).toContain("2026-12-22");
  expect(api.register).not.toHaveBeenCalled();
});

test("legacy candidates without snapshots show a reason and an available review action", async () => {
  const api = await setup(candidate("a", { matterSnapshot: undefined, reviewRequired: undefined }));
  expect(api.area().textContent).toContain("缺少本案事实快照");
  expect(button("登记到案件日历", api.area()).disabled).toBe(true);
  await api.click("核对并重新计算");
  expect(button("按当前本案重新计算", api.area()).disabled).toBe(false);
});

test("missing facts retain the old candidate and open the real matter editor without silently recalculating on save", async () => {
  const api = await setup(candidate("a", { reviewRequired: true, reviewReason: "需要核实本案事实。" }));
  api.recalculate.mockResolvedValue({ status: "needs_information", message: "请核实送达材料。", missingFacts: ["明确的起算日期"] });
  await api.click("核对并重新计算"); await api.click("按当前本案重新计算");
  expect(api.area().textContent).toContain("明确的起算日期");
  expect(api.area().textContent).toContain("2026-12-16");
  expect(button("登记到案件日历", api.area()).disabled).toBe(true);
  await api.click("案件信息");
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]'); if (!dialog) throw new Error("Matter editor did not open");
  await act(async () => { await settle(); });
  await api.click("保存", dialog);
  expect(api.recalculate).toHaveBeenCalledTimes(1);
  expect(api.register).not.toHaveBeenCalled();
  expect(button("按当前本案重新计算", api.area()).disabled).toBe(false);
});

test("SMS-sourced candidates lead back to the original SMS review rather than the ordinary recalculation endpoint", async () => {
  const api = await setup(candidate("a", { sourceKind: "sms", sourceId: "b".repeat(64), reviewRequired: true, reviewReason: "原送达事实需核对。" }));
  expect(api.area().textContent).toContain("本案短信记录核对送达事实");
  expect(api.area().textContent).not.toContain("核对并重新计算");
  expect(button("登记到案件日历", api.area()).disabled).toBe(true);
  expect(api.area().textContent).toContain("粘贴法院短信");
  await api.click("粘贴法院短信");
  expect(api.smsRequests).toEqual([{ workspaceId: cases.a, smsId: "b".repeat(64) }]);
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(api.recalculate).not.toHaveBeenCalled();
});

test("hiding a deadline review closes its rule portal and preserves the unsubmitted trigger date", async () => {
  const api = await setup(candidate("a", { reviewRequired: true, reviewReason: "需要核实本案事实。" }));
  await api.click("核对并重新计算");
  const area = api.area(), field = area.querySelector<HTMLInputElement>('input[type="date"]');
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  if (!field || !setter) throw new Error("Missing confirmed trigger date");
  await act(async () => { setter.call(field, "2026-12-10"); field.dispatchEvent(new Event("input", { bubbles: true })); await settle(); });
  const trigger = area.querySelector<HTMLButtonElement>('[role="combobox"]');
  if (!trigger) throw new Error("Missing deadline rule selector");
  await act(async () => { trigger.click(); await settle(); });
  expect([...document.querySelectorAll('[role="listbox"]')].some(node => !node.closest('[hidden]'))).toBe(true);
  await api.render(false);
  const other = api.rootHost.querySelector<HTMLButtonElement>('[data-other-page]'); if (!other) throw new Error("Missing other tool");
  other.focus();
  expect([...document.querySelectorAll('[role="listbox"]')].some(node => !node.closest('[hidden]'))).toBe(false);
  await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await settle(); });
  expect(document.activeElement === other).toBe(true);
  await api.render();
  expect([...document.querySelectorAll('[role="listbox"]')].some(node => !node.closest('[hidden]'))).toBe(false);
  expect(document.activeElement === other).toBe(true);
  expect(api.area().querySelector('input[type="date"]') === field).toBe(true); expect(field.value).toBe("2026-12-10");
  expect(api.recalculate).not.toHaveBeenCalled(); expect(api.register).not.toHaveBeenCalled();
});

test("the deadline matter editor and its nested selectors stay inactive while hidden and retain all unsubmitted facts", async () => {
  const api = await setup(candidate("a", { reviewRequired: true, reviewReason: "需要核实本案事实。" }));
  await api.click("核对并重新计算"); await api.click("案件信息");
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]'); if (!dialog) throw new Error("Missing matter editor");
  const label = [...dialog.querySelectorAll('label')].find(node => node.textContent === "案号");
  const field = label?.querySelector<HTMLInputElement>('input'), setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  if (!field || !setter) throw new Error("Missing matter case number");
  await act(async () => { setter.call(field, "（2026）合成待保存第99号"); field.dispatchEvent(new Event("input", { bubbles: true })); await settle(); });
  await api.click("添加当事人", dialog);
  const choices = [...dialog.querySelectorAll<HTMLButtonElement>('[role="combobox"]')];
  expect(choices.length).toBe(4);
  for (const trigger of choices) {
    await act(async () => { trigger.click(); await settle(); });
    expect([...document.querySelectorAll('[role="listbox"]')].some(node => !node.closest('[hidden]'))).toBe(true);
    await api.render(false);
    const other = api.rootHost.querySelector<HTMLButtonElement>('[data-other-page]'); if (!other) throw new Error("Missing other tool"); other.focus();
    expect([...document.querySelectorAll('[role="dialog"], [role="listbox"]')].some(node => !node.closest('[hidden]'))).toBe(false);
    await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await settle(); });
    expect(document.activeElement === other).toBe(true);
    await api.render();
    expect(document.querySelector('[role="dialog"]') === dialog).toBe(true);
    expect([...document.querySelectorAll('[role="listbox"]')].some(node => !node.closest('[hidden]'))).toBe(false);
    expect(field.value).toBe("（2026）合成待保存第99号");
  }
  expect(api.saveFacts).not.toHaveBeenCalled(); expect(api.recalculate).not.toHaveBeenCalled(); expect(api.register).not.toHaveBeenCalled();
});

test("Home-rhythm deadline cards retain their candidate editor and registered nodes when both collections reorder", async () => {
  const first = candidate("a", { reviewRequired: true }), second = candidate("a", { id: "10000000-0000-4000-8000-000000000003", title: "另一合成期限" });
  const registered = ["30000000-0000-4000-8000-000000000001", "30000000-0000-4000-8000-000000000002"].map((id, index) => RegisteredDeadlineSchema.parse({
    kind: "registered-deadline", calendarItemId: id, title: "已登记合成期限" + index, date: "2026-12-20", timeZone: "Asia/Shanghai", revision: 1,
    createdAt: "2026-12-08T09:00:00.000Z", calculatedAt: null, calculation: null, candidate: null,
  }));
  const api = await setup(first);
  const data = { candidates: [first, second], registered };
  await act(async () => { api.values.set(cases.a, data); api.cache.setQueryData(nativeQuery(api.client, cases.a).queryKey, data); await settle(); });
  await api.click("核对并重新计算");
  const lists = [...api.area().querySelectorAll<HTMLUListElement>('ul[data-surface-motion-group]')]; expect(lists.length).toBe(2);
  const candidateList = lists[0], registeredList = lists[1]; if (!candidateList || !registeredList) throw new Error("Missing candidate or registered collection");
  const candidateNodes = [...candidateList.children], registeredNodes = [...registeredList.children];
  expect(candidateNodes.map(node => node.getAttribute('style'))).toEqual(["animation-delay: 0ms;", "animation-delay: 75ms;"]);
  const date = candidateNodes[0]?.querySelector<HTMLInputElement>('input[type="date"]'); if (!date) throw new Error("Missing retained candidate editor"); date.focus();
  const reordered = { candidates: [second, first], registered: [...registered].reverse() };
  await act(async () => { api.values.set(cases.a, reordered); api.cache.setQueryData(nativeQuery(api.client, cases.a).queryKey, reordered); await settle(); });
  expect(lists[0]?.children[1] === candidateNodes[0]).toBe(true); expect(lists[1]?.children[1] === registeredNodes[0]).toBe(true);
  expect(lists[0]?.children[1]?.querySelector('input[type="date"]') === date).toBe(true); expect(document.activeElement === date).toBe(true);
  expect(api.recalculate).not.toHaveBeenCalled(); expect(api.register).not.toHaveBeenCalled();
});

test("the deadline calculator offers only the rules of the matter's forum and reloads them when the forum changes", async () => {
  setLocale("zh");
  const client = createLegalworkServerClient({ baseUrl: "http://synthetic-deadline.invalid" });
  const query = spyOn(deadlineApi, "caseDeadlineQuery").mockImplementation((target, id) => ({ ...nativeQuery(target, id), queryFn: async () => ({ candidates: [], registered: [] }) }));
  let forum: "DE" | "FR" | "cn-mainland" = "DE";
  const contextRead = spyOn(legalApi, "getLegalContext").mockImplementation(async () => ({ context: { ...context().context, forum }, calculationsNeedingReview: [] }));
  const rules = spyOn(deadlineApi, "getMatterDeadlineRules").mockImplementation(async () => forum === "cn-mainland"
    ? { forum, skill: "cn-civil-deadlines", rules: [{ id: "civil-defense-15d", name: "合成答辩期限" }] }
    : { forum, skill: forum === "DE" ? "de-civil-deadlines" : null, rules: [] });
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  let asked = 0;
  disposals.push(async () => { await act(async () => { root.unmount(); await settle(); }); cache.clear(); for (const mocked of [query, contextRead, rules]) mocked.mockRestore(); host.remove(); });
  await act(async () => { root.render(<QueryClientProvider client={cache}><DeadlineCandidatesPanel client={client} workspaceId={cases.a} active manualRequest={1} onAskAssistant={() => { asked++; }} /></QueryClientProvider>); await settle(); });
  await act(async () => { await settle(); });
  // German forum: no rule table, so no mainland trigger events; the assistant calculates with the German skill.
  expect(host.textContent).toContain("德国的期限由助手按该地区的规则计算");
  expect(host.textContent).not.toContain("选择起算事件");
  await act(async () => { button("请助手计算期限", host).click(); await settle(); });
  expect(asked).toBe(1);
  const switchForum = async (next: typeof forum) => {
    forum = next;
    await act(async () => { await cache.invalidateQueries({ queryKey: deadlineApi.deadlineLegalContextKey(client, cases.a) }); await settle(); });
  };
  // A forum with neither rules nor a skill says so and offers nothing from another region.
  await switchForum("FR");
  expect(host.textContent).toContain("法国尚无期限规则资料");
  expect(host.textContent).not.toContain("请助手计算期限");
  expect(host.textContent).not.toContain("选择起算事件");
  // Saving the matter's forum invalidates its legal context key; the rules follow.
  await switchForum("cn-mainland");
  expect(host.textContent).toContain("选择起算事件");
  expect(host.textContent).not.toContain("尚无期限规则资料");
});
