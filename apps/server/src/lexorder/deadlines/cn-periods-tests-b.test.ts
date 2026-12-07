import { expect, test } from "bun:test";
import { computeCnPeriod, isCnDate, isCnWorkday, type CnCalendar } from "./cn-periods.js";

// All dates below are synthetic calculation inputs. The calendar deliberately
// names synthetic days; service-tests-b.test.ts exercises the bundled calendar.
function calendar(year: number, holidays: string[] = [], workdays: string[] = []): CnCalendar {
  return {
    jurisdiction: "cn-mainland", year, status: "draft",
    source: { title: "合成日历", url: "https://example.test/calendar", publishedAt: "2026-01-01" },
    holidays: holidays.map(date => ({ date, name: "合成休息日" })),
    workdays: workdays.map(date => ({ date, name: "合成补班日" })),
  };
}

const calendars = [
  calendar(2026),
  calendar(2027, ["2027-01-01", "2027-01-02", "2027-01-03", "2027-02-13"], ["2027-02-14"]),
  calendar(2028),
  calendar(2029),
];

test("TESTS-B: a year-end arrival is excluded and a New Year deadline extends to the first workday", () => {
  const result = computeCnPeriod({ triggerDate: "2026-12-31", amount: 1, unit: "day", calendars });
  expect(result).toMatchObject({ nominalDue: "2027-01-01", due: "2027-01-04", extended: true, covered: true });
  expect(result.steps.find(step => step.label === "起算日")).toMatchObject({ date: "2027-01-01", note: "开始当日不计入" });
  expect(result.steps.filter(step => step.label === "休息日顺延").map(step => step.date))
    .toEqual(["2027-01-01", "2027-01-02", "2027-01-03"]);
  expect(result.steps.at(-1)).toMatchObject({ label: "顺延到期日", date: "2027-01-04" });
});

test("TESTS-B: arrival-day inclusion changes a one-day period by exactly one day", () => {
  const input = { triggerDate: "2027-03-01", amount: 1, calendars };
  const excluded = computeCnPeriod({ ...input, unit: "day" });
  const included = computeCnPeriod({ ...input, unit: "day", excludeStartDay: false });
  expect(excluded).toMatchObject({ nominalDue: "2027-03-02", due: "2027-03-02", extended: false });
  expect(included).toMatchObject({ nominalDue: "2027-03-01", due: "2027-03-01", extended: false });
  expect(included.steps.find(step => step.label === "起算日")).toMatchObject({ date: input.triggerDate });
});

test("TESTS-B: holidays inside a calendar-day period are counted without shifting its start", () => {
  const result = computeCnPeriod({ triggerDate: "2026-12-31", amount: 5, unit: "day", calendars });
  expect(result).toMatchObject({ nominalDue: "2027-01-05", due: "2027-01-05", extended: false });
  expect(result.steps.filter(step => step.label === "休息日顺延")).toEqual([]);
  expect(result.steps.find(step => step.label === "起算日")?.date).toBe("2027-01-01");
});

test("TESTS-B: a non-leap February clamps month end before applying weekend extension", () => {
  const result = computeCnPeriod({ triggerDate: "2027-01-31", amount: 1, unit: "month", calendars });
  expect(result).toMatchObject({ nominalDue: "2027-02-28", due: "2027-03-01", extended: true, covered: true });
  expect(result.steps.find(step => step.label === "名义到期日")?.note).toContain("到期月无对应日，取月末");
});

test("TESTS-B: leap February keeps its 29th day and a following year clamps to its 28th", () => {
  const month = computeCnPeriod({ triggerDate: "2028-01-31", amount: 1, unit: "month", calendars });
  const year = computeCnPeriod({ triggerDate: "2028-02-29", amount: 1, unit: "year", calendars });
  expect(month).toMatchObject({ nominalDue: "2028-02-29", due: "2028-02-29", extended: false });
  expect(year).toMatchObject({ nominalDue: "2029-02-28", due: "2029-02-28", extended: false });
});

test("TESTS-B: including the first day moves monthly and yearly nominal boundaries back one day", () => {
  const month = computeCnPeriod({ triggerDate: "2027-01-31", amount: 1, unit: "month", calendars, excludeStartDay: false });
  const year = computeCnPeriod({ triggerDate: "2028-02-29", amount: 1, unit: "year", calendars, excludeStartDay: false });
  expect(month.nominalDue).toBe("2027-02-27");
  expect(month.due).toBe("2027-03-01");
  expect(year.nominalDue).toBe("2029-02-27");
  expect(year.due).toBe("2029-02-27");
});

test("TESTS-B: a 2027 Sunday makeup day ends extension unless the caller disables makeup days", () => {
  const input = { triggerDate: "2027-02-12", amount: 1, calendars };
  const counted = computeCnPeriod({ ...input, unit: "day" });
  const ignored = computeCnPeriod({ ...input, unit: "day", makeupWorkdayCounts: false });
  expect(counted).toMatchObject({ nominalDue: "2027-02-13", due: "2027-02-14", extended: true });
  expect(ignored).toMatchObject({ nominalDue: "2027-02-13", due: "2027-02-15", extended: true });
  expect(isCnWorkday("2027-02-14", calendars)).toBe(true);
  expect(isCnWorkday("2027-02-14", calendars, false)).toBe(false);
  expect(isCnWorkday("2027-02-13", calendars)).toBe(false);
});

test("TESTS-B: reaching an uncovered year during extension returns the nominal day with a warning", () => {
  const result = computeCnPeriod({
    triggerDate: "2027-12-30", amount: 1, unit: "day",
    calendars: [calendar(2027, ["2027-12-31"])],
  });
  expect(result).toMatchObject({ nominalDue: "2027-12-31", due: "2027-12-31", extended: false, covered: false, coveredYears: [2027] });
  expect(result.steps.at(-1)).toEqual({ label: "日历覆盖", date: "2028-01-01", note: "日历未覆盖，请人工核对" });
});

test("TESTS-B: no calendar yields an explicit nominal candidate and an unknown workday", () => {
  const result = computeCnPeriod({ triggerDate: "2027-01-01", amount: 1, unit: "day", calendars: [] });
  expect(result).toMatchObject({ nominalDue: "2027-01-02", due: "2027-01-02", covered: false, coveredYears: [], extended: false });
  expect(isCnWorkday("2027-01-02", [])).toBeUndefined();
});

for (const date of ["", "0000-01-01", "2027-02-29", "2027-04-31", "2027-1-01", "2027-01-01T00:00:00+08:00"]) {
  test(`TESTS-B: invalid date ${JSON.stringify(date)} cannot silently normalize`, () => {
    expect(isCnDate(date)).toBe(false);
    expect(() => computeCnPeriod({ triggerDate: date, amount: 1, unit: "day", calendars })).toThrow(RangeError);
    expect(() => isCnWorkday(date, calendars)).toThrow(RangeError);
  });
}

for (const amount of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) {
  test(`TESTS-B: invalid amount ${String(amount)} is rejected before period arithmetic`, () => {
    expect(() => computeCnPeriod({ triggerDate: "2027-01-01", amount, unit: "day", calendars })).toThrow("期间数量须为正整数。");
  });
}

test("TESTS-B: supported leap dates and small four-digit years remain valid", () => {
  expect(isCnDate("2028-02-29")).toBe(true);
  expect(isCnDate("0099-01-31")).toBe(true);
  expect(isCnDate("1900-02-29")).toBe(false);
  expect(isCnDate("2000-02-29")).toBe(true);
});

test("TESTS-B: arithmetic beyond the four-digit year range reports an error", () => {
  expect(() => computeCnPeriod({ triggerDate: "9999-12-31", amount: 1, unit: "day", calendars: [] }))
    .toThrow("计算日期超出 YYYY-MM-DD 表示范围。");
});
