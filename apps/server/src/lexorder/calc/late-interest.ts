import { z } from "zod"
import { CnMoneyInputSchema, formatCnAmount, roundFen, yuanToFen, type CnAmount } from "./cn-amount.js"

const interestPeriodSchema = z.object({
  principalYuan: CnMoneyInputSchema.describe("该段计息基数，以元计。"),
  startDate: z.iso.date().describe("已确定的计息首日，计入天数。"),
  endDate: z.iso.date().describe("已确定的计息末日，计入天数。"),
}).strict()

const generalInterestPeriodSchema = interestPeriodSchema.extend({
  rate: z.union([z.string().trim().min(1), z.number().finite().nonnegative()]).describe("生效法律文书确定的利率，0.06 表示百分之六。"),
  rateUnit: z.enum(["annual", "daily"]).optional().describe("年利率或日利率，默认年利率。"),
  annualDayCount: z.union([z.literal(360), z.literal(365)]).optional().describe("仅传年利率时可填，默认 365 日。"),
})

export const LateInterestInputSchema = z.object({
  doubledPeriods: z.array(interestPeriodSchema).describe("加倍部分的分段。基数为尚未清偿的金钱债务，扣除一般债务利息。"),
  generalPeriods: z.array(generalInterestPeriodSchema).optional().describe("生效法律文书确定一般债务利息时提供这些分段。"),
}).strict()

type InterestPeriod = z.infer<typeof interestPeriodSchema>
type GeneralInterestPeriod = z.infer<typeof generalInterestPeriodSchema>
export type LateInterestInput = z.infer<typeof LateInterestInputSchema>

interface InterestStep {
  kind: "doubled" | "general"
  startDate: string
  endDate: string
  days: number
  principal: CnAmount
  rate: string
  rateUnit: "annual" | "daily"
  annualDayCount?: 360 | 365
  interest: CnAmount
}

type InterestTerms = Pick<InterestStep, "rate" | "rateUnit" | "annualDayCount">
type InterestSegment = InterestPeriod & InterestTerms

export interface LateInterestResult {
  status: "draft"
  doubled: CnAmount
  general: CnAmount
  total: CnAmount
  basis: { title: string; article: string; url: string }[]
  steps: InterestStep[]
  notes: string[]
}

const interestLaw = {
  title: "最高人民法院关于执行程序中计算迟延履行期间的债务利息适用法律若干问题的解释（法释〔2014〕8号）",
  url: "https://www.court.gov.cn/zixun/xiangqing/6628.html",
}

const statutoryStartDate = "2014-08-01"
const dayMs = 86_400_000
const rateDecimalPlaces = 12
const rateScale = 10n ** BigInt(rateDecimalPlaces)
const interestScale = rateScale * 360n * 365n
const doubledDailyRate = "0.000175"

function dateMilliseconds(date: string): number {
  const parsed = new Date(`${date}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith("0000-")
    || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new RangeError(`无效的计息日期 ${date}，请使用 YYYY-MM-DD。`)
  }
  return parsed.getTime()
}

function scaledRate(value: string): bigint {
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d{1,3}))?$/i.exec(value)
  if (!match) throw new RangeError("利率须为非负数小数，例如 0.06 表示 6%。")
  const [, whole, decimal = "", exponent = "0"] = match
  const power = rateDecimalPlaces - decimal.length + Number(exponent)
  if (power < 0) throw new RangeError(`利率最多保留 ${rateDecimalPlaces} 位小数。`)
  return BigInt(whole + decimal) * (10n ** BigInt(power))
}

function addInterestSteps(
  kind: InterestStep["kind"],
  periods: readonly InterestSegment[],
  steps: InterestStep[],
): bigint {
  let accrued = 0n
  let displayed = 0n
  for (const { startDate, endDate, principalYuan, rate, rateUnit, annualDayCount } of periods) {
    const days = (dateMilliseconds(endDate) - dateMilliseconds(startDate)) / dayMs + 1
    if (days < 1) throw new RangeError("计息末日须在首日当天或之后。")
    if (kind === "doubled" && startDate < statutoryStartDate) {
      throw new RangeError("2014-08-01 前的迟延履行利息适用旧规则，请分开计算。")
    }
    const principal = yuanToFen(principalYuan)
    if (principal < 0n) throw new RangeError("计息基数须大于或等于零。")
    const dayDivisor = BigInt(annualDayCount ?? 1)
    accrued += principal * scaledRate(rate) * BigInt(days) * (interestScale / (rateScale * dayDivisor))
    const rounded = roundFen(accrued, interestScale)
    steps.push({
      kind,
      startDate,
      endDate,
      days,
      principal: formatCnAmount(principal),
      rate,
      rateUnit,
      ...(annualDayCount !== undefined ? { annualDayCount } : {}),
      interest: formatCnAmount(rounded - displayed),
    })
    displayed = rounded
  }
  return displayed
}

function generalTerms(period: GeneralInterestPeriod): InterestTerms {
  const rate = String(period.rate).trim()
  if (period.rateUnit === "daily") {
    if (period.annualDayCount !== undefined) throw new RangeError("使用日利率时无需指定年折算天数。")
    return { rate, rateUnit: "daily" }
  }
  const annualDayCount = period.annualDayCount ?? 365
  if (annualDayCount !== 360 && annualDayCount !== 365) throw new RangeError("年折算天数须为 360 或 365。")
  return { rate, rateUnit: "annual", annualDayCount }
}

export function calculateLateInterest(input: LateInterestInput): LateInterestResult {
  const generalPeriods = input.generalPeriods ?? []
  if (input.doubledPeriods.length === 0 && generalPeriods.length === 0) {
    throw new RangeError("请提供至少一个已确定的计息段。")
  }
  const doubledSegments = input.doubledPeriods.map<InterestSegment>((period) => ({
    ...period,
    rate: doubledDailyRate,
    rateUnit: "daily",
  }))
  const generalSegments = generalPeriods.map((period) => ({ ...period, ...generalTerms(period) }))
  const steps: InterestStep[] = []
  const doubled = addInterestSteps("doubled", doubledSegments, steps)
  const general = addInterestSteps("general", generalSegments, steps)
  return {
    status: "draft",
    doubled: formatCnAmount(doubled),
    general: formatCnAmount(general),
    total: formatCnAmount(doubled + general),
    basis: [
      { title: "中华人民共和国民事诉讼法（2023年修正）", article: "第二百六十四条", url: "https://ipc.court.gov.cn/zh-cn/news/view-6231.html" },
      { ...interestLaw, article: "第一条至第四条、第七条" },
    ],
    steps,
    notes: [
      "每段使用已确定的计息首日与末日，含首尾，按自然日计。分段时请按履行、划拨、基数变化和依法暂停计息等事实划定区间。",
      "加倍部分以尚未清偿的金钱债务为基数，扣除一般债务利息；日利率为万分之一点七五。",
      "一般债务利息依生效法律文书计算。传入年利率时默认按 365 日折算，可按文书确定的口径选择 360 日或直接传入日利率。",
      "两类利息分别按各自累计值四舍五入到分，分段金额为本段后与前一段的累计取整差额。",
    ],
  }
}
