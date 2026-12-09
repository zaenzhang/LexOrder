import { MAINLAND_JURISDICTION } from "../mainland.js";
export type CnCalendar = {
  jurisdiction: typeof MAINLAND_JURISDICTION;
  year: number;
  status: "draft";
  source: {
    title: string;
    url: string;
    publishedAt: string;
  };
  holidays: readonly { date: string; name: string }[];
  workdays: readonly { date: string; name: string }[];
};

export type CnPeriodUnit = "day" | "month" | "year";

type CnPeriodInput = {
  triggerDate: string;
  amount: number;
  unit: CnPeriodUnit;
  calendars: readonly CnCalendar[];
  excludeStartDay?: boolean;
  makeupWorkdayCounts?: boolean;
};

type CnPeriodStep = { label: string; date?: string; note?: string };

export type CnPeriodResult = {
  nominalDue: string;
  due: string;
  extended: boolean;
  covered: boolean;
  coveredYears: number[];
  steps: CnPeriodStep[];
};

const DAY_UNITS: Record<CnPeriodUnit, string> = { day: "日", month: "个月", year: "年" };

function parseDate(date: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith("0000-")) return undefined;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
    ? parsed
    : undefined;
}

export function isCnDate(date: string): boolean {
  return parseDate(date) !== undefined;
}

function formatDate(date: Date): string {
  const year = date.getUTCFullYear();
  if (!Number.isFinite(year) || year < 1 || year > 9999) {
    throw new RangeError("计算日期超出 YYYY-MM-DD 表示范围。");
  }
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function addMonths(date: Date, months: number): { date: Date; clamped: boolean } {
  const target = new Date(date.getTime());
  target.setUTCDate(1);
  target.setUTCMonth(target.getUTCMonth() + months);

  const monthEnd = new Date(target.getTime());
  monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1, 0);
  const lastDay = monthEnd.getUTCDate();
  const triggerDay = date.getUTCDate();
  target.setUTCDate(Math.min(lastDay, triggerDay));
  return { date: target, clamped: lastDay < triggerDay };
}

function describeWorkday(
  date: string,
  parsed: Date,
  calendars: readonly CnCalendar[],
  makeupWorkdayCounts: boolean,
): { working: boolean; note: string } | undefined {
  const calendar = calendars.find((entry) => entry.year === parsed.getUTCFullYear());
  if (!calendar) return undefined;

  const holiday = calendar.holidays.find((entry) => entry.date === date);
  if (holiday) return { working: false, note: `${holiday.name}放假` };

  const makeup = calendar.workdays.find((entry) => entry.date === date);
  if (makeup) {
    return {
      working: makeupWorkdayCounts,
      note: makeupWorkdayCounts ? makeup.name : `${makeup.name}，按参数作为休息日处理`,
    };
  }

  if (parsed.getUTCDay() === 0 || parsed.getUTCDay() === 6) {
    return { working: false, note: "周末休息日" };
  }
  return { working: true, note: "普通工作日" };
}

/** 日历缺少该年份时返回 undefined。 */
export function isCnWorkday(
  date: string,
  calendars: readonly CnCalendar[],
  makeupWorkdayCounts = true,
): boolean | undefined {
  const parsed = parseDate(date);
  if (!parsed) throw new RangeError("日期须为有效的 YYYY-MM-DD。");
  return describeWorkday(date, parsed, calendars, makeupWorkdayCounts)?.working;
}

function parsePeriodTrigger(triggerDate: string, amount: number): Date {
  const trigger = parseDate(triggerDate);
  if (!trigger) throw new RangeError("触发日期须为有效的 YYYY-MM-DD。");
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new RangeError("期间数量须为正整数。");
  }
  return trigger;
}

function calendarYears(calendars: readonly CnCalendar[]): number[] {
  return [...new Set(calendars.map(calendar => calendar.year))].sort((a, b) => a - b);
}

/** Count workdays following the trigger. A calendar gap prevents determining the last workday. */
export function computeCnWorkdayPeriod({
  triggerDate,
  amount,
  calendars,
}: Pick<CnPeriodInput, "triggerDate" | "amount" | "calendars">): CnPeriodResult | { uncoveredDate: string } {
  const trigger = parsePeriodTrigger(triggerDate, amount);
  const firstDay = addDays(trigger, 1);
  const steps: CnPeriodStep[] = [
    { label: "触发日", date: triggerDate },
    { label: "开始逐日核算", date: formatDate(firstDay), note: "开始当日不计入" },
    { label: "计算口径", note: `累计 ${amount} 个工作日，休息日不计入，公布的补班日计入` },
  ];
  let counted = 0;
  for (let cursor = firstDay; ; cursor = addDays(cursor, 1)) {
    const date = formatDate(cursor);
    const day = describeWorkday(date, cursor, calendars, true);
    if (!day) return { uncoveredDate: date };
    if (!day.working) {
      steps.push({ label: "休息日不计入", date, note: day.note });
      continue;
    }
    counted += 1;
    steps.push({ label: `第 ${counted} 个工作日`, date, note: day.note });
    if (counted === amount) {
      steps.push({ label: "到期日", date, note: `累计满 ${amount} 个工作日` });
      return { nominalDue: date, due: date, extended: false, covered: true, coveredYears: calendarYears(calendars), steps };
    }
  }
}

/**
 * 按公历累计期间并依据《中华人民共和国民事诉讼法》第八十五条顺延。
 * 月、年期间对应日与月底口径参照《中华人民共和国民法典》第二百零二条。
 */
export function computeCnPeriod({
  triggerDate,
  amount,
  unit,
  calendars,
  excludeStartDay = true,
  makeupWorkdayCounts = true,
}: CnPeriodInput): CnPeriodResult {
  const trigger = parsePeriodTrigger(triggerDate, amount);

  const steps: CnPeriodStep[] = [
    { label: "触发日", date: triggerDate },
    {
      label: "起算日",
      date: excludeStartDay ? formatDate(addDays(trigger, 1)) : triggerDate,
      note: excludeStartDay ? "开始当日不计入" : "按参数计入开始当日",
    },
  ];

  let end: Date;
  let note: string;
  if (unit === "day") {
    end = addDays(trigger, amount - (excludeStartDay ? 0 : 1));
    note = `累计 ${amount} 个公历日，期间内的周末与节假日照常计入`;
  } else {
    const target = addMonths(trigger, unit === "month" ? amount : amount * 12);
    end = excludeStartDay ? target.date : addDays(target.date, -1);
    const ending = target.clamped ? "到期月无对应日，取月末" : "取到期月对应日";
    note = `按公历加 ${amount} ${DAY_UNITS[unit]}，${ending}`;
    if (!excludeStartDay) note += "，计入开始当日时将所得日期前移一日";
  }

  const nominalDue = formatDate(end);
  const coveredYears = calendarYears(calendars);
  steps.push(
    { label: "名义到期日", date: nominalDue, note },
    { label: "补班处理", note: makeupWorkdayCounts ? "补班周末算工作日" : "补班周末算休息日" },
  );

  for (let cursor = end; ; cursor = addDays(cursor, 1)) {
    const date = formatDate(cursor);
    const day = describeWorkday(date, cursor, calendars, makeupWorkdayCounts);
    if (!day) {
      steps.push({ label: "日历覆盖", date, note: "日历未覆盖，请人工核对" });
      return { nominalDue, due: nominalDue, extended: false, covered: false, coveredYears, steps };
    }

    if (day.working) {
      const extended = date !== nominalDue;
      steps.push({
        label: extended ? "顺延到期日" : "到期日",
        date,
        note: extended ? `${day.note}，为其后首个工作日` : `${day.note}，无需顺延`,
      });
      return { nominalDue, due: date, extended, covered: true, coveredYears, steps };
    }

    steps.push({ label: "休息日顺延", date, note: day.note });
  }
}
