import { afterEach, beforeEach, expect, test } from "bun:test";
import { createHash, randomUUID } from "node:crypto";
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DeadlineCalculationSchema, type DeadlineCalculation } from "@legalwork/types/calendar";
import type { CalendarStore } from "../../calendar/store.js";
import { calculateCnDeadline, createCnDeadlineService, type CnDeadlineInput, type CnDeadlineResult } from "./service.js";

const bundled = fileURLToPath(new URL("../../../resources/lexorder/", import.meta.url));
const previousResourcesPath = process.resourcesPath;
let temporaryRoot: string;
let resources: string;
let data: string;
const recorded: { projectId: string; receipt: DeadlineCalculation }[] = [];
const store: Pick<CalendarStore, "recordCalculation"> = {
  recordCalculation(projectId, result, codeHash) {
    const receipt = DeadlineCalculationSchema.parse({
      ...result, id: randomUUID(), codeHash,
      inputHash: createHash("sha256").update(JSON.stringify(result.input)).digest("hex"),
      createdAt: "2026-12-07T00:00:00.000Z",
    });
    recorded.push({ projectId, receipt });
    return receipt;
  },
};

// Copy only public bundled rules/calendar/profile resources. Every workspace,
// arrival date and request in these cases is synthetic; no case materials load.
beforeEach(async () => {
  temporaryRoot = await mkdtemp(join(tmpdir(), "lexorder-tests-b-deadlines-"));
  resources = join(temporaryRoot, "lexorder");
  data = join(resources, "law-data", "cn-mainland");
  await mkdir(join(data, "statutes"), { recursive: true });
  await writeFile(join(data, "statutes", "index.json"), "{}");
  await cp(join(bundled, "jurisdictions"), join(resources, "jurisdictions"), { recursive: true });
  for (const directory of ["deadlines", "calendars", "profile"]) {
    await cp(join(bundled, "law-data", "cn-mainland", directory), join(data, directory), { recursive: true });
  }
  process.resourcesPath = temporaryRoot;
  recorded.length = 0;
});

afterEach(async () => {
  if (previousResourcesPath === undefined) Reflect.deleteProperty(process, "resourcesPath");
  else process.resourcesPath = previousResourcesPath;
  await rm(temporaryRoot, { recursive: true, force: true });
});

for (const fixture of [
  { ruleId: "civil-judgment-appeal-15d", triggerDate: "2026-12-17", firstDay: "2026-12-18" },
  { ruleId: "civil-preservation-review-5d", triggerDate: "2026-12-27", firstDay: "2026-12-28" },
]) {
  test(`TESTS-B: ${fixture.ruleId} crosses into the bundled 2027 calendar and records the inclusive cutoff`, async () => {
    const result = await calculateCnDeadline({
      workspaceId: "synthetic-year-end", ruleId: fixture.ruleId, triggerDate: fixture.triggerDate,
    }, store);
    expect(result.status).toBe("calculated");
    if (result.status !== "calculated") throw new Error(result.message);
    expect(result).toMatchObject({ nominalDue: "2027-01-01", due: "2027-01-04", extended: true, covered: true });
    expect(result.details.steps.find(step => step.label === "起算日")?.date).toBe(fixture.firstDay);
    expect(result.receipt).toMatchObject({
      deadlineDay: "2027-01-04", cutoff: "2027-01-04T23:59:59+08:00", timeZone: "Asia/Shanghai",
    });
    expect(result.receipt.input).toMatchObject({ ruleId: fixture.ruleId, triggerDate: fixture.triggerDate, status: "draft" });
    expect(result.ruleVersion).toContain("contentb.1");
    expect(result.coveredYears).toContain(2027);
    expect(recorded).toEqual([{ projectId: "synthetic-year-end", receipt: result.receipt }]);
  });
}

for (const fixture of [
  { triggerDate: "2027-01-26", nominalDue: "2027-01-31", due: "2027-01-31" },
  { triggerDate: "2027-02-08", nominalDue: "2027-02-13", due: "2027-02-14" },
  { triggerDate: "2027-05-03", nominalDue: "2027-05-08", due: "2027-05-08" },
  { triggerDate: "2027-09-21", nominalDue: "2027-09-26", due: "2027-09-26" },
  { triggerDate: "2027-10-04", nominalDue: "2027-10-09", due: "2027-10-09" },
]) {
  test(`TESTS-B: bundled 2027 makeup workday ${fixture.due} can be the final day`, async () => {
    const result = await calculateCnDeadline({
      workspaceId: "synthetic-makeup-day", ruleId: "civil-preservation-review-5d", triggerDate: fixture.triggerDate,
    }, store);
    expect(result.status).toBe("calculated");
    if (result.status !== "calculated") throw new Error(result.message);
    expect(result.nominalDue).toBe(fixture.nominalDue);
    expect(result.due).toBe(fixture.due);
    expect(result.extended).toBe(fixture.nominalDue !== fixture.due);
    expect(result.receipt.cutoff).toBe(`${fixture.due}T23:59:59+08:00`);
    expect(result.covered).toBe(true);
  });
}

test("TESTS-B: disabling makeup workdays extends past the bundled Spring Festival Sunday", async () => {
  const result = await calculateCnDeadline({
    workspaceId: "synthetic-makeup-disabled", ruleId: "civil-preservation-review-5d", triggerDate: "2027-02-08",
    options: { makeupWorkdayCounts: false },
  }, store);
  expect(result.status).toBe("calculated");
  if (result.status !== "calculated") throw new Error(result.message);
  expect(result).toMatchObject({ nominalDue: "2027-02-13", due: "2027-02-15", extended: true });
  expect(result.receipt.input.options).toMatchObject({ makeupWorkdayCounts: false });
});

test("labor arbitration defense counts each workday after service, including published makeup Saturdays", async () => {
  const result = await calculateCnDeadline({
    workspaceId: "synthetic-labor-defense", ruleId: "labor-arbitration-defense-10d", triggerDate: "2026-02-13",
    options: { makeupWorkdayCounts: false },
  }, store);
  if (result.status !== "calculated") throw new Error(result.message);
  expect(result.details.basis.some(basis => basis.law === "中华人民共和国民事诉讼法")).toBe(false);
  expect(result).toMatchObject({ due: "2026-03-05", nominalDue: "2026-03-05", extended: false, covered: true });
  expect(result.details.steps.filter(step => step.label.endsWith("个工作日")).map(step => step.date)).toEqual([
    "2026-02-14", "2026-02-24", "2026-02-25", "2026-02-26", "2026-02-27", "2026-02-28",
    "2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05",
  ]);
  expect(result.details.steps).toContainEqual({ label: "休息日不计入", date: "2026-02-23", note: "春节放假" });
  expect(result.details.steps).toContainEqual({ label: "休息日不计入", date: "2026-03-01", note: "周末休息日" });
  expect(result.details.basis.some(basis => basis.law === "劳动人事争议仲裁办案规则" && basis.article.includes("第八十条"))).toBe(true);
  expect(result.receipt.input.options).toMatchObject({ makeupWorkdayCounts: true });
  expect(result.receipt.deadlineDay).toBe("2026-03-05");
});

test("labor arbitration defense verifies both calendars when counting across New Year", async () => {
  const input = { workspaceId: "synthetic-labor-year-end", ruleId: "labor-arbitration-defense-10d", triggerDate: "2026-12-24" };
  const covered = await calculateCnDeadline(input, store);
  if (covered.status !== "calculated") throw new Error(covered.message);
  expect(covered.due).toBe("2027-01-08");
  expect(covered.details.steps.find(step => step.label === "第 6 个工作日")?.date).toBe("2027-01-04");
  await rm(join(data, "calendars", "cn-mainland-2027.json"));
  const missing = await calculateCnDeadline(input, store);
  expect(missing).toMatchObject({ status: "needs_information", missingFacts: ["2027 年工作日历"] });
  expect(missing).not.toHaveProperty("due");
  expect(recorded).toHaveLength(1);
});

test("labor arbitration defense with its first counting day uncovered creates no receipt", async () => {
  const result = await calculateCnDeadline({
    workspaceId: "synthetic-labor-uncovered-start", ruleId: "labor-arbitration-defense-10d", triggerDate: "2024-12-30",
  }, store);
  expect(result).toMatchObject({ status: "needs_information", missingFacts: ["2024 年工作日历"] });
  expect(result).not.toHaveProperty("due");
  expect(recorded).toEqual([]);
});

test("institutional arbitration keeps its working-day start followed by calendar-day counting", async () => {
  const result = await calculateCnDeadline({
    workspaceId: "synthetic-institutional-defense", ruleId: "bac-2026-domestic-defense-15d", triggerDate: "2026-02-14",
    options: { arbitrationServicePlace: "cn-mainland" },
  }, store);
  if (result.status !== "calculated") throw new Error(result.message);
  expect(result).toMatchObject({ due: "2026-03-10", covered: true, extended: false });
  expect(result.institutionPeriod).toMatchObject({
    firstCalendarDay: "2026-02-15", adjustedStart: "2026-02-24", startWasAdjusted: true, calendarApplied: true,
  });
});

for (const fixture of [
  { ruleId: "civil-limitation-3y", triggerDate: "2024-02-29", trigger: "权利人知道或者应当知道权利受到损害以及义务人之日", nominalDue: "2027-02-28", due: "2027-03-01", covered: true },
  { ruleId: "civil-longest-protection-20y", triggerDate: "2026-12-07", trigger: "权利实际受到损害之日", nominalDue: "2046-12-07", due: "2046-12-07", covered: false },
]) {
  test(`${fixture.ruleId} exposes its own trigger and uses Civil Code time computation`, async () => {
    const input = { workspaceId: "synthetic-civil-limitation", ruleId: fixture.ruleId };
    const missing = await calculateCnDeadline(input, store);
    expect(missing).toMatchObject({ status: "needs_information", missingFacts: [`${fixture.trigger}（YYYY-MM-DD）`] });
    const priorRegime = await calculateCnDeadline({ ...input, triggerDate: "2020-12-31" }, store);
    expect(priorRegime.status).toBe("rule_not_found");
    const result = await calculateCnDeadline({ ...input, triggerDate: fixture.triggerDate }, store);
    if (result.status !== "calculated") throw new Error(result.message);
    expect(result).toMatchObject({ due: fixture.due, nominalDue: fixture.nominalDue, covered: fixture.covered });
    expect(result.rule.trigger).toBe(fixture.trigger);
    expect(result.details.basis).toContainEqual(expect.objectContaining({ law: "中华人民共和国民法典", article: "第二百条至第二百零四条" }));
    expect(result.details.basis.some(basis => basis.law === "中华人民共和国民事诉讼法")).toBe(false);
    if (!fixture.covered) expect(result.warnings).toContain("日历未覆盖，请人工核对");
    expect(recorded).toHaveLength(1);
  });
}

for (const state of ["missing", "malformed", "overlapping-dates"]) {
  test(`TESTS-B: a ${state} 2027 calendar cannot silently yield a fully covered deadline`, async () => {
    const path = join(data, "calendars", "cn-mainland-2027.json");
    if (state === "missing") await rm(path);
    else if (state === "malformed") await writeFile(path, "{");
    else await writeFile(path, JSON.stringify({
      jurisdiction: "cn-mainland", year: 2027, status: "draft",
      source: { title: "合成冲突日历", url: "https://example.test/invalid-calendar", publishedAt: "2026-12-01" },
      holidays: [{ date: "2027-01-01", name: "合成休息日" }],
      workdays: [{ date: "2027-01-01", name: "合成补班日" }],
    }));
    const result = await calculateCnDeadline({
      workspaceId: "synthetic-calendar-gap", ruleId: "civil-preservation-review-5d", triggerDate: "2026-12-27",
    }, store);
    expect(result.status).toBe("calculated");
    if (result.status !== "calculated") throw new Error(result.message);
    expect(result).toMatchObject({ nominalDue: "2027-01-01", due: "2027-01-01", extended: false, covered: false });
    expect(result.coveredYears).not.toContain(2027);
    expect(result.warnings).toContain("日历未覆盖，请人工核对");
    expect(result.receipt.input.covered).toBe(false);
    expect(recorded).toHaveLength(1);
  });
}

const incompleteRequests: { name: string; input: CnDeadlineInput; status: CnDeadlineResult["status"] }[] = [
  { name: "missing rule", input: { workspaceId: "synthetic-invalid", triggerDate: "2027-01-01" }, status: "needs_information" },
  { name: "unknown rule", input: { workspaceId: "synthetic-invalid", ruleId: "synthetic-not-a-rule", triggerDate: "2027-01-01" }, status: "rule_not_found" },
  { name: "missing arrival", input: { workspaceId: "synthetic-invalid", ruleId: "civil-judgment-appeal-15d" }, status: "needs_information" },
  { name: "invalid leap day", input: { workspaceId: "synthetic-invalid", ruleId: "civil-judgment-appeal-15d", triggerDate: "2027-02-29" }, status: "needs_information" },
  { name: "timestamp instead of local day", input: { workspaceId: "synthetic-invalid", ruleId: "civil-judgment-appeal-15d", triggerDate: "2027-01-01T23:59:59+08:00" }, status: "needs_information" },
  { name: "date overflow", input: { workspaceId: "synthetic-invalid", ruleId: "civil-preservation-review-5d", triggerDate: "9999-12-31" }, status: "needs_information" },
];

for (const fixture of incompleteRequests) {
  test(`TESTS-B: ${fixture.name} returns a diagnostic without persisting a calculation`, async () => {
    const result = await calculateCnDeadline(fixture.input, store);
    expect(result.status).toBe(fixture.status);
    if (result.status === "calculated") throw new Error("Invalid synthetic request unexpectedly calculated");
    expect(result.missingFacts.length).toBeGreaterThan(0);
    expect(recorded).toEqual([]);
  });
}

for (const ruleId of ["civil-judgment-appeal-15d", "civil-appeal-defense-15d", "admin-defense-evidence-15d"]) {
  test(`TESTS-B: ${ruleId} uses only the confirmed electronic arrival date`, async () => {
    const input = { workspaceId: "synthetic-electronic-service", ruleId, triggerDate: "2026-12-17" };
    const unresolved = await calculateCnDeadline({ ...input, options: { serviceMethod: "electronic" } }, store);
    expect(unresolved.status).toBe("needs_information");
    if (unresolved.status === "calculated") throw new Error("Unconfirmed arrival unexpectedly calculated");
    expect(unresolved.missingFacts).toContain("根据送达规则或送达凭证确认的电子送达生效日期");
    expect(recorded).toEqual([]);
    const confirmed = await calculateCnDeadline({
      ...input, options: { serviceMethod: "electronic", electronicServiceConfirmed: true },
    }, store);
    expect(confirmed.status).toBe("calculated");
    if (confirmed.status !== "calculated") throw new Error(confirmed.message);
    expect(confirmed.due).toBe("2027-01-04");
    if (ruleId === "civil-appeal-defense-15d") {
      expect(confirmed.rule.trigger).toBe("被上诉人收到民事上诉状副本的有效送达日");
      expect(confirmed.details.basis).toContainEqual(expect.objectContaining({ article: "第一百七十四条第一款" }));
    }
    expect(confirmed.details.steps).toContainEqual({
      label: "电子送达生效日", date: input.triggerDate, note: "使用你按适用规定或送达凭证确认的日期",
    });
    expect(recorded).toHaveLength(1);
  });
}

test("TESTS-B: CONTENTB validFrom includes its first day and excludes the immediately preceding day", async () => {
  const input = { workspaceId: "synthetic-rule-boundary", ruleId: "admin-suit-extension-request-10d" };
  const before = await calculateCnDeadline({ ...input, triggerDate: "2026-04-30" }, store);
  expect(before.status).toBe("rule_not_found");
  expect(recorded).toEqual([]);
  const on = await calculateCnDeadline({ ...input, triggerDate: "2026-05-01" }, store);
  expect(on.status).toBe("calculated");
  if (on.status !== "calculated") throw new Error(on.message);
  expect(on.nominalDue).toBe("2026-05-11");
  expect(on.rule.validFrom).toBe("2026-05-01");
  expect(recorded).toHaveLength(1);
});

test("TESTS-B: a missing jurisdiction profile produces no receipt even when both rule tables exist", async () => {
  await rm(join(data, "profile", "profile.toml"));
  const result = await calculateCnDeadline({
    workspaceId: "synthetic-profile-gap", ruleId: "civil-preservation-review-5d", triggerDate: "2027-01-01",
  }, store);
  expect(result.status).toBe("resources_unavailable");
  expect(result.profileVersion).toBeNull();
  expect(recorded).toEqual([]);
});

test("TESTS-B: a bound service attributes each receipt and hash input to its own synthetic matter", async () => {
  const calculate = createCnDeadlineService(store);
  const input = { ruleId: "civil-preservation-review-5d", triggerDate: "2026-12-27" };
  const a = await calculate({ ...input, workspaceId: "synthetic-matter-a" });
  const b = await calculate({ ...input, workspaceId: "synthetic-matter-b" });
  if (a.status !== "calculated" || b.status !== "calculated") throw new Error("Synthetic receipt fixture did not calculate");
  expect(recorded.map(entry => entry.projectId)).toEqual(["synthetic-matter-a", "synthetic-matter-b"]);
  expect(a.receipt.input.workspaceId).toBe("synthetic-matter-a");
  expect(b.receipt.input.workspaceId).toBe("synthetic-matter-b");
  expect(a.receipt.id).not.toBe(b.receipt.id);
  expect(a.receipt.inputHash).not.toBe(b.receipt.inputHash);
  expect(a.receipt.codeHash).toBe(b.receipt.codeHash);
  expect(recorded[0]?.receipt).toEqual(a.receipt);
});

test("TESTS-B: receipt persistence failure propagates instead of returning an unrecorded success", async () => {
  const failingStore: Pick<CalendarStore, "recordCalculation"> = {
    recordCalculation() { throw new Error("synthetic receipt persistence failure"); },
  };
  await expect(calculateCnDeadline({
    workspaceId: "synthetic-persistence-error", ruleId: "civil-preservation-review-5d", triggerDate: "2026-12-27",
  }, failingStore)).rejects.toThrow("synthetic receipt persistence failure");
  expect(recorded).toEqual([]);
});
