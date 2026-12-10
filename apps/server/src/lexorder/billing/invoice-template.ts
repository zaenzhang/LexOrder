import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { toChineseUppercaseAmount, yuanToFen } from "../calc/cn-amount.js";
import { renderDocxTemplate } from "../drafting/render.js";
import { MAINLAND_JURISDICTION } from "../mainland.js";
import { practiceData } from "../resources.js";
import { BillingCurrencySchema, BillingMoneySchema } from "./schema.js";

/** This template uses the same paragraph/table language as the P4 drafting service. */
export const CHINESE_INVOICE_TEMPLATE = {
  id: "zh-CN",
  name: "中文法律服务账单",
  locale: "zh-CN",
  resource: "invoice-templates/zh-CN.docx",
  engine: "lexorder-drafting",
};

const text = z.string().trim().max(2000);

export const ChineseInvoiceInputSchema = z.strictObject({
  number: text.max(100),
  date: z.iso.date(),
  firmName: text.min(1),
  clientName: text.min(1),
  clientAddress: text.default(""),
  caseName: text.min(1),
  currency: BillingCurrencySchema,
  accountName: text.min(1),
  bankName: text.min(1),
  bankAccount: text.min(1),
  lines: z.array(z.strictObject({
    date: z.union([z.iso.date(), z.literal("")]),
    description: text.min(1),
    amount: BillingMoneySchema,
  })).min(1).max(1000),
  totalAmount: BillingMoneySchema,
});

export type ChineseInvoiceInput = z.infer<typeof ChineseInvoiceInputSchema>;

/** Keep the fractional digits in integer arithmetic even for large amounts. */
export function formatChineseInvoiceAmount(value: string, currencyCode: string): string {
  const cents = yuanToFen(BillingMoneySchema.parse(value));
  const formatter = new Intl.NumberFormat("zh-CN", {
    style: "currency", currency: BillingCurrencySchema.parse(currencyCode),
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  });
  const fraction = (cents % 100n).toString().padStart(2, "0");
  return formatter.formatToParts(cents / 100n)
    .map(part => part.type === "fraction" ? fraction : part.value).join("");
}

function chineseDate(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "UTC", year: "numeric", month: "long", day: "numeric",
  }).format(new Date(value + "T00:00:00Z"));
}

export async function readChineseInvoiceTemplate() {
  const bytes = await readFile(join(practiceData(MAINLAND_JURISDICTION), CHINESE_INVOICE_TEMPLATE.resource));
  return { ...CHINESE_INVOICE_TEMPLATE, fileName: "zh-CN.docx", contentBase64: bytes.toString("base64") };
}

/** A service bill records the fee due; it is not a tax invoice or proof of payment. */
export async function renderChineseInvoice(request: unknown): Promise<Buffer> {
  const input = ChineseInvoiceInputSchema.parse(request);
  const lineTotal = input.lines.reduce((sum, line) => sum + yuanToFen(line.amount), 0n);
  if (lineTotal !== yuanToFen(input.totalAmount)) {
    throw new ApiError(422, "lexorder_invoice_total_mismatch", "服务明细合计与账单总额不一致，请核对金额。");
  }
  const values = {
    number: input.number || "草稿",
    date: chineseDate(input.date),
    firmName: input.firmName,
    clientName: input.clientName,
    clientAddress: input.clientAddress,
    caseName: input.caseName,
    currency: input.currency,
    accountName: input.accountName,
    bankName: input.bankName,
    bankAccount: input.bankAccount,
    lines: input.lines.map(line => ({
      date: line.date ? chineseDate(line.date) : "—",
      description: line.description,
      amount: formatChineseInvoiceAmount(line.amount, input.currency),
    })),
    totalAmount: formatChineseInvoiceAmount(input.totalAmount, input.currency),
    uppercaseAmount: input.currency === "CNY"
      ? toChineseUppercaseAmount(input.totalAmount)
      : "外币账单不适用人民币金额大写",
  };
  const bytes = await readFile(join(practiceData(MAINLAND_JURISDICTION), CHINESE_INVOICE_TEMPLATE.resource));
  return Buffer.from(await renderDocxTemplate(bytes, values));
}
