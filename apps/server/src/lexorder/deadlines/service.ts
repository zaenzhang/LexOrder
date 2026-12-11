import { MAINLAND_JURISDICTION } from "../mainland.js";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { DeadlineCalculation } from "@legalwork/types/calendar";
import { CN_DEADLINE_TIME_ZONE, DeadlineBasisSchema, type DeadlineCandidateDetails, type DeadlineStep, type DeadlineMatterSnapshot } from "../schema.js";
import { assertDeadlineMatterApplies, assertCnDeadlineProcedure } from "./matter-context.js";
import { z } from "zod";
import type { CalendarStore } from "../../calendar/store.js";
import { isMissingFile } from "../json-store.js";
import { jurisdictionProvider } from "../jurisdiction-provider.js";
import { computeCnPeriod, computeCnWorkdayPeriod, isCnDate, isCnWorkday, type CnCalendar } from "./cn-periods.js";
import {
  ARBITRATION_PERIOD_ADAPTER_VERSION,
  computeArbitrationAwareCnPeriod,
  type InstitutionPeriodTrace,
} from "./arbitration-periods.js";

const SKILL = "cn-civil-deadlines";
const ENGINE_VERSION = "cn-periods-v2";
const CALENDAR_YEARS = [2025, 2026, 2027];
const ARBITRATION_RULE = "arbitration-award-annulment";
const LEGACY_ARBITRATION_RULE = "arbitration-award-annulment-legacy";
const ARBITRATION_CHANGE = "2026-03-01";
const COVERAGE_WARNING = "日历未覆盖，请人工核对";

const PROCEDURAL_COUNTING_BASIS = {
  law: "中华人民共和国民事诉讼法",
  article: "第八十五条",
  url: "https://ipc.court.gov.cn/zh-cn/news/view-6231.html",
};

const RuleSchema = z.object({
  id: z.string().min(1), name: z.string().min(1), amount: z.number().int().positive(),
  unit: z.enum(["day", "month", "year", "workday"]), trigger: z.string().min(1), basis: z.array(DeadlineBasisSchema).min(1),
  remindDays: z.array(z.number().int().min(0).max(365)).max(20), foreign: z.boolean(),
  validFrom: z.iso.date().nullable(), validTo: z.iso.date().nullable(), notes: z.array(z.string()),
  status: z.literal("draft"), validityDate: z.literal("awardDate").optional(),
  parameters: z.object({
    makeupWorkdayCounts: z.boolean().optional(),
    electronicServiceDate: z.literal("confirmed-receipt").optional(),
    institutionalCalendar: z.enum(["next-day", "next-working-day"]).optional(),
    countingBasis: z.literal("civil-code").optional(),
    designatedAmount: z.literal(true).optional(),
  }).optional(),
});
const RuleTableSchema = z.object({
  jurisdiction: z.literal(MAINLAND_JURISDICTION), version: z.string().min(1), status: z.literal("draft"),
  notes: z.array(z.string()).default([]), rules: z.array(RuleSchema).min(1),
}).refine(table => new Set(table.rules.map(rule => rule.id)).size === table.rules.length, "期限规则编号必须唯一");
type Rule = z.infer<typeof RuleSchema>;

const CalendarDateSchema = z.object({ date: z.iso.date(), name: z.string().min(1) });
const CalendarSchema = z.object({
  jurisdiction: z.literal(MAINLAND_JURISDICTION), year: z.number().int(), status: z.literal("draft"),
  source: z.object({ title: z.string().min(1), url: z.url(), publishedAt: z.iso.date() }),
  holidays: z.array(CalendarDateSchema).min(1), workdays: z.array(CalendarDateSchema),
}).refine(calendar => {
  const dates = [...calendar.holidays, ...calendar.workdays].map(entry => entry.date);
  return dates.every(date => Number(date.slice(0, 4)) === calendar.year) && new Set(dates).size === dates.length;
}, "日历日期须属于同一年，且休息与补班日期不可重复");

export const CnDeadlineRequestSchema = z.strictObject({
  ruleId: z.string().trim().max(150).optional().describe("用 lexorder_deadline_rules 返回的规则编号。"),
  triggerDate: z.string().trim().max(30).optional().describe(
    "已确认触发事实的 YYYY-MM-DD 公历日期。内地法定期间使用中国内地当地日期；机构规则使用送达地已确认的当地公历日期，不自动换时区，结合 options.arbitrationServicePlace 核对日历。",
  ),
  options: z.strictObject({
    awardDate: z.string().trim().max(30).optional().describe("申请撤销仲裁裁决时提供裁决作出日，同时用 triggerDate 提供收件日。"),
    amount: z.number().int().min(1).max(365).optional().describe("仅用于“法院指定期限”：法院通知载明的天数。"),
    serviceMethod: z.enum(["electronic", "personal", "mail", "public-notice", "other"]).optional(),
    electronicServiceConfirmed: z.boolean().optional().describe("电子送达的 triggerDate 已按适用规定或送达凭证确认为法定送达日。"),
    makeupWorkdayCounts: z.boolean().optional().describe("公历期间核对末日时，补班周末是否计作工作日，缺省为是。按工作日累计的规则计入公布的补班日。"),
    arbitrationServicePlace: z.enum([MAINLAND_JURISDICTION, "other", "unknown"]).optional()
      .describe("机构期限的送达地日历：cn-mainland 表示已知适用中国内地日历；other/unknown 或未提供时仅返回未作当地休假调整的名义候选，不阻断计算。不是提交地、机构地址或案件法域。"),
  }).optional(),
});

export type CnDeadlineInput = z.infer<typeof CnDeadlineRequestSchema> & { workspaceId: string };
type CalculationStore = Pick<CalendarStore, "recordCalculation">;

type DeadlineMetadata = {
  jurisdiction: typeof MAINLAND_JURISDICTION;
  timeZone: typeof CN_DEADLINE_TIME_ZONE;
  ruleStatus: "draft";
  ruleVersion: string | null;
  profileVersion: string | null;
  coveredYears: number[];
};
export type CnDeadlineResult = DeadlineMetadata & ({
  status: "calculated";
  rule: Rule;
  triggerDate: string;
  nominalDue: string;
  due: string;
  extended: boolean;
  covered: boolean;
  warnings: string[];
  institutionPeriod?: InstitutionPeriodTrace;
  details: DeadlineCandidateDetails;
  receipt: DeadlineCalculation;
} | {
  status: "needs_information" | "rule_not_found" | "resources_unavailable";
  message: string;
  missingFacts: string[];
});

async function readResource(path: string, parse: (content: string) => unknown): Promise<unknown> {
  const { TomlError } = await import("smol-toml");
  try {
    return parse(await readFile(path, "utf8"));
  } catch (error) {
    if (isMissingFile(error) || error instanceof SyntaxError || error instanceof TomlError) return undefined;
    throw error;
  }
}

async function loadCalendars(root: string): Promise<CnCalendar[]> {
  const calendars = await Promise.all(CALENDAR_YEARS.map(async year => {
    const raw = await readResource(join(root, `${MAINLAND_JURISDICTION}-${year}.json`), JSON.parse);
    const calendar = CalendarSchema.safeParse(raw);
    return calendar.success && calendar.data.year === year ? calendar.data : null;
  }));
  return calendars.filter(calendar => calendar !== null);
}

async function loadDeadlineResources() {
  const { parse: parseToml } = await import("smol-toml");
  const scope = await jurisdictionProvider.forSelection([MAINLAND_JURISDICTION]);
  const rulesDirectory = jurisdictionProvider.resourcePath(scope, "deadlineRules");
  const [rawTable, rawContentbTable, rawProfile, calendars] = await Promise.all([
    readResource(join(rulesDirectory, "cn-rules.json"), JSON.parse),
    readResource(join(rulesDirectory, "cn-rules-contentb.json"), JSON.parse),
    readResource(join(jurisdictionProvider.resourcePath(scope, "profile"), "profile.toml"), parseToml),
    loadCalendars(jurisdictionProvider.resourcePath(scope, "calendars")),
  ]);
  const table = RuleTableSchema.safeParse(rawTable);
  const contentbTable = RuleTableSchema.safeParse(rawContentbTable);
  const profile = z.object({ id: z.literal(MAINLAND_JURISDICTION), version: z.string().min(1) }).safeParse(rawProfile);
  const baseRules = table.success ? table.data.rules : [];
  const baseIds = new Set(baseRules.map(rule => rule.id));
  const supplementRules = contentbTable.success ? contentbTable.data.rules : [];
  const duplicateIds = supplementRules.filter(rule => baseIds.has(rule.id)).map(rule => rule.id);
  const contentbIssues = [
    ...(!contentbTable.success ? ["内容补充规则表缺失或格式无法读取；仍使用已有规则。"] : []),
    ...(duplicateIds.length ? [`内容补充规则编号已存在，保留主表并跳过增量：${duplicateIds.join("、")}`] : []),
  ];
  const rules = table.success
    ? [...baseRules, ...supplementRules.filter(rule => !baseIds.has(rule.id))]
    : [];
  const version = table.success
    ? [table.data.version, ...(contentbTable.success ? [contentbTable.data.version] : [])].join(" + ")
    : null;
  const notes = table.success
    ? [...new Set([
      ...table.data.notes,
      ...(contentbTable.success ? contentbTable.data.notes : []),
      ...contentbIssues,
    ])]
    : [];
  return {
    jurisdiction: MAINLAND_JURISDICTION,
    status: "draft" as const,
    version,
    profileVersion: profile.success ? profile.data.version : null,
    coveredYears: calendars.map(calendar => calendar.year),
    notes,
    rules,
    issues: [
      ...(!table.success ? ["期限规则表缺失或格式无法读取。"] : []),
      ...(!profile.success ? ["中国内地法域档案缺失或格式无法读取。"] : []),
      ...contentbIssues,
    ],
    calendars,
  };
}

export async function listCnDeadlineRules() {
  const { calendars, ...table } = await loadDeadlineResources();
  return { ...table, calendarSources: calendars.map(calendar => ({ year: calendar.year, ...calendar.source })) };
}

/** Bind the caller's runtime store so the returned function accepts the shared input alone. */
export function createCnDeadlineService(store: CalculationStore) {
  return (input: CnDeadlineInput) => calculateCnDeadline(input, store);
}

export async function calculateCnDeadline(input: CnDeadlineInput, store: CalculationStore, matterSnapshot?: DeadlineMatterSnapshot): Promise<CnDeadlineResult> {
  const resources = await loadDeadlineResources();
  const common: DeadlineMetadata = {
    jurisdiction: MAINLAND_JURISDICTION, timeZone: CN_DEADLINE_TIME_ZONE, ruleStatus: "draft",
    ruleVersion: resources.version, profileVersion: resources.profileVersion, coveredYears: resources.coveredYears,
  };
  const unavailable = (status: "needs_information" | "rule_not_found" | "resources_unavailable", message: string, missingFacts: string[]): CnDeadlineResult =>
    ({ ...common, status, message, missingFacts });
  if (!resources.version || !resources.profileVersion) {
    return unavailable("resources_unavailable", resources.issues.join(" "), []);
  }

  const { ruleId, triggerDate, options, workspaceId } = input;
  if (!ruleId) return unavailable("needs_information", "请选择适用的中国内地期限规则。", ["规则编号"]);
  const requestedRule = resources.rules.find(rule => rule.id === ruleId);
  if (!requestedRule) return unavailable("rule_not_found", `未找到期限规则 ${ruleId}。请查看中国内地期限规则表。`, ["有效规则编号"]);

  const missingFacts: string[] = [];
  if (!triggerDate || !isCnDate(triggerDate)) missingFacts.push(`${requestedRule.trigger}（YYYY-MM-DD）`);
  if (requestedRule.validityDate === "awardDate" && (!options?.awardDate || !isCnDate(options.awardDate))) {
    missingFacts.push("仲裁裁决作出日期（YYYY-MM-DD）");
  }
  if (requestedRule.parameters?.electronicServiceDate && options?.serviceMethod === "electronic" && options.electronicServiceConfirmed !== true) {
    missingFacts.push("根据送达规则或送达凭证确认的电子送达生效日期");
  }
  const designated = requestedRule.parameters?.designatedAmount ? options?.amount : undefined;
  if (requestedRule.parameters?.designatedAmount && !designated) missingFacts.push("法院通知载明的天数");
  if (missingFacts.length || !triggerDate) return unavailable("needs_information", "请补充期限计算所需的触发事实。", missingFacts);

  const validityDate = requestedRule.validityDate === "awardDate" ? options?.awardDate : triggerDate;
  if (!validityDate) return unavailable("needs_information", "请补充仲裁裁决作出日期。", ["仲裁裁决作出日期"]);
  const arbitration = ruleId === ARBITRATION_RULE || ruleId === LEGACY_ARBITRATION_RULE;
  const selectedRuleId = arbitration ? (validityDate < ARBITRATION_CHANGE ? LEGACY_ARBITRATION_RULE : ARBITRATION_RULE) : ruleId;
  const listed = resources.rules.find(item => item.id === selectedRuleId);
  // A court-designated period takes its length from the notice, so the receipt names it.
  const rule = listed && designated ? { ...listed, amount: designated, name: `${listed.name}（${designated}日）` } : listed;
  if (!rule) return unavailable("rule_not_found", "规则表缺少对应裁决日期的撤销仲裁裁决规则。", ["适用版本的规则"]);
  if (matterSnapshot) {
    assertDeadlineMatterApplies(matterSnapshot, MAINLAND_JURISDICTION);
    assertCnDeadlineProcedure(matterSnapshot, rule.id, rule.parameters?.institutionalCalendar !== undefined);
  }
  if (arbitration && triggerDate < validityDate) {
    return unavailable("needs_information", "收到裁决书的日期早于裁决作出日期，请核对。", ["裁决作出日和收到裁决书日期"]);
  }
  if ((rule.validFrom && validityDate < rule.validFrom) || (rule.validTo && validityDate > rule.validTo)) {
    return unavailable("rule_not_found", `规则表中「${rule.name}」的版本不覆盖 ${validityDate}。请核对当时生效的规则。`, ["适用版本的规则"]);
  }

  const makeupWorkdayCounts = rule.unit === "workday" || (options?.makeupWorkdayCounts ?? rule.parameters?.makeupWorkdayCounts ?? true);
  let period: ReturnType<typeof computeArbitrationAwareCnPeriod>;
  try {
    if (rule.unit === "workday") {
      const workdayPeriod = computeCnWorkdayPeriod({ triggerDate, amount: rule.amount, calendars: resources.calendars });
      if ("uncoveredDate" in workdayPeriod) {
        return unavailable(
          "needs_information", `${workdayPeriod.uncoveredDate} 日历未覆盖，无法确定第 ${rule.amount} 个工作日，请核对调休安排并人工计算。`,
          [`${workdayPeriod.uncoveredDate.slice(0, 4)} 年工作日历`],
        );
      }
      period = { ...workdayPeriod, warnings: [] };
    } else {
      period = computeArbitrationAwareCnPeriod({
        triggerDate,
        amount: rule.amount,
        unit: rule.unit,
        calendars: resources.calendars,
        makeupWorkdayCounts,
        institutionalCalendar: rule.parameters?.institutionalCalendar,
        servicePlace: options?.arbitrationServicePlace,
      });
    }
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return unavailable("needs_information", "按该规则无法生成有效日期，请核对触发日期。", ["有效触发日期"]);
  }
  const warnings = [...period.warnings];
  if (!period.covered && warnings.length === 0) warnings.push(COVERAGE_WARNING);
  if (period.institutionPeriod && period.institutionPeriod.servicePlace !== MAINLAND_JURISDICTION) {
    warnings.push("系统按 Asia/Shanghai 保存全天候选，+08:00 截止时刻不表示已认定送达地的法定截止时刻；当地日期、时区及提交时刻仍需核对。");
  }
  if (arbitration && validityDate < ARBITRATION_CHANGE && triggerDate >= ARBITRATION_CHANGE) {
    warnings.push("裁决作出与收到裁决书跨越新仲裁法施行日，按裁决作出日展示草案规则，请人工核对衔接适用。");
  } else if (arbitration && validityDate < ARBITRATION_CHANGE && period.due >= ARBITRATION_CHANGE) {
    warnings.push("旧法期间跨越新仲裁法施行日，请人工核对衔接适用。");
  }

  const basis = rule.unit === "workday" || rule.parameters?.institutionalCalendar || rule.parameters?.countingBasis === "civil-code" || rule.basis.some(
    item => item.law === PROCEDURAL_COUNTING_BASIS.law && item.article === PROCEDURAL_COUNTING_BASIS.article,
  ) ? rule.basis : [...rule.basis, PROCEDURAL_COUNTING_BASIS];
  const steps: DeadlineStep[] = [
    { label: "确认触发事实", date: triggerDate, note: rule.trigger },
    ...(options?.serviceMethod === "electronic" && options.electronicServiceConfirmed
      ? [{ label: "电子送达生效日", date: triggerDate, note: "使用你按适用规定或送达凭证确认的日期" }] : []),
    ...(arbitration ? [{ label: "依裁决作出日选择规则版本", date: validityDate, note: `选用「${rule.name}」` }] : []),
    ...period.steps,
    ...warnings.filter(warning => !period.steps.some(step => step.note === warning || step.label === warning)).map(note => ({ label: "需人工核对", note })),
    ...rule.notes.map(note => ({ label: "适用说明", note })),
  ];
  const details: DeadlineCandidateDetails = {
    status: "draft", basis, steps, ruleVersion: resources.version, profileVersion: resources.profileVersion,
    coveredYears: period.coveredYears, covered: period.covered, nominalDue: period.nominalDue, remindDays: rule.remindDays,
  };
  const version = `${ENGINE_VERSION} / 规则表 ${resources.version} / 法域档案 ${resources.profileVersion} / 日历 ${period.coveredYears.join("、") || "无"}`
    + (period.institutionPeriod ? ` / 机构起算 ${ARBITRATION_PERIOD_ADAPTER_VERSION}` : "");
  const codeHash = createHash("sha256").update(JSON.stringify({
    engine: ENGINE_VERSION,
    compute: computeCnPeriod.toString(),
    workdayCompute: computeCnWorkdayPeriod.toString(),
    workday: isCnWorkday.toString(),
    arbitrationAdapter: ARBITRATION_PERIOD_ADAPTER_VERSION,
    arbitrationCompute: computeArbitrationAwareCnPeriod.toString(),
    rule,
    calendars: resources.calendars,
  })).digest("hex");
  const receipt = store.recordCalculation(workspaceId, {
    skill: SKILL, version, rule: rule.name, ...(matterSnapshot ? { matterSnapshot } : {}),
    input: {
      workspaceId, ruleId: rule.id, requestedRuleId: ruleId, triggerDate, options: { ...options, makeupWorkdayCounts },
      ...(period.institutionPeriod ? { institutionPeriod: period.institutionPeriod } : {}),
      ruleVersion: details.ruleVersion, profileVersion: details.profileVersion,
      coveredYears: details.coveredYears, covered: details.covered, nominalDue: details.nominalDue, status: "draft",
    },
    deadlineDay: period.due, timeZone: CN_DEADLINE_TIME_ZONE,
    cutoff: `${period.due}T23:59:59+08:00`,
    trace: [...steps.map(step => [step.label, step.date, step.note].filter(Boolean).join(" · ")), "回执按全天期限记录，具体提交时间以适用规定或受理机关通知为准。"],
    sources: [...new Set([
      ...basis.map(item => item.url),
      ...(period.institutionPeriod?.calendarApplied === false
        ? []
        : resources.calendars.map(calendar => calendar.source.url)),
    ])],
  }, codeHash);
  return {
    ...common,
    status: "calculated",
    rule,
    triggerDate,
    nominalDue: period.nominalDue,
    due: period.due,
    extended: period.extended,
    covered: period.covered,
    coveredYears: period.coveredYears,
    warnings,
    details,
    receipt,
    ...(period.institutionPeriod ? { institutionPeriod: period.institutionPeriod } : {}),
  };
}
