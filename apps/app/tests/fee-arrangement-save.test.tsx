import "./fixtures/browser-dom";
import { afterEach, expect, spyOn, test } from "bun:test";
import { BillingSettingsSchema, BillingStateSchema, FeeArrangementSchema, type BillingCaseView, type SaveFeeArrangement } from "@legalwork/types/lexorder-billing";

const { act, useState } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { currentLocale, setLocale } = await import("../src/i18n");
const api = await import("../src/lexorder/billing/client");
const { FeeArrangementsPanel } = await import("../src/lexorder/billing/fee-arrangement-editor-fixui3a");
const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
async function settle() { await new Promise(resolve => setTimeout(resolve, 20)); }
function control(label: string) {
  const fieldLabel = [...document.querySelectorAll<HTMLLabelElement>("label")]
    .find(item => item.textContent === label && !item.closest("[hidden]"));
  const field = fieldLabel && document.getElementById(fieldLabel.htmlFor);
  if (!field) throw new Error("Missing field: " + label);
  return field;
}
function input(label: string) {
  const field = control(label);
  if (!(field instanceof HTMLInputElement)) throw new Error("Not an input: " + label);
  return field;
}
async function fill(label: string, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  if (!setter) throw new Error("Missing input setter");
  await act(async () => { const field = input(label); setter.call(field, value); field.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function save() {
  const form = [...document.querySelectorAll("form")].find(item => !item.closest("[hidden]"));
  if (!form) throw new Error("Missing arrangement form");
  await act(async () => { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); await settle(); });
  await act(async () => { await settle(); });
}
async function chooseNew() {
  await act(async () => { control("选择收费约定").click(); await settle(); });
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(item => item.textContent === "新建收费约定");
  if (!option) throw new Error("Missing new arrangement option");
  await act(async () => { option.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true })); option.click(); await settle(); });
}

async function fixture(refreshFails: boolean) {
  const locale = currentLocale(); setLocale("zh"); cleanups.push(async () => { setLocale(locale); });
  let state = BillingStateSchema.parse({ version: 1, revision: 0, arrangements: [], receivables: [], fapiao: [], payments: [] });
  const view: BillingCaseView = {
    state, settings: BillingSettingsSchema.parse({}), reconciliation: { receivables: [], fapiao: [], unallocatedPayments: [] },
    guidance: { status: "draft", checkedOn: "2026-12-08", national: { id: "synthetic", title: "合成说明", law: "", article: "", url: "", notes: [], tiers: [] },
      province: { code: "CN", name: "合成地区", title: "合成说明", url: "", notes: [], status: "draft", basis: [] }, restrictions: [], fapiaoBasis: [] },
  };
  const writes: SaveFeeArrangement[] = [];
  const write = spyOn(api, "saveFeeArrangement").mockImplementation(async (_client, _workspace, body) => {
    expect(body.expectedRevision).toBe(state.revision);
    writes.push(structuredClone(body));
    const previous = state.arrangements.find(item => item.id === body.arrangement.id);
    const saved = FeeArrangementSchema.parse({ ...body.arrangement, revision: (previous?.revision ?? 0) + 1,
      createdAt: previous?.createdAt ?? "2026-12-08T09:00:00Z", updatedAt: "2026-12-08T09:00:00Z" });
    state = { ...state, revision: state.revision + 1, arrangements: [...state.arrangements.filter(item => item.id !== saved.id), saved] };
    return state;
  });
  const client = createLegalworkServerClient({ baseUrl: "https://synthetic.invalid", hostToken: "synthetic-host" });
  function Harness() {
    const [current, setCurrent] = useState(view);
    return <FeeArrangementsPanel client={client} workspaceId="synthetic-case" view={current} onSaved={async () => {
      if (refreshFails) throw new Error("Synthetic refresh failure");
      setCurrent(old => ({ ...old, state }));
    }} />;
  }
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host), cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  cleanups.push(async () => { await act(async () => { root.unmount(); await settle(); }); cache.clear(); write.mockRestore(); host.remove(); });
  await act(async () => { root.render(<QueryClientProvider client={cache}><Harness /></QueryClientProvider>); await settle(); });
  return { writes, state: () => state };
}

for (const refreshFails of [false, true]) test(`saving a new fee arrangement selects its saved record and reuses its identity${refreshFails ? " after a refresh failure" : ""}`, async () => {
  const local = await fixture(refreshFails);
  await fill("收费约定名称", "合成按件收费 QA");
  await fill("委托人", "虚构委托人");
  await fill("约定金额（CNY）", "1000");
  await save();
  expect(control("选择收费约定").textContent).toContain("合成按件收费 QA");
  expect(input("收费约定名称").value).toBe("合成按件收费 QA");
  expect(input("委托人").value).toBe("虚构委托人");
  expect(input("约定金额（CNY）").value).toBe("1000.00");
  if (refreshFails) expect(document.body.textContent).toContain("保存已完成，最新收费资料暂未读取成功");
  await fill("收费约定名称", "合成按件收费 QA 已核对");
  await save();
  expect(local.writes).toHaveLength(2);
  expect(local.writes[1].arrangement.id).toBe(local.writes[0].arrangement.id);
  expect(local.state().arrangements).toHaveLength(1);
  expect(local.state().arrangements[0].title).toBe("合成按件收费 QA 已核对");
  await chooseNew();
  expect(control("选择收费约定").textContent).toContain("新建收费约定");
  expect(input("收费约定名称").value).toBe("");
  expect(input("约定金额（CNY）").value).toBe("");
  expect(local.writes).toHaveLength(2);
  await fill("收费约定名称", "合成第二份收费约定");
  await fill("委托人", "虚构委托人");
  await fill("约定金额（CNY）", "2000");
  await save();
  expect(local.writes).toHaveLength(3);
  expect(local.writes[2].arrangement.id).not.toBe(local.writes[0].arrangement.id);
  expect(local.state().arrangements).toHaveLength(2);
  expect(control("选择收费约定").textContent).toContain("合成第二份收费约定");
});
