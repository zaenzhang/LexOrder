import { MAINLAND_JURISDICTION } from "../mainland.js";
import {
  computeCnPeriod,
  isCnDate,
  isCnWorkday,
  type CnCalendar,
  type CnPeriodResult,
  type CnPeriodUnit,
} from "./cn-periods.js";

export const ARBITRATION_PERIOD_ADAPTER_VERSION = "arbitration-start-v1";
export type InstitutionalCalendar = "next-day" | "next-working-day";
export type ArbitrationServicePlace = typeof MAINLAND_JURISDICTION | "other" | "unknown";

export type InstitutionPeriodTrace = {
  originalTriggerDate: string;
  firstCalendarDay: string;
  adjustedStart: string | null;
  startWasAdjusted: boolean;
  startConvention: InstitutionalCalendar;
  servicePlace: ArbitrationServicePlace;
  calendarApplied: boolean;
  nominalOnly: boolean;
};

type ArbitrationPeriodInput = {
  triggerDate: string;
  amount: number;
  unit: CnPeriodUnit;
  calendars: readonly CnCalendar[];
  makeupWorkdayCounts?: boolean;
  institutionalCalendar?: InstitutionalCalendar;
  servicePlace?: ArbitrationServicePlace;
};

export type ArbitrationPeriodResult = CnPeriodResult & {
  warnings: string[];
  institutionPeriod?: InstitutionPeriodTrace;
};

function shiftDate(value: string, days: number): string {
  if (!isCnDate(value)) throw new RangeError("触发日期须为有效的 YYYY-MM-DD。");
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  const shifted = date.toISOString().slice(0, 10);
  if (!isCnDate(shifted)) throw new RangeError("机构期间日期超出 YYYY-MM-DD 表示范围。");
  return shifted;
}

/**
 * Reuse the P2 calculation core while keeping the real service date in the trace.
 * BAC (2026) art. 7, SHIAC (2024) art. 86 and SCIA (2025) art. 65 move
 * a non-working first counting day as well as a non-working final day.
 * Unknown/other service-place calendars yield a labelled nominal candidate.
 */
export function computeArbitrationAwareCnPeriod(input: ArbitrationPeriodInput): ArbitrationPeriodResult {
  const convention = input.institutionalCalendar;
  if (!convention) return { ...computeCnPeriod(input), warnings: [] };

  const servicePlace = input.servicePlace ?? "unknown";
  const firstCalendarDay = shiftDate(input.triggerDate, 1);
  const makeupWorkdayCounts = input.makeupWorkdayCounts ?? true;

  const nominal = (warning: string): ArbitrationPeriodResult => {
    // An empty calendar prevents applying mainland holidays to another location.
    const period = computeCnPeriod({ ...input, calendars: [] });
    return {
      ...period,
      steps: [
        { label: "真实送达触发日", date: input.triggerDate },
        { label: "未调整的起算候选", date: firstCalendarDay, note: "尚未应用送达地日历" },
        { label: "公历名义到期候选", date: period.nominalDue, note: warning },
      ],
      warnings: [warning],
      institutionPeriod: {
        originalTriggerDate: input.triggerDate,
        firstCalendarDay,
        adjustedStart: null,
        startWasAdjusted: false,
        startConvention: convention,
        servicePlace,
        calendarApplied: false,
        nominalOnly: true,
      },
    };
  };

  if (servicePlace !== MAINLAND_JURISDICTION) {
    return nominal("送达地未确定或不在中国内地，尚无适用的送达地日历；显示公历名义候选，未作起算或末日休假调整，请按机构规则及通知核对。");
  }

  let adjustedStart = firstCalendarDay;
  const startSteps: CnPeriodResult["steps"] = [];
  if (convention === "next-working-day") {
    for (;;) {
      const working = isCnWorkday(adjustedStart, input.calendars, makeupWorkdayCounts);
      if (working === undefined) {
        return nominal("起算阶段缺少对应年份的中国内地日历；显示未调整的公历名义候选，请核对送达地首个工作日及末日。");
      }
      if (working) break;
      startSteps.push({ label: "机构起算日顺延", date: adjustedStart, note: "按送达地日历为非工作日，尚不开始累计期间" });
      adjustedStart = shiftDate(adjustedStart, 1);
    }
  }

  // Only the private arithmetic anchor changes. The public trigger remains true.
  const period = computeCnPeriod({
    ...input,
    triggerDate: shiftDate(adjustedStart, -1),
    makeupWorkdayCounts,
  });
  const warnings = period.covered ? [] : ["到期阶段缺少对应年份的中国内地日历；候选已反映已知的起算调整，末日休假仍需人工核对。"];
  return {
    ...period,
    steps: [
      { label: "真实送达触发日", date: input.triggerDate },
      ...startSteps,
      {
        label: "机构期间起算日",
        date: adjustedStart,
        note: convention === "next-working-day" ? "从送达次日起首个工作日累计，之后的期间内休息日照常计入" : "从送达次日起累计公历日",
      },
      ...period.steps.slice(2),
    ],
    warnings,
    institutionPeriod: {
      originalTriggerDate: input.triggerDate,
      firstCalendarDay,
      adjustedStart,
      startWasAdjusted: adjustedStart !== firstCalendarDay,
      startConvention: convention,
      servicePlace,
      calendarApplied: convention === "next-working-day" || period.covered,
      nominalOnly: !period.covered,
    },
  };
}
