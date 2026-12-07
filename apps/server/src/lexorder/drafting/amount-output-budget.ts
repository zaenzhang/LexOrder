export const MAX_DRAFT_AMOUNT_CHARACTERS = 128;
export const MAX_DRAFT_AMOUNT_OUTPUT_BYTES = 1024 * 1024;

/** Bound the original text before the formatter can trim, parse BigInt or spell units. */
export function assertDraftAmountInput(value: string | number): void {
  if (typeof value === "string" && value.length > MAX_DRAFT_AMOUNT_CHARACTERS) {
    throw new RangeError("金额文本过长，最多支持 128 个字符，请检查金额后重新导出。原有文书保留。");
  }
}

/** One budget per document, shared by every part and every repeated placeholder. */
export function createDraftAmountOutputBudget() {
  let remaining = MAX_DRAFT_AMOUNT_OUTPUT_BYTES;
  return {
    consume(uppercase: string): void {
      const bytes = Buffer.byteLength(uppercase, "utf8");
      if (bytes > remaining) {
        throw new RangeError("文书金额大写内容合计超过 1 MiB，请减少重复金额字段或拆分文书后导出。原有文书保留。");
      }
      remaining -= bytes;
    },
  };
}
