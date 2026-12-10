import { expect, test } from "bun:test";
import { courtForCaseNumber, courtSuggestions, type CourtOption } from "../src/lexorder/matter/court-lookup";

// The courts and case numbers below are fictional.
const courts: CourtOption[] = [
  { id: "浙", name: "浙江省高级人民法院", courtCode: "浙", regionCode: "330000", level: "high" },
  { id: "浙0110", name: "杭州市余杭区人民法院", courtCode: "浙0110", regionCode: "330110", level: "basic", status: "unverified-2015" },
  { id: "京0105", name: "北京市朝阳区人民法院", courtCode: "京0105", regionCode: "110105", level: "basic" },
  { id: "最高法", name: "最高人民法院", courtCode: "最高法", regionCode: null, level: "supreme" },
];

test("the court code after the bracketed year finds the court, in half-width and full-width brackets", () => {
  expect(courtForCaseNumber("(2026)浙0110民初9001号", courts)?.name).toBe("杭州市余杭区人民法院");
  expect(courtForCaseNumber("（2026）京0105民初9001号", courts)?.name).toBe("北京市朝阳区人民法院");
  expect(courtForCaseNumber("(2026)浙民终9001号", courts)?.name).toBe("浙江省高级人民法院");
  expect(courtForCaseNumber("(2026)最高法民申9001号", courts)?.name).toBe("最高人民法院");
});

test("a case number without a known code finds no court", () => {
  expect(courtForCaseNumber("(2026)沪0115民初9001号", courts)).toBeUndefined();
  expect(courtForCaseNumber("民初9001号", courts)).toBeUndefined();
  expect(courtForCaseNumber("", courts)).toBeUndefined();
});

test("suggestions match the typed text, respect the province and stop at the cap", () => {
  expect(courtSuggestions(courts, "余杭", "").map(court => court.id)).toEqual(["浙0110"]);
  expect(courtSuggestions(courts, "人民法院", "110000").map(court => court.id)).toEqual(["京0105", "最高法"]);
  const many = Array.from({ length: 80 }, (_, index) => ({ id: String(index), name: "某某人民法院" + index, regionCode: null }));
  expect(courtSuggestions(many, "某某", "")).toHaveLength(50);
});
