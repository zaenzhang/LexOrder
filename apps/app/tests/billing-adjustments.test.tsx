import "./fixtures/browser-dom";
import { afterEach, expect, spyOn, test } from "bun:test";
import { randomUUID } from "node:crypto";
import {
  BillingReceivableCreditSchema, BillingReceivableSchema, BillingSettingsSchema, BillingStateSchema,
  CreditReceivableSchema, FeeArrangementSchema, FeeArrangementTerminationSchema,
  TerminateFeeArrangementSchema, VoidReceivableCreditSchema, type BillingCaseView,
} from "@legalwork/types/lexorder-billing";

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider, useQuery } = await import("@tanstack/react-query");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { currentLocale, setLocale } = await import("../src/i18n");
const { AgreementHistory, ReceivableCredits } = await import("../src/lexorder/billing/adjustments-panel");
const { billingQueryKey, getBillingCase } = await import("../src/lexorder/billing/client");
const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
const settle = () => new Promise(resolve => setTimeout(resolve, 20));

function findButton(label: string) {
  return [...document.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent?.trim() === label);
}
function button(label: string) {
  const found = findButton(label);
  if (!found) throw new Error("Missing button: " + label);
  return found;
}
function form(label: string) {
  const found = button(label).form;
  if (!found) throw new Error("Missing form: " + label);
  return found;
}
function control(form: HTMLFormElement, label: string) {
  const fieldLabel = [...form.querySelectorAll<HTMLLabelElement>("label")].find(item => item.textContent === label);
  const field = fieldLabel && document.getElementById(fieldLabel.htmlFor);
  if (!field) throw new Error("Missing field: " + label);
  return field;
}
function input(form: HTMLFormElement, label: string) {
  const field = control(form, label);
  if (!(field instanceof HTMLInputElement)) throw new Error("Not an input: " + label);
  return field;
}
async function fill(form: HTMLFormElement, label: string, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  if (!setter) throw new Error("Missing input setter");
  await act(async () => { const field = input(form, label); setter.call(field, value); field.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function choose(form: HTMLFormElement, label: string, value: string) {
  await act(async () => { control(form, label).click(); await settle(); });
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(item => item.textContent === value);
  if (!option) throw new Error("Missing option: " + value);
  await act(async () => { option.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true })); option.click(); await settle(); });
}
/** Use the native button activation; dispatching submit would hide the original defect. */
async function click(label: string) {
  await act(async () => { button(label).click(); await settle(); });
  await act(async () => { await settle(); });
}

type RecordedRequest = { path: string; method: string; body: unknown };
async function fixture(withCredit = false) {
  const locale = currentLocale(); setLocale("zh"); cleanups.push(() => setLocale(locale));
  const agreement = FeeArrangementSchema.parse({ id: randomUUID(), revision: 2, title: "合成收费约定", clientName: "合成委托人", currency: "CNY",
    mode: "hourly", hourly: { rate: "1000.00" }, fixed: null, contingency: null, signedOn: "2026-03-01", notes: "合成条款",
    createdAt: "2026-03-01T09:00:00Z", updatedAt: "2026-03-02T09:00:00Z" });
  const receivable = (description: string, amount: string) => {
    const id = randomUUID();
    return BillingReceivableSchema.parse({ id, arrangementId: agreement.id, arrangementRevision: 2, arrangementSnapshot: agreement,
      description, currency: "CNY", amount, issuedOn: "2026-03-03", dueOn: "2026-03-20", createdAt: "2026-03-03T09:00:00Z",
      calculation: { total: amount, previouslyAssessed: "0.00", lines: [], notes: [] },
      request: { id, expectedRevision: 2, arrangementId: agreement.id, description, issuedOn: "2026-03-03", dueOn: "2026-03-20",
        totalMinutes: 60, completedStageIds: [], resultAmount: "0.00", triggerMet: false, referenceRealizedAmount: null, otherServiceFees: "0.00" },
      voidedAt: null, voidReason: "" });
  };
  const first = receivable("合成应收甲", "1000.00"), second = receivable("合成应收乙", "500.00");
  const priorCredit = BillingReceivableCreditSchema.parse({ id: randomUUID(), receivableId: first.id, currency: "CNY", amount: "100.00",
    occurredOn: "2026-03-04", reason: "合成旧冲减", createdAt: "2026-03-04T09:00:00Z", voidedOn: null, voidReason: "" });
  let state = BillingStateSchema.parse({ version: 1, revision: 7, arrangements: [agreement], receivables: [first, second],
    fapiao: [], payments: [], credits: withCredit ? [priorCredit] : [] });
  const view = (): BillingCaseView => ({ state, settings: BillingSettingsSchema.parse({}),
    reconciliation: { receivables: [], fapiao: [], unallocatedPayments: [] },
    guidance: { status: "draft", checkedOn: "2026-12-08", national: { id: "synthetic", title: "合成参考", law: "", article: "", url: "", notes: [], tiers: [] },
      province: { code: "CN", name: "合成地区", title: "合成参考", url: "", notes: [], status: "draft", basis: [] }, restrictions: [], fapiaoBasis: [] } });
  const base = "/lexorder/workspaces/synthetic-adjustment-case/billing";
  const requests: RecordedRequest[] = [], writes: RecordedRequest[] = [];
  let readsToFail = 0;
  const transport = spyOn(globalThis, "fetch").mockImplementation(async (resource, init) => {
    const request = new Request(resource, init), url = new URL(request.url);
    if (url.origin !== "https://synthetic-adjustments.invalid") throw new Error("External requests are forbidden in this fixture");
    const body: unknown = request.method === "GET" ? undefined : await request.json();
    const call = { path: url.pathname, method: request.method, body }; requests.push(call);
    if (request.method === "GET" && url.pathname === base) {
      if (readsToFail > 0) { readsToFail--; return Response.json({ code: "synthetic_refresh_failed", message: "合成核验：读取暂时失败" }, { status: 503 }); }
      return Response.json(view());
    }
    writes.push(call);
    if (request.method !== "POST") throw new Error("Unexpected billing method");
    if (url.pathname === base + "/arrangements/terminate") {
      const input = TerminateFeeArrangementSchema.parse(body);
      if (input.expectedRevision !== state.revision) return Response.json({ code: "billing_revision_conflict", message: "合成核验：账务版本已变化" }, { status: 409 });
      const { expectedRevision: _revision, ...record } = input;
      state = { ...state, revision: state.revision + 1, terminations: [...state.terminations,
        FeeArrangementTerminationSchema.parse({ ...record, arrangementRevision: agreement.revision, createdAt: "2026-03-05T09:00:00Z" })] };
    } else if (url.pathname === base + "/receivables/credit") {
      const input = CreditReceivableSchema.parse(body);
      if (input.amount === "9999.99") return Response.json({ code: "billing_credit_amount", message: "合成核验：冲减金额超过可冲减余额" }, { status: 400 });
      if (input.expectedRevision !== state.revision) return Response.json({ code: "billing_revision_conflict", message: "合成核验：账务版本已变化" }, { status: 409 });
      const { expectedRevision: _revision, ...record } = input;
      state = { ...state, revision: state.revision + 1, credits: [...state.credits,
        BillingReceivableCreditSchema.parse({ ...record, currency: "CNY", createdAt: "2026-03-05T09:00:00Z", voidedOn: null, voidReason: "" })] };
    } else if (url.pathname === base + "/receivables/credit/void") {
      const input = VoidReceivableCreditSchema.parse(body);
      if (input.expectedRevision !== state.revision) return Response.json({ code: "billing_revision_conflict", message: "合成核验：账务版本已变化" }, { status: 409 });
      state = { ...state, revision: state.revision + 1,
        credits: state.credits.map(item => item.id === input.id ? { ...item, voidedOn: input.occurredOn, voidReason: input.reason } : item) };
    } else throw new Error("Unexpected billing endpoint: " + url.pathname);
    return Response.json(state);
  });
  cleanups.push(() => transport.mockRestore());
  const client = createLegalworkServerClient({ baseUrl: "https://synthetic-adjustments.invalid", hostToken: "synthetic-host" });
  function Harness() {
    const billing = useQuery({ queryKey: billingQueryKey(client, "case", "synthetic-adjustment-case"),
      queryFn: ({ signal }) => getBillingCase(client, "synthetic-adjustment-case", signal) });
    const refresh = async () => { const result = await billing.refetch(); if (result.isError) throw result.error; };
    return <><button type="button" onClick={() => void billing.refetch()}>刷新账务</button>{billing.data && <>
      <AgreementHistory client={client} workspaceId="synthetic-adjustment-case" view={billing.data} arrangementId={agreement.id} onSaved={refresh} />
      <ReceivableCredits client={client} workspaceId="synthetic-adjustment-case" view={billing.data} onSaved={refresh} />
    </>}</>;
  }
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host), queries = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  cleanups.push(async () => { await act(async () => root.unmount()); queries.clear(); host.remove(); });
  await act(async () => { root.render(<QueryClientProvider client={queries}><Harness /></QueryClientProvider>); await settle(); });
  await act(async () => { await settle(); });
  await act(async () => {
    for (const details of host.querySelectorAll<HTMLDetailsElement>("details")) {
      if (details.open) continue;
      const summary = details.querySelector<HTMLElement>(":scope > summary");
      summary?.click();
    }
  });
  return { requests, writes, base, agreement, first, second, priorCredit, state: () => state,
    failNextRead: () => { readsToFail++; } };
}

async function prepareTermination() {
  const target = form("登记终止");
  await fill(target, "事实日期", "2026-03-05"); await fill(target, "原因", "合成核验：双方终止委托");
}
async function prepareCredit(local: Awaited<ReturnType<typeof fixture>>, amount = "125.50") {
  const target = form("登记应收冲减");
  await choose(target, "选择原应收", `${local.second.description} · ${local.second.currency} ${local.second.amount}`);
  await fill(target, "冲减金额 (CNY)", amount); await fill(target, "事实日期", "2026-03-06"); await fill(target, "原因", "合成核验：协商减免");
  return target;
}
async function prepareReversal() {
  const target = form("撤销误录冲减");
  await choose(target, "选择冲减记录", "2026-03-04 · CNY 100.00 · 合成旧冲减");
  await fill(target, "撤销事实日期", "2026-03-07"); await fill(target, "撤销原因", "合成核验：原冲减误录");
}

test("clicking Record termination sends one scoped CAS request and retains existing debt", async () => {
  const local = await fixture(); await prepareTermination(); await click("登记终止");
  expect(local.writes).toHaveLength(1);
  expect(local.writes[0]).toMatchObject({ method: "POST", path: local.base + "/arrangements/terminate" });
  const body = TerminateFeeArrangementSchema.parse(local.writes[0]?.body);
  expect(body).toEqual({ id: expect.any(String), expectedRevision: 7, arrangementId: local.agreement.id, occurredOn: "2026-03-05", reason: "合成核验：双方终止委托" });
  expect(body.id).not.toBe(local.agreement.id);
  expect(local.state().terminations[0]?.id).toBe(body.id);
  expect(local.state().receivables).toEqual([local.first, local.second]);
  expect(document.body.textContent).toContain("终止事实已保存。");
});

test("clicking Record credit sends the selected receivable, exact amount, date, reason and CAS once", async () => {
  const local = await fixture(); await prepareCredit(local); await click("登记应收冲减");
  expect(local.writes).toHaveLength(1);
  expect(local.writes[0]).toMatchObject({ method: "POST", path: local.base + "/receivables/credit" });
  const body = CreditReceivableSchema.parse(local.writes[0]?.body);
  expect(body).toEqual({ id: expect.any(String), expectedRevision: 7, receivableId: local.second.id, amount: "125.50", occurredOn: "2026-03-06", reason: "合成核验：协商减免" });
  expect(body.id).not.toBe(local.second.id);
  expect(local.state().credits[0]?.id).toBe(body.id);
  expect(document.body.textContent).toContain("冲减已保存；原应收和票款记录仍保留。");
});

test("clicking Reverse credit uses the original credit ID and sends one CAS correction request", async () => {
  const local = await fixture(true); await prepareReversal(); await click("撤销误录冲减");
  expect(local.writes).toHaveLength(1);
  expect(local.writes[0]).toEqual({ method: "POST", path: local.base + "/receivables/credit/void",
    body: { expectedRevision: 7, id: local.priorCredit.id, occurredOn: "2026-03-07", reason: "合成核验：原冲减误录" } });
  expect(local.state().credits[0]).toMatchObject({ ...local.priorCredit, voidedOn: "2026-03-07", voidReason: "合成核验：原冲减误录" });
  expect(document.body.textContent).toContain("已撤销");
  expect(document.body.textContent).toContain("合成核验：原冲减误录");
});

test("a service-rejected credit retains input and error; unchanged retry reuses its ID, an edit starts a new request", async () => {
  const local = await fixture(), target = await prepareCredit(local, "9999.99");
  await click("登记应收冲减");
  expect(local.writes).toHaveLength(1);
  expect(input(target, "冲减金额 (CNY)").value).toBe("9999.99");
  expect(input(target, "事实日期").value).toBe("2026-03-06");
  expect(input(target, "原因").value).toBe("合成核验：协商减免");
  expect(document.querySelector('[role="alert"]')?.textContent).toContain("合成核验：冲减金额超过可冲减余额");
  expect(local.state().revision).toBe(7);
  expect(local.state().credits).toHaveLength(0);
  await click("登记应收冲减");
  expect(local.writes).toHaveLength(2);
  expect(local.writes[1]?.body).toEqual(local.writes[0]?.body);
  await fill(target, "冲减金额 (CNY)", "125.50"); await click("登记应收冲减");
  expect(local.writes).toHaveLength(3);
  const failed = CreditReceivableSchema.parse(local.writes[0]?.body), corrected = CreditReceivableSchema.parse(local.writes[2]?.body);
  expect(corrected.id).not.toBe(failed.id);
  expect(corrected.expectedRevision).toBe(7);
  expect(corrected.receivableId).toBe(local.second.id);
  expect(corrected.amount).toBe("125.50");
  expect(local.state().credits).toHaveLength(1);
  expect(input(target, "冲减金额 (CNY)").value).toBe("");
  expect(document.querySelector('[role="alert"]')).toBeNull();
});

for (const action of ["termination", "credit", "reversal"]) test(`${action}: a failed post-save refresh never repeats the successful write`, async () => {
  const local = await fixture(action === "reversal");
  const label = action === "termination" ? "登记终止" : action === "credit" ? "登记应收冲减" : "撤销误录冲减";
  if (action === "termination") await prepareTermination();
  else if (action === "credit") await prepareCredit(local);
  else await prepareReversal();
  local.failNextRead(); await click(label);
  expect(local.writes).toHaveLength(1);
  expect(local.state().revision).toBe(8);
  expect(document.body.textContent).toContain("本次写入已完成，但随后读取账务失败");
  const again = findButton(label);
  if (again) await act(async () => { again.click(); await settle(); });
  expect(local.writes).toHaveLength(1);
  await click("刷新账务");
  expect(local.writes).toHaveLength(1);
  expect(local.requests.filter(call => call.method === "GET")).toHaveLength(3);
  expect(document.body.textContent).not.toContain("本次写入已完成，但随后读取账务失败");
  expect(local.state().revision).toBe(8);
});
