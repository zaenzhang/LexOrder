import { z } from "zod"
import { CnMoneyInputSchema, formatCnAmount, roundFen, yuanToFen, type CnAmount } from "./cn-amount.js"

export const courtFeeKinds = [
  "property", "divorce", "personality-rights", "other-non-property", "intellectual-property",
  "labor", "administrative-ip-maritime", "administrative-other", "jurisdiction-objection",
  "preservation", "enforcement", "payment-order", "public-notice", "arbitration-review", "bankruptcy",
  "maritime-limitation-fund", "maritime-injunction", "maritime-lien-notice",
  "maritime-claim-registration", "maritime-common-average",
] as const

export const courtFeeReductions = [
  "mediation", "withdrawal", "summary-procedure", "consolidated-counterclaim",
  "consolidated-independent-third-party",
] as const

type CourtFeeKind = typeof courtFeeKinds[number]
type CourtFeeReduction = typeof courtFeeReductions[number]

export const CourtFeeInputSchema = z.object({
  kind: z.enum(courtFeeKinds).describe("收费项目和案件类型。管辖权异议仅指法院认定异议不成立的情形。"),
  amountYuan: CnMoneyInputSchema.optional().describe("按案件类型提供标的额、财产总额、赔偿额、实际保全额或执行金额，以元计。"),
  baseFeeYuan: CnMoneyInputSchema.optional().describe("已知的按件收费标准，以元计。缺少具体标准时返回法定区间。"),
  reduction: z.enum(courtFeeReductions).optional().describe("适用的案件受理费减半事由，填写一种。"),
}).strict()

export type CourtFeeInput = z.infer<typeof CourtFeeInputSchema>

type FeeDisplay = { type: "amount"; amount: CnAmount } | { type: "range"; min: CnAmount; max: CnAmount }

interface CourtFeeStep {
  label: string
  fee: FeeDisplay
  taxable?: CnAmount
  ratePercent?: string
}

const feeLaw = {
  title: "诉讼费用交纳办法（国务院令第481号）",
  url: "https://www.gov.cn/gongbao/content/2007/content_512694.htm",
}
const litigationInterpretation = {
  title: "最高人民法院关于适用《中华人民共和国民事诉讼法》的解释",
  article: "第二百零六条",
  url: "https://www.court.gov.cn/fabu/xiangqing/353651.html",
}

export interface CourtFeeResult {
  status: "draft"
  kind: CourtFeeKind
  fee: FeeDisplay
  basis: { title: string; article: string; url: string }[]
  steps: CourtFeeStep[]
  notes: string[]
}

interface FlatFee {
  label: string
  article: string
  minYuan: bigint
  maxYuan?: bigint
}

const flatFees: Partial<Record<CourtFeeKind, FlatFee>> = {
  divorce: { label: "离婚案件", article: "第十三条第二项第一目", minYuan: 50n, maxYuan: 300n },
  "personality-rights": { label: "侵害人格权案件", article: "第十三条第二项第二目", minYuan: 100n, maxYuan: 500n },
  "other-non-property": { label: "其他非财产案件", article: "第十三条第二项第三目", minYuan: 50n, maxYuan: 100n },
  "intellectual-property": { label: "无争议金额或价额的知识产权民事案件", article: "第十三条第三项", minYuan: 500n, maxYuan: 1_000n },
  labor: { label: "劳动争议案件", article: "第十三条第四项", minYuan: 10n },
  "administrative-ip-maritime": { label: "商标、专利、海事行政案件", article: "第十三条第五项第一目", minYuan: 100n },
  "administrative-other": { label: "其他应收费的行政案件", article: "第十三条第五项第二目", minYuan: 50n },
  "jurisdiction-objection": { label: "管辖权异议不成立", article: "第十三条第六项", minYuan: 50n, maxYuan: 100n },
  enforcement: { label: "无执行金额或价额的执行申请", article: "第十四条第一项第一目", minYuan: 50n, maxYuan: 500n },
  "public-notice": { label: "公示催告申请", article: "第十四条第四项", minYuan: 100n },
  "arbitration-review": { label: "撤销仲裁裁决或认定仲裁协议效力申请", article: "第十四条第五项", minYuan: 400n },
  "maritime-limitation-fund": { label: "设立海事赔偿责任限制基金申请", article: "第十四条第七项第一目", minYuan: 1_000n, maxYuan: 10_000n },
  "maritime-injunction": { label: "海事强制令申请", article: "第十四条第七项第二目", minYuan: 1_000n, maxYuan: 5_000n },
  "maritime-lien-notice": { label: "船舶优先权催告申请", article: "第十四条第七项第三目", minYuan: 1_000n, maxYuan: 5_000n },
  "maritime-claim-registration": { label: "海事债权登记申请", article: "第十四条第七项第四目", minYuan: 1_000n },
  "maritime-common-average": { label: "共同海损理算申请", article: "第十四条第七项第五目", minYuan: 1_000n },
}

const reductionReasons: Record<CourtFeeReduction, { label: string; article: string }> = {
  mediation: { label: "调解结案，案件受理费减半", article: "第十五条" },
  withdrawal: { label: "申请撤诉，案件受理费减半", article: "第十五条" },
  "summary-procedure": { label: "简易程序，案件受理费减半", article: "第十六条" },
  "consolidated-counterclaim": { label: "法院决定合并审理反诉，反诉受理费减半", article: "第十八条" },
  "consolidated-independent-third-party": { label: "法院决定合并审理有独立请求权第三人的请求，该请求的受理费减半", article: "第十八条" },
}

type Tier = readonly [upperYuan: bigint | null, basisPoints: bigint]

const propertyTiers: readonly Tier[] = [
  [100_000n, 250n], [200_000n, 200n], [500_000n, 150n], [1_000_000n, 100n],
  [2_000_000n, 90n], [5_000_000n, 80n], [10_000_000n, 70n], [20_000_000n, 60n], [null, 50n],
]
const enforcementTiers: readonly Tier[] = [
  [500_000n, 150n], [5_000_000n, 100n], [10_000_000n, 50n], [null, 10n],
]

// 把基点、二分之一和三分之一换成共同的分母，费率、倍数与上限都按整数精确计算。
const feeScale = 60_000n
const fenPerYuan = 100n

function displayFee(min: bigint, max = min): FeeDisplay {
  const minimum = formatCnAmount(roundFen(min, feeScale))
  return min === max
    ? { type: "amount", amount: minimum }
    : { type: "range", min: minimum, max: formatCnAmount(roundFen(max, feeScale)) }
}

function fixedFee(steps: CourtFeeStep[], label: string, yuan: bigint): bigint {
  const scaledFee = yuan * fenPerYuan * feeScale
  steps.push({ label, fee: displayFee(scaledFee) })
  return scaledFee
}

function tierFees(steps: CourtFeeStep[], amount: bigint, firstLowerYuan: bigint, tiers: readonly Tier[]): bigint {
  let lowerYuan = firstLowerYuan
  let sum = 0n
  for (const [upperYuan, basisPoints] of tiers) {
    const lower = lowerYuan * fenPerYuan
    if (amount <= lower) break
    const upper = upperYuan === null ? amount : upperYuan * fenPerYuan
    const taxable = (amount < upper ? amount : upper) - lower
    const fee = taxable * basisPoints * (feeScale / 10_000n)
    steps.push({
      label: upperYuan === null ? `超过 ${lowerYuan} 元的部分` : `超过 ${lowerYuan} 元至 ${upperYuan} 元的部分`,
      fee: displayFee(fee),
      taxable: formatCnAmount(taxable),
      ratePercent: formatCnAmount(basisPoints).yuan,
    })
    sum += fee
    if (upperYuan === null) break
    lowerYuan = upperYuan
  }
  return sum
}

function propertyFee(steps: CourtFeeStep[], amount: bigint): bigint {
  return fixedFee(steps, "1 万元以内部分按件收费", 50n) + tierFees(steps, amount, 10_000n, propertyTiers)
}

function capFee(steps: CourtFeeStep[], fee: bigint, maxYuan: bigint): bigint {
  const cap = maxYuan * fenPerYuan * feeScale
  if (fee <= cap) return fee
  steps.push({ label: `按 ${maxYuan} 元法定上限计收`, fee: displayFee(cap) })
  return cap
}

function parseNonnegativeAmount(value: string | number | undefined, field: string): bigint | undefined {
  if (value === undefined) return undefined
  const amount = yuanToFen(value)
  if (amount < 0n) throw new RangeError(`${field}须大于或等于零。`)
  return amount
}

export function calculateCourtFee(input: CourtFeeInput): CourtFeeResult {
  const amount = parseNonnegativeAmount(input.amountYuan, "案件金额")
  const chosenBase = parseNonnegativeAmount(input.baseFeeYuan, "按件收费标准")
  const steps: CourtFeeStep[] = []
  const notes = ["分段累计和法定比例按整数精确运算，金额显示四舍五入到分。"]
  const basis: CourtFeeResult["basis"] = []
  const usesAmountInstead = amount !== undefined && (input.kind === "intellectual-property" || input.kind === "enforcement")
  const flat = usesAmountInstead ? undefined : flatFees[input.kind]
  if (chosenBase !== undefined && !flat) throw new RangeError("该项费用按法定公式计算，无需提供按件收费标准。")
  if (input.reduction && (flat?.article.startsWith("第十四条") || input.kind === "enforcement"
    || input.kind === "preservation" || input.kind === "payment-order" || input.kind === "bankruptcy"
    || input.kind === "jurisdiction-objection")) {
    throw new RangeError("该减半事由适用于案件受理费，请单独计算申请费或管辖权异议费。")
  }

  let min: bigint
  let max: bigint
  if (flat) {
    const minimum = flat.minYuan * fenPerYuan
    const maximum = (flat.maxYuan ?? flat.minYuan) * fenPerYuan
    if (chosenBase !== undefined && (chosenBase < minimum || chosenBase > maximum)) {
      throw new RangeError(`按件收费标准须在 ${flat.minYuan} 至 ${flat.maxYuan ?? flat.minYuan} 元的法定范围内。`)
    }
    min = (chosenBase ?? minimum) * feeScale
    max = (chosenBase ?? maximum) * feeScale
    steps.push({ label: `${flat.label}按件收费`, fee: displayFee(min, max) })
    basis.push({ ...feeLaw, article: flat.article })
    if (min !== max) notes.push("按件收费列出法定区间，请以适用的当地区间标准或法院收费通知核对具体金额。")

    let extra = 0n
    if (amount !== undefined && input.kind === "divorce") {
      extra = tierFees(steps, amount, 200_000n, [[null, 50n]])
      if (amount <= 200_000n * fenPerYuan) fixedFee(steps, "财产分割总额在 20 万元以内，追加费用为零", 0n)
    } else if (amount !== undefined && input.kind === "personality-rights") {
      extra = tierFees(steps, amount, 50_000n, [[100_000n, 100n], [null, 50n]])
      if (amount <= 50_000n * fenPerYuan) fixedFee(steps, "损害赔偿金额在 5 万元以内，追加费用为零", 0n)
    }
    min += extra
    max += extra
  } else {
    let fee: bigint
    if (input.kind === "preservation") {
      fee = fixedFee(steps, "无财产数额或 1000 元以内部分按件收费", 30n)
      if (amount !== undefined) fee += tierFees(steps, amount, 1_000n, [[100_000n, 100n], [null, 50n]])
      fee = capFee(steps, fee, 5_000n)
      basis.push({ ...feeLaw, article: "第十四条第二项" })
    } else {
      if (amount === undefined) throw new RangeError("请提供按该费用类型计费的金额或者价额。")
      if (input.kind === "enforcement") {
        fee = fixedFee(steps, "执行金额 1 万元以内部分按件收费", 50n)
        fee += tierFees(steps, amount, 10_000n, enforcementTiers)
        basis.push({ ...feeLaw, article: "第十四条第一项第二目" })
      } else {
        fee = propertyFee(steps, amount)
        basis.push({ ...feeLaw, article: "第十三条第一项" })
        if (input.kind === "intellectual-property") {
          basis.push({ ...feeLaw, article: "第十三条第三项" })
        } else if (input.kind === "payment-order") {
          fee /= 3n
          steps.push({ label: "支付令申请费按财产案件计费标准的三分之一计收", fee: displayFee(fee) })
          basis.push({ ...feeLaw, article: "第十四条第三项" })
        } else if (input.kind === "bankruptcy") {
          fee /= 2n
          steps.push({ label: "破产申请费按财产案件计费标准减半", fee: displayFee(fee) })
          fee = capFee(steps, fee, 300_000n)
          basis.push({ ...feeLaw, article: "第十四条第六项" })
        }
      }
    }
    min = fee
    max = fee
  }

  if (input.reduction) {
    const reason = reductionReasons[input.reduction]
    min /= 2n
    max /= 2n
    steps.push({ label: reason.label, fee: displayFee(min, max) })
    basis.push({ ...feeLaw, article: reason.article }, litigationInterpretation)
  }

  return { status: "draft", kind: input.kind, fee: displayFee(min, max), basis, steps, notes }
}
