import { afterEach, beforeEach, expect, test } from "bun:test";
import { createHash, randomUUID } from "node:crypto";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DeadlineCalculationSchema, type DeadlineCalculation } from "@legalwork/types/calendar";
import type { CalendarStore } from "../../calendar/store.js";
import { calculateCnDeadline, listCnDeadlineRules } from "./service.js";

const bundled = fileURLToPath(new URL("../../../resources/lexorder/", import.meta.url));
const previousResourcesPath = process.resourcesPath;
let temporaryRoot: string;
let resources: string;
let data: string;
const receipts: DeadlineCalculation[] = [];
const store: Pick<CalendarStore, "recordCalculation"> = {
  recordCalculation(projectId, result, codeHash) {
    expect(projectId).toBe("synthetic-contentb-matter");
    const receipt = DeadlineCalculationSchema.parse({
      ...result, id: randomUUID(), codeHash,
      inputHash: createHash("sha256").update(JSON.stringify(result.input)).digest("hex"),
      createdAt: new Date().toISOString(),
    });
    receipts.push(receipt);
    return receipt;
  },
};

beforeEach(async () => {
  temporaryRoot = await mkdtemp(join(tmpdir(), "lexorder-contentb-"));
  resources = join(temporaryRoot, "lexorder");
  data = join(resources, "law-data", "cn-mainland");
  await mkdir(join(data, "statutes"), { recursive: true });
  await writeFile(join(data, "statutes", "index.json"), "{}");
  await cp(join(bundled, "jurisdictions"), join(resources, "jurisdictions"), { recursive: true });
  for (const directory of ["deadlines", "calendars", "profile"]) {
    await cp(join(bundled, "law-data", "cn-mainland", directory), join(data, directory), { recursive: true });
  }
  process.resourcesPath = temporaryRoot;
  receipts.length = 0;
});

afterEach(async () => {
  if (previousResourcesPath === undefined) Reflect.deleteProperty(process, "resourcesPath");
  else process.resourcesPath = previousResourcesPath;
  await rm(temporaryRoot, { recursive: true, force: true });
});

test("CONTENTB joins eight rules to the primary table without changing their identifiers", async () => {
  const table = await listCnDeadlineRules();
  expect(table.rules).toHaveLength(60);
  expect(new Set(table.rules.map(rule => rule.id)).size).toBe(60);
  expect(table.rules.filter(rule => rule.id === "civil-preservation-review-5d")).toHaveLength(1);
  expect(table.rules.some(rule => rule.id === "civil-presuit-preservation-30d")).toBe(true);
  expect(table.version).toBe("2026.12.07-deadlines.1 + 2026.12.06-contentb.1");
  expect(table.status).toBe("draft");
  expect(table.issues).toEqual([]);
});

test("a supplemental rule reaches the real calculator and records both resource versions", async () => {
  const result = await calculateCnDeadline({
    workspaceId: "synthetic-contentb-matter", ruleId: "civil-preservation-review-5d", triggerDate: "2026-12-07",
  }, store);
  expect(result.status).toBe("calculated");
  if (result.status !== "calculated") throw new Error(result.message);
  expect(result.nominalDue).toBe("2026-12-12");
  expect(result.due).toBe("2026-12-14");
  expect(result.extended).toBe(true);
  expect(result.ruleVersion).toBe(result.details.ruleVersion);
  expect(result.ruleVersion).toContain("contentb.1");
  expect(result.receipt.cutoff).toBe("2026-12-14T23:59:59+08:00");
  expect(result.receipt.input.ruleId).toBe("civil-preservation-review-5d");
  expect(receipts).toHaveLength(1);
});

for (const state of ["missing", "invalid-json", "invalid-schema"]) {
  test(`a ${state} supplement preserves the primary rules and exposes a diagnostic`, async () => {
    const path = join(data, "deadlines", "cn-rules-contentb.json");
    if (state === "missing") await rm(path);
    else await writeFile(path, state === "invalid-json" ? "{" : "{}");
    const table = await listCnDeadlineRules();
    expect(table.rules).toHaveLength(52);
    expect(table.version).toBe("2026.12.07-deadlines.1");
    expect(table.issues).toContain("内容补充规则表缺失或格式无法读取；仍使用已有规则。");
    expect(table.notes).toContain(table.issues[0]);
    const result = await calculateCnDeadline({
      workspaceId: "synthetic-contentb-matter", ruleId: "civil-presuit-preservation-30d", triggerDate: "2026-12-07",
    }, store);
    expect(result.status).toBe("calculated");
  });
}

test("a duplicate supplemental identifier cannot overwrite a primary rule", async () => {
  const before = await listCnDeadlineRules();
  const primary = before.rules[0];
  if (!primary) throw new Error("Missing primary rule fixture");
  const path = join(data, "deadlines", "cn-rules-contentb.json");
  const content = await readFile(path, "utf8");
  await writeFile(path, content.replace('"id": "admin-reconsideration-application-60d"', `"id": "${primary.id}"`));
  const after = await listCnDeadlineRules();
  expect(after.rules).toHaveLength(59);
  expect(after.rules.find(rule => rule.id === primary.id)).toEqual(primary);
  expect(after.issues).toContain(`内容补充规则编号已存在，保留主表并跳过增量：${primary.id}`);
});

test("a valid supplement does not conceal an unavailable primary table", async () => {
  await writeFile(join(data, "deadlines", "cn-rules.json"), "{}");
  const table = await listCnDeadlineRules();
  expect(table.rules).toEqual([]);
  expect(table.version).toBeNull();
  expect(table.issues).toContain("期限规则表缺失或格式无法读取。");
  const result = await calculateCnDeadline({
    workspaceId: "synthetic-contentb-matter", ruleId: "civil-preservation-review-5d", triggerDate: "2026-12-07",
  }, store);
  expect(result.status).toBe("resources_unavailable");
  expect(receipts).toEqual([]);
});

test("a court-designated period takes its length from the notice and refuses to guess one", async () => {
  const facts = { workspaceId: "synthetic-contentb-matter", ruleId: "court-designated-period", triggerDate: "2026-12-07" };
  expect(await calculateCnDeadline(facts, store)).toMatchObject({ status: "needs_information", missingFacts: ["法院通知载明的天数"] });
  const result = await calculateCnDeadline({ ...facts, options: { amount: 7 } }, store);
  expect(result).toMatchObject({ status: "calculated", due: "2026-12-14", rule: { name: "法院指定期限（7日）", amount: 7 } });
});
