import "./fixtures/browser-dom";
import { afterEach, expect, spyOn, test } from "bun:test";
import { BillingSettingsSchema, BillingStateSchema, FeeArrangementSchema, type BillingCaseView, type SaveFeeArrangement } from "@legalwork/types/lexorder-billing";

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { currentLocale, setLocale } = await import("../src/i18n");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const api = await import("../src/lexorder/billing/client");
const { BillingPanel } = await import("../src/lexorder/billing/billing-panel-fixui3a");
const { BillingSettingsSection } = await import("../src/lexorder/billing/settings-section");
const { BillingError, SourceLink, moneyText, percentageBps } = await import("../src/lexorder/billing/ui");
const { billingText } = await import("../src/lexorder/billing/billing-copy");
const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
const settle = () => new Promise(resolve => setTimeout(resolve, 20));

function control(label: string) {
  const fieldLabel = [...document.querySelectorAll<HTMLLabelElement>("label")]
    .find(item => item.textContent === label && !item.closest("[hidden]"));
  const field = fieldLabel && document.getElementById(fieldLabel.htmlFor);
  if (!field) throw new Error("Missing visible field: " + label);
  return field;
}
function input(label: string) {
  const field = control(label);
  if (!(field instanceof HTMLInputElement)) throw new Error("Not an input: " + label);
  return field;
}
function choiceText(label: string) { return control(label).querySelector('[data-slot="select-value"]')?.textContent; }
function button(label: string) {
  const result = [...document.querySelectorAll<HTMLButtonElement>("button")]
    .find(item => item.textContent?.trim() === label && !item.closest("[hidden]"));
  if (!result) throw new Error("Missing visible button: " + label);
  return result;
}
async function click(label: string) { await act(async () => { button(label).click(); await settle(); }); }
async function choose(label: string, value: string) {
  await act(async () => { control(label).click(); await settle(); });
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(item => item.textContent === value);
  if (!option) throw new Error("Missing option: " + value);
  await act(async () => { option.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true })); option.click(); await settle(); });
}
async function fill(label: string, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  if (!setter) throw new Error("Missing native input setter");
  await act(async () => { const field = input(label); setter.call(field, value); field.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function language(locale: "zh" | "en" | "de") { await act(async () => { setLocale(locale); await settle(); }); }
async function submit(label: string) {
  const form = button(label).form;
  if (!form) throw new Error("Missing form for " + label);
  await act(async () => { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); await settle(); });
  await act(async () => { await settle(); });
}

async function fixture(initialLocale: "zh" | "en" | "de", settingsOnly = false) {
  const previous = currentLocale(); setLocale(initialLocale); cleanups.push(() => setLocale(previous));
  let state = BillingStateSchema.parse({ version: 1, revision: 0, arrangements: [], receivables: [], fapiao: [], payments: [] });
  const settings = BillingSettingsSchema.parse({ firmName: "合成律所", firmTaxId: "SYNTHETIC-TAX", invoiceItemName: "合成法律服务" });
  const view = (): BillingCaseView => ({ state, settings, reconciliation: { receivables: [], fapiao: [], unallocatedPayments: [] },
    guidance: { status: "draft", checkedOn: "2026-12-08", national: { id: "synthetic", title: "合成参考", law: "合成规则", article: "1", url: "https://example.invalid/synthetic", notes: ["合成来源原文：约定条件必须核对。"], tiers: [] },
      province: { code: "CN", name: "合成地区", title: "合成参考", url: "", notes: [], status: "draft", basis: [] }, restrictions: [], fapiaoBasis: [] } });
  const writes: SaveFeeArrangement[] = [];
  const read = spyOn(api, "getBillingCase").mockImplementation(async () => view());
  const readSettings = spyOn(api, "getBillingSettings").mockResolvedValue(settings);
  const write = spyOn(api, "saveFeeArrangement").mockImplementation(async (_client, _workspace, body) => {
    writes.push(structuredClone(body));
    const saved = FeeArrangementSchema.parse({ ...body.arrangement, revision: 1, createdAt: "2026-12-08T09:00:00Z", updatedAt: "2026-12-08T09:00:00Z" });
    state = { ...state, revision: state.revision + 1, arrangements: [saved] };
    return state;
  });
  const invoice = spyOn(api, "requestFapiao").mockImplementation(async () => { throw new Error("Invalid tax rate must not reach the service"); });
  const payment = spyOn(api, "recordPayment").mockImplementation(async () => { throw new Error("A refund without an original receipt must not reach the service"); });
  cleanups.push(() => { read.mockRestore(); readSettings.mockRestore(); write.mockRestore(); invoice.mockRestore(); payment.mockRestore(); });
  const client = createLegalworkServerClient({ baseUrl: "https://synthetic-billing.invalid", hostToken: "synthetic-host" });
  // A mainland matter: its region lists the fee reference, so the guidance notes are shown.
  const profile = spyOn(client, "lexorder").mockResolvedValue({ jurisdiction: "cn-mainland", source: "matter", timeZone: "Asia/Shanghai", practice: { projectEntries: ["fee-reference"] }, hidden: {} });
  cleanups.push(() => profile.mockRestore());
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host), queries = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  cleanups.push(async () => { await act(async () => root.unmount()); queries.clear(); host.remove(); });
  await act(async () => { root.render(<QueryClientProvider client={queries}>{settingsOnly ? <BillingSettingsSection client={client} /> : <BillingPanel client={client} workspaceId="synthetic-case" />}</QueryClientProvider>); await settle(); });
  await act(async () => { await settle(); });
  return { writes, invoice, payment };
}

test("switching Chinese → English → German retains the agreement, currency and draft, and retranslates live list feedback", async () => {
  const local = await fixture("zh");
  await fill("收费约定名称", "合成收费约定原名");
  await fill("委托人", "合成委托人原名");
  await choose("币种", "美元 USD");
  await language("en");
  expect(choiceText("Currency")).toBe("US dollar USD");
  expect(input("Agreement name").value).toBe("合成收费约定原名");
  await fill("Agreed amount (USD)", "1000");
  await submit("Save fee agreement");
  expect(local.writes).toHaveLength(1);
  expect(local.writes[0]?.arrangement.currency).toBe("USD");
  const savedId = local.writes[0]?.arrangement.id;
  await language("de");
  expect(control("Honorarvereinbarung auswählen").textContent).toContain("合成收费约定原名");
  expect(choiceText("Währung")).toBe("US-Dollar USD");
  expect(input("Mandantschaft").value).toBe("合成委托人原名");
  expect(document.body.textContent).toContain("Weitere Änderungen müssen erneut gespeichert werden.");
  await choose("Abrechnungsumfang", "Nach Abschnitten");
  await click("Abschnitt hinzufügen");
  expect(document.body.textContent).toContain("Abschnitt 2 hinzugefügt. Jetzt sind 2 Abschnitte vorhanden.");
  await language("en");
  expect(document.body.textContent).toContain("Stage 2 added. There are now 2 stages.");
  expect(document.body.textContent).toContain("Fee agreement “合成收费约定原名” was saved.");
  expect(input("Agreement name").value).toBe("合成收费约定原名");
  expect(local.writes).toHaveLength(1);
  expect(local.writes[0]?.arrangement.id).toBe(savedId);
  expect(document.body.textContent).toContain("Reference content in Chinese (original language)");
  expect(document.querySelector('li[lang="zh"]')?.textContent).toBe("合成来源原文：约定条件必须核对。");
});

test("tax invoice kinds and retained validation errors switch language without changing buyer data or submitting invalid tax", async () => {
  const local = await fixture("en");
  await click("Tax invoice records");
  await choose("Tax invoice type", "Paper special VAT invoice");
  await fill("Tax invoice heading (buyer)", "合成购买方原名");
  await fill("Buyer tax ID", "SYNTHETIC-BUYER");
  await fill("Total including tax (CNY)", "100");
  await fill("Applicable tax or levy rate (%)", "101");
  await submit("Record tax invoice request");
  expect(document.body.textContent).toContain("The percentage cannot exceed 100%.");
  expect(local.invoice).not.toHaveBeenCalled();
  await language("de");
  expect(choiceText("Steuerbelegart")).toBe("Spezieller Mehrwertsteuerbeleg auf Papier");
  expect(input("Belegempfänger (Käufer)").value).toBe("合成购买方原名");
  expect(document.body.textContent).toContain("Der Prozentsatz darf 100 % nicht überschreiten.");
  expect(document.body.textContent).toContain("Das System setzt nicht 6 % voraus.");
  expect(local.invoice).not.toHaveBeenCalled();
});

test("refund controls and a retained missing-original error translate without creating a payment", async () => {
  const local = await fixture("en");
  await click("Payments and reconciliation");
  await choose("Cash direction", "Refund");
  await fill("Refund amount (CNY)", "10");
  await fill("Payee", "合成收款人");
  await submit("Record refund");
  expect(document.body.textContent).toContain("Select the original receipt.");
  await language("de");
  expect(choiceText("Zahlungsrichtung")).toBe("Erstattung");
  expect(input("Zahlungsempfänger").value).toBe("合成收款人");
  expect(document.body.textContent).toContain("Die ursprüngliche Einzahlung auswählen.");
  expect(button("Erstattung erfassen")).toBeDefined();
  expect(local.payment).not.toHaveBeenCalled();
});

test("billing settings switch language in place while preserving account content and currency selection", async () => {
  await fixture("en", true);
  expect(input("Law firm name").value).toBe("合成律所");
  await fill("Payment account number", "SYNTHETIC-ACCOUNT");
  await choose("Default billing currency", "Pound sterling GBP");
  await language("de");
  expect(choiceText("Standardwährung der Abrechnung")).toBe("Pfund Sterling GBP");
  expect(input("Zahlungskontonummer").value).toBe("SYNTHETIC-ACCOUNT");
  expect(input("Name der Kanzlei").value).toBe("合成律所");
  expect(button("Abrechnungseinstellungen speichern")).toBeDefined();
});

test("Chinese legal sources remain exact and decimal formatting never loses digits across locales", async () => {
  const previous = currentLocale(); setLocale("en"); cleanups.push(() => setLocale(previous));
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  cleanups.push(async () => { await act(async () => root.unmount()); host.remove(); });
  let error: unknown;
  try { percentageBps("100.01"); } catch (reason) { error = reason; }
  await act(async () => root.render(<><SourceLink url="https://example.invalid/synthetic">《合成法规》第十条</SourceLink><BillingError error={error} /></>));
  expect(host.querySelector('a[lang="zh"]')?.textContent).toBe("《合成法规》第十条");
  expect(host.querySelector("a")?.title).toBe("Legal source in Chinese (original)");
  expect(billingText("{buyer}的{action}已更新。", { buyer: "合成{action}原名", action: "issue details" })).toBe("Updated issue details for 合成{action}原名.");
  expect(moneyText("-0.01", "EUR")).toMatch(/^-.*0\.01$/u);
  await language("de");
  expect(host.querySelector("a")?.title).toBe("Rechtsquelle auf Chinesisch (Original)");
  expect(host.textContent).toContain("Der Prozentsatz darf 100 % nicht überschreiten.");
  expect(moneyText("900719925474099312345.67", "EUR")).toContain("900.719.925.474.099.312.345,67");
  expect(moneyText("-0.01", "EUR")).toContain("-0,01");
});
