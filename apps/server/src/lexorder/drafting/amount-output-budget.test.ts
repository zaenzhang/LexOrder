import { expect, spyOn, test } from "bun:test";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import * as amounts from "../calc/cn-amount.js";
import {
  MAX_DRAFT_AMOUNT_CHARACTERS, MAX_DRAFT_AMOUNT_OUTPUT_BYTES,
  assertDraftAmountInput, createDraftAmountOutputBudget,
} from "./amount-output-budget.js";
import { renderDocxTemplate } from "./render.js";

const namespace = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const paragraph = (value: string) => `<w:p><w:r><w:t>${value}</w:t></w:r></w:p>`;

function template(document: string, header?: string, footer?: string): Uint8Array {
  const parts: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
    "word/document.xml": strToU8(`<w:document xmlns:w="${namespace}"><w:body>${document}</w:body></w:document>`),
  };
  if (header !== undefined) parts["word/header1.xml"] = strToU8(`<w:hdr xmlns:w="${namespace}">${header}</w:hdr>`);
  if (footer !== undefined) parts["word/footer1.xml"] = strToU8(`<w:ftr xmlns:w="${namespace}">${footer}</w:ftr>`);
  return zipSync(parts);
}

test("amount input accepts its boundary and rejects extra digits or padding", () => {
  expect(() => assertDraftAmountInput("1".repeat(MAX_DRAFT_AMOUNT_CHARACTERS))).not.toThrow();
  expect(() => assertDraftAmountInput("1".repeat(MAX_DRAFT_AMOUNT_CHARACTERS + 1))).toThrow("128");
  expect(() => assertDraftAmountInput(" ".repeat(MAX_DRAFT_AMOUNT_CHARACTERS) + "1")).toThrow("128");
  expect(() => assertDraftAmountInput(-123.45)).not.toThrow();
});

test("the document amount budget counts UTF-8 bytes and allows its exact boundary", () => {
  const budget = createDraftAmountOutputBudget();
  budget.consume("壹".repeat(Math.floor(MAX_DRAFT_AMOUNT_OUTPUT_BYTES / 3)));
  budget.consume("a".repeat(MAX_DRAFT_AMOUNT_OUTPUT_BYTES % 3));
  expect(() => budget.consume("a")).toThrow("1 MiB");
});

test("ordinary negative amounts keep their existing document output", async () => {
  const output = await renderDocxTemplate(template(paragraph("{{cnAmount total}}")), { total: "-123.45" });
  expect(strFromU8(unzipSync(output)["word/document.xml"])).toContain("人民币负壹佰贰拾叁元肆角伍分");
});

test("overlong document input is rejected before the amount formatter runs", async () => {
  const formatter = spyOn(amounts, "toChineseUppercaseAmount");
  try {
    await expect(renderDocxTemplate(template(paragraph("{{cnAmount total}}")), {
      total: "1".repeat(MAX_DRAFT_AMOUNT_CHARACTERS + 1),
    })).rejects.toThrow("128");
    expect(formatter).not.toHaveBeenCalled();
  } finally { formatter.mockRestore(); }
});

test("document, header and footer share one amount output budget", async () => {
  const oversized = "壹".repeat(Math.floor(MAX_DRAFT_AMOUNT_OUTPUT_BYTES / 6) + 1);
  const formatter = spyOn(amounts, "toChineseUppercaseAmount").mockReturnValue(oversized);
  try {
    const doc = template(paragraph("{{cnAmount total}}"), paragraph("{{cnAmount total}}"));
    await expect(renderDocxTemplate(doc, { total: "1" })).rejects.toThrow("1 MiB");
    const footer = template(paragraph("{{cnAmount total}}"), undefined, paragraph("{{cnAmount total}}"));
    await expect(renderDocxTemplate(footer, { total: "1" })).rejects.toThrow("1 MiB");
  } finally { formatter.mockRestore(); }
});

test("repeated placeholders consume the same budget while separate exports start fresh", async () => {
  const oversized = "壹".repeat(Math.floor(MAX_DRAFT_AMOUNT_OUTPUT_BYTES / 6) + 1);
  const formatter = spyOn(amounts, "toChineseUppercaseAmount").mockReturnValue(oversized);
  try {
    const repeated = template(paragraph("{{cnAmount total}} {{cnAmount total}}"));
    await expect(renderDocxTemplate(repeated, { total: "1" })).rejects.toThrow("1 MiB");
    const loop = template(paragraph("{{#each rows}}") + paragraph("{{cnAmount total}}") + paragraph("{{/each}}"));
    await expect(renderDocxTemplate(loop, { rows: [{ total: "1" }, { total: "1" }] })).rejects.toThrow("1 MiB");
    const single = template(paragraph("{{cnAmount total}}"));
    expect((await renderDocxTemplate(single, { total: "1" })).byteLength).toBeGreaterThan(0);
    expect((await renderDocxTemplate(single, { total: "1" })).byteLength).toBeGreaterThan(0);
  } finally { formatter.mockRestore(); }
});
