import { expect, test } from "bun:test";
import type { MultiJurisdictionCiteCheckReport } from "@legalwork/types/lexorder-multi-cite-check";
import { citationResearchNote } from "../src/lexorder/cite-check/cite-check-panel";
import { researchJurisdictionChoice, researchNoteDocument } from "../src/lexorder/research-notes/research-notes-model";

type Checked = Extract<MultiJurisdictionCiteCheckReport, { status: "checked" }>;
const row: Checked["rows"][number] = {
  id: "r1", misidentified: false,
  citation: { kind: "statute", raw: "《民法典》第五百七十七条", law: "中华人民共和国民法典", article: 577, quote: "应当承担违约责任", location: { paragraph: 1, start: 0, end: 10 } },
  verification: {
    lawStatus: "found", articleStatus: "found", relevance: "待律师判断", notes: ["引文有省略"],
    quote: { status: "differs", expected: "应当承担继续履行、采取补救措施或者赔偿损失等违约责任" },
    version: { id: "v", title: "中华人民共和国民法典", sourceUrl: "https://flk.npc.gov.cn/", effectiveFrom: "2021-01-01", status: "current", asOfStatus: "current" },
  },
};
const report = (jurisdictions: string[]): Checked => ({
  status: "checked", id: "00000000-0000-4000-8000-000000000000", checkedAt: "2026-12-10T00:00:00.000Z", asOf: "2025-06-30", source: "text", rows: [row],
  jurisdictionCoverage: { status: "draft", context: { forum: null, governingLaw: [], comparative: [], asOf: null }, selected: jurisdictions,
    profiles: jurisdictions.map(jurisdiction => ({ jurisdiction, profileId: jurisdiction, version: "1" })), unsupported: [], placeholders: [], notes: [] },
});

test("a checked citation becomes a legislation note dated by the report's version date", () => {
  const draft = citationResearchNote(row, report(["cn-mainland"]));
  expect(draft).toMatchObject({ kind: "legislation-note", lawAsOf: "2025-06-30", jurisdiction: "cn-mainland" });
  expect(draft.body).toContain("应当承担继续履行、采取补救措施或者赔偿损失等违约责任");
  expect(draft.body).toContain("https://flk.npc.gov.cn/");
  expect(draft.body).toContain("- 引文有省略");
  // The saved version keeps the check-date status, end date and draft warning the table shows.
  const ended: Checked["rows"][number] = { ...row, verification: { ...row.verification, version: {
    id: "v", title: "中华人民共和国合同法", sourceUrl: "https://flk.npc.gov.cn/", effectiveFrom: "1999-10-01", effectiveTo: "2020-12-31",
    status: "historical", asOfStatus: "current", draft: true } } };
  const endedBody = citationResearchNote(ended, report(["cn-mainland"])).body;
  // Four qualifications beyond title, status, start date and source: check-date status, end date, draft.
  expect(endedBody).toContain("2020-12-31");
  expect(endedBody.split("\n").find(line => line.startsWith("中华人民共和国合同法"))?.split(" · ")).toHaveLength(7);
  // With no quotation, the note still carries the provision's text from the library.
  const unquoted: Checked["rows"][number] = { ...row, verification: { ...row.verification, quote: { status: "not_quoted" }, provisionText: "当事人一方不履行合同义务" } };
  expect(citationResearchNote(unquoted, report(["cn-mainland"])).body).toContain("当事人一方不履行合同义务");
  // Checked against several jurisdictions, the form asks rather than falling back to the matter's forum.
  expect(citationResearchNote(row, report(["cn-mainland", "cn-hk"])).jurisdiction).toBeNull();
  // A law missing from the library says so, even with no version and no notes.
  const missing: Checked["rows"][number] = { ...row, verification: { lawStatus: "law_not_found", articleStatus: "unresolved", relevance: "待律师判断", notes: [], quote: { status: "unavailable" } } };
  // Law, provision and quotation outcomes, right after the citation.
  expect(citationResearchNote(missing, report(["cn-mainland"])).body.split("\n\n")[2].split(" · ")).toHaveLength(3);
});

test("lists keep the unspecific qualifier while folders use the short name", () => {
  expect(researchJurisdictionChoice("US", "zh")).toBe("美国（未细分）");
  expect(researchJurisdictionChoice("cn-hk", "zh")).toBe("中国香港");
  const note = researchNoteDocument({ title: "先例", kind: "case-note", jurisdiction: "US", area: null, lawAsOf: "2026-01-01", body: "x", locale: "zh" });
  expect(note.path.startsWith("美国/")).toBe(true);
});
