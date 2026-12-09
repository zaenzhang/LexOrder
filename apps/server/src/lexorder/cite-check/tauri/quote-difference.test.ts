import { describe, expect, it } from "bun:test";
import { singleWordSubstitution, uniqueQuoteWindow } from "./quote-difference.js";

const quotation = "as likely to ensure actual notice";
const manuscript = "📄 Notice by mail or other means as\nlikely to ensure actual notice is a minimum constitutional precondition";
const authority = "Notice by mail or other means as certain to ensure actual notice is a minimum constitutional precondition";

describe("singleWordSubstitution", () => {
  it("uses a unique long passage with line-end hyphenation in a PDF without reliable printed folios", () => {
    const source = { text: "Court. Notice by mail or other means as cer-\ntain to ensure actual notice. The end." };
    const quote = "Notice by mail or other means as likely to ensure actual notice";
    const found = uniqueQuoteWindow(quote, [source])!;
    expect(source.text.slice(found.start, found.end)).toBe("Notice by mail or other means as cer-\ntain to ensure actual notice.");
    const diff = singleWordSubstitution(quote, quote, source.text)!;
    expect(source.text.slice(diff.source.start, diff.source.end)).toBe("cer-\ntain");
    expect(uniqueQuoteWindow(quote, [source, source])).toBeUndefined();
  });
  it("returns raw word offsets in both fixed fragments across a line break", () => {
    const result = singleWordSubstitution(quotation, manuscript, authority);
    expect(result).not.toBeNull();
    expect(manuscript.slice(result!.brief.start, result!.brief.end)).toBe("likely");
    expect(authority.slice(result!.source.start, result!.source.end)).toBe("certain");
  });

  it("does not mark text when the quotation appears twice in the manuscript or the source has competing spans", () => {
    expect(singleWordSubstitution(quotation, `${manuscript}\n${quotation}`, authority)).toBeNull();
    expect(singleWordSubstitution(quotation, manuscript, `${authority}\n${authority.replace("certain", "able")}`)).toBeNull();
  });

  it("retains a status-only result for punctuation, truncated context and multi-word changes", () => {
    expect(singleWordSubstitution(quotation, manuscript, `“${quotation}”\n${authority}`)).toBeNull();
    expect(singleWordSubstitution(quotation, manuscript, "certain to ensure actual notice")).toBeNull();
    expect(singleWordSubstitution(quotation, manuscript, "as certain to ensure proper notice")).toBeNull();
  });
});
