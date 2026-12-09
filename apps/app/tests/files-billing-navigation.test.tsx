import "./fixtures/browser-dom";
import { afterEach, expect, spyOn, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Routes, Route, useLocation, useNavigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BillingSettingsSchema, type BillingCaseView, type FinanceLedgerResponse } from "@legalwork/types/lexorder-billing";
import { createLegalworkServerClient } from "../src/app/lib/legalwork-server";
import { BillingPage } from "../src/lexorder/billing/billing-page";
import { FinanceLedgerPage } from "../src/lexorder/ledger/finance-ledger-page";
import { financeReturnRoute } from "../src/lexorder/ledger/finance-navigation";
import { MaterialsImportDialog } from "../src/lexorder/correspondence/materials-import-dialog";
import { setLocale } from "../src/i18n";

const cleanups: (() => void | Promise<void>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); setLocale("en"); });
const settle = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)); }); };
const client = createLegalworkServerClient({ baseUrl: "http://synthetic-billing.invalid", token: "synthetic", hostToken: "synthetic-host" });
const aging = { undated: "12.00", notDue: "0.00", days1to30: "0.00", days31to60: "0.00", days61to90: "0.00", over90: "0.00" };
const finance: FinanceLedgerResponse = {
  asOf: "2026-12-08", issues: [],
  rows: [{ workspaceId: "synthetic-case", name: "合成跨境案", caseNumber: "SYN-17", clientNames: ["合成委托方"], currency: "EUR",
    receivable: "12.00", invoiced: "0.00", received: "0.00", allocated: "0.00", outstanding: "12.00", unallocated: "0.00", overdueDays: null, aging, notes: [] }],
  totals: [],
};
const billing: BillingCaseView = {
  state: { version: 1, revision: 0, arrangements: [], arrangementHistory: [], terminations: [], credits: [], receivables: [], fapiao: [], payments: [] },
  reconciliation: { receivables: [], fapiao: [], unallocatedPayments: [] },
  settings: BillingSettingsSchema.parse({ defaultCurrency: "EUR" }),
  guidance: { status: "draft", checkedOn: "2026-12-08",
    national: { id: "synthetic", title: "合成参考", law: "合成规则", article: "1", url: "https://example.invalid/synthetic", notes: [], tiers: [] },
    province: { code: "synthetic", name: "合成地区", title: "合成参考", url: "https://example.invalid/synthetic", notes: [], status: "draft", basis: [] },
    restrictions: [], fapiaoBasis: [] },
};

async function click(label: string) {
  const button = Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find(item => item.textContent?.trim() === label);
  if (!button) throw new Error("Missing button: " + label);
  await act(async () => button.click());
  await settle();
}

test("finance drill-down preserves query, date, currency, tab and the original row on return", async () => {
  setLocale("zh");
  const requests: string[] = [];
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async input => {
    const url = new URL(String(input));
    requests.push(url.pathname + url.search);
    if (url.pathname.endsWith("/billing/finance-ledger")) return Response.json(finance);
    if (url.pathname.endsWith("/workspaces/synthetic-case/billing")) return Response.json(billing);
    throw new Error("Unexpected request " + url);
  });
  cleanups.push(() => fetch.mockRestore());
  function Screen() {
    const navigate = useNavigate();
    const location = useLocation();
    return <><output data-location>{location.pathname + location.search}</output><Routes>
      <Route path="/home" element={<FinanceLedgerPage client={client} onOpenMatter={(workspaceId, context) => {
        const search = new URLSearchParams({ billingTab: "receivables", financeCurrency: context.currency, financeReturn: context.returnTo });
        navigate("/workspace/" + workspaceId + "/billing?" + search);
      }} />} />
      <Route path="/workspace/:id/billing" element={<BillingPage client={client} workspaceId="synthetic-case" />} />
    </Routes></>;
  }
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  cleanups.push(async () => { await act(async () => root.unmount()); queries.clear(); host.remove(); });
  await act(async () => root.render(<QueryClientProvider client={queries}><MemoryRouter initialEntries={["/home?lexorder=finance&query=SYN-17&currency=EUR&asOf=2026-12-08"]}><Screen /></MemoryRouter></QueryClientProvider>));
  await settle();
  await click("合成跨境案");
  expect(document.body.textContent).toContain("台账所选币种：EUR");
  expect(document.querySelector('button[aria-pressed="true"]')?.textContent).toBe("应收与账单");
  await click("收款与对账");
  expect(document.querySelector("[data-location]")?.textContent).toContain("billingTab=payments");
  const back = Array.from(document.querySelectorAll<HTMLElement>("a")).find(item => item.textContent?.trim() === "返回财务台账");
  if (!back) throw new Error("Missing finance return link");
  await act(async () => back.click()); await settle();
  expect(document.querySelector<HTMLInputElement>('input[type="search"]')?.value).toBe("SYN-17");
  expect(document.querySelector<HTMLInputElement>('input[type="date"]')?.value).toBe("2026-12-08");
  expect(document.activeElement?.id).toBe("finance-row-synthetic-case:EUR");
  expect(document.querySelector("[data-location]")?.textContent).toContain("currency=EUR");
  expect(requests.every(path => !path.includes("/payments") && !path.includes("/invoice"))).toBe(true);
  expect(financeReturnRoute("//example.invalid/home?lexorder=finance")).toBeNull();
  expect(financeReturnRoute("/home?lexorder=finance&query=x&hostToken=synthetic")).not.toContain("hostToken");
});

test("opening chat-material import keeps email and enterprise-account requests lazy", async () => {
  setLocale("zh");
  const requests: string[] = [];
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async input => {
    requests.push(String(input));
    throw new Error("No account query is needed for local chat files");
  });
  cleanups.push(() => fetch.mockRestore());
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  cleanups.push(async () => { await act(async () => root.unmount()); queries.clear(); host.remove(); });
  await act(async () => root.render(<QueryClientProvider client={queries}><MemoryRouter><MaterialsImportDialog client={client} workspaceId="synthetic-case" onOpenFile={() => undefined} /></MemoryRouter></QueryClientProvider>));
  await click("导入材料");
  expect(document.body.textContent).toContain("聊天记录与截图");
  expect(document.body.textContent).toContain("材料语言（OCR）");
  expect(document.querySelector<HTMLInputElement>('input[type="file"]')?.accept).toBe(".txt,.json,.xml,.png,.jpg,.jpeg");
  expect(requests).toEqual([]);
});
