import { expect, it } from "bun:test";
import type { CiteEntry } from "./contracts.js";
import { citationLocator } from "./locator.js";

function example(text: string, pin: string, key: string, inheritedPin?: string): CiteEntry {
  const range = { anchorId: "a", page: 1, start: 0, end: text.length, text };
  return { manuscript: { ...range, documentId: "brief", parseRunId: "parse" }, authority: "Test authority", claim: "", quotedText: "", claimedPin: pin,
    lookup: { state: "UNSEARCHED" }, pin: { state: "UNCHECKED", observed: "", note: "" },
    support: { state: "UNREVIEWED", note: "" }, decision: { state: "PENDING", note: "" },
    extraction: { id: "a:0", authorityKey: key, authorityLabel: "Test authority", ranges: [range], contextRanges: [], inheritedPin } };
}

it.each(["Id.", "Ibid.", "ID."])("carries the previous locator only on an unqualified %s", text => {
  expect(citationLocator(example(text, "¶ 17", "record:complaint"))).toMatchObject({ kind: "INHERITED", written: "", inherited: "¶ 17", recorded: "" });
  expect(citationLocator(example(text, "", "record:complaint"))).toMatchObject({ kind: "NONE", written: "", inherited: "" });
  expect(citationLocator(example(text, "¶ 25", "record:complaint", "¶ 17"))).toMatchObject({ kind: "RECORDED", written: "", inherited: "¶ 17", recorded: "¶ 25" });
});

it.each([
  ["Id. at 315", "315"], ["Mennonite, 462 U.S. at 799", "799"], ["Greene v. Lindsey, 456 U.S. 444, 455 (1982)", "455"],
  ["Compl. ¶¶ 12, 24", "¶¶ 12, 24"], ["Compl. ¶¶ 9–10", "¶¶ 9–10"],
])("recognizes a pinpoint present in %s", (text, pin) => {
  expect(citationLocator(example(text, pin, "case:test"))).toMatchObject({ kind: "EXPLICIT", written: pin, recorded: "" });
});

it.each([
  ["42 U.S.C. § 1983", "§ 1983"], ["28\nU.S.C. § 1291", "§ 1291"], ["42 U.S.C. § 1983(a)(1)", "§ 1983(a)(1)"],
  ["42 U.S.C. §§ 12(a)(1), 14(b)", "§§ 12(a)(1), 14(b)"], ["section 12.4(a)", "section 12.4(a)"],
])("retains the statutory provision in %s separately from a printed page", (text, section) => {
  expect(citationLocator(example(text, "", "statute:test"))).toMatchObject({ kind: "SECTION", written: "", section, recorded: "" });
  expect(citationLocator(example(text, "24", "statute:test"))).toMatchObject({ kind: "SECTION", section, recorded: "24" });
});

it("does not upgrade a first reporter page, year, user record or nonexistent pin to a written pinpoint", () => {
  const cite = "Jones v. Flowers, 547 U.S. 220 (2006)";
  for (const pin of ["220", "2006", "300", "(3).+?"]) {
    expect(citationLocator(example(cite, pin, "case:test"))).toMatchObject({ kind: "RECORDED", recorded: pin, written: "" });
  }
  expect(citationLocator(example(cite, "", "case:test")).kind).toBe("NONE");
  expect(citationLocator(null).kind).toBe("NONE");
  expect(citationLocator({ ...example("42 U.S.C. § 1983", "25", "statute:test"), extraction: undefined })).toMatchObject({ kind: "RECORDED", recorded: "25", section: "" });
});
