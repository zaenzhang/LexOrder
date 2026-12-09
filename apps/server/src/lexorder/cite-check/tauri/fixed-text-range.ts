import { ApiError } from "../../../errors.js";
class ActionError extends ApiError { constructor(message: string) { super(400, "lexorder_cite_range", message); } }

export function exactTextRange(text: string, start: number, end: number) {
  function splitsCharacter(offset: number) {
    return /[\uD800-\uDBFF]/.test(text[offset - 1] ?? "") && /[\uDC00-\uDFFF]/.test(text[offset] ?? "");
  }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
    start < 0 || end <= start || end > text.length || splitsCharacter(start) || splitsCharacter(end)) {
    throw new ActionError("引文或授权范围超出固定片段，或截断了字符");
  }
  return text.slice(start, end);
}

export function uniqueTextRange(text: string, quote: string, context?: string) {
  function locate(haystack: string, needle: string) {
    const start = haystack.indexOf(needle);
    if (!needle || start < 0 || haystack.indexOf(needle, start + 1) >= 0) {
      throw new ActionError("引文未命中或不能在固定片段中唯一定位");
    }
    return start;
  }
  const start = context === undefined ? locate(text, quote) : locate(text, context) + locate(context, quote);
  const end = start + quote.length;
  exactTextRange(text, start, end);
  return { start, end };
}

export function whitespaceQuoteMatcher(quote: string) {
  const words = quote.trim();
  if (!words) throw new ActionError("引文不能为空");
  const pattern = words.split(/\s+/u).map(word => word.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")).join("\\s+");
  return new RegExp(pattern, "gu");
}

export function uniqueWhitespaceTextRange(source: string, quote: string) {
  const matcher = whitespaceQuoteMatcher(quote);
  const first = matcher.exec(source);
  if (!first) throw new ActionError("引文未能在所选原文唯一定位");
  const start = first.index;
  const end = start + first[0].length;
  matcher.lastIndex = start + (source.codePointAt(start)! > 0xffff ? 2 : 1);
  if (matcher.test(source)) throw new ActionError("引文未能在所选原文唯一定位");
  return { start, end, text: exactTextRange(source, start, end) };
}

export function uniqueWhitespaceQuote(source: string, quote: string) {
  return uniqueWhitespaceTextRange(source, quote).text;
}
