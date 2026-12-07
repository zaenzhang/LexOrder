import { z } from "zod"

const MAX_CN_AMOUNT_CHARACTERS = 128
const MAX_CN_AMOUNT_FEN = 10n ** 130n
const amountLimitMessage = "人民币金额文本过长，最多支持 128 个字符，请检查金额后重试。"
export const CnMoneyInputSchema = z.union([
  z.string().max(MAX_CN_AMOUNT_CHARACTERS, amountLimitMessage).trim().min(1),
  z.number().finite(),
])

export interface CnAmount {
  fen: string
  yuan: string
  uppercase: string
}

const digits = "零壹贰叁肆伍陆柒捌玖"
const digitUnits = ["", "拾", "佰", "仟"]

export function yuanToFen(yuan: string | number): bigint {
  const input = String(yuan)
  if (input.length > MAX_CN_AMOUNT_CHARACTERS) throw new RangeError(amountLimitMessage)
  if (typeof yuan === "number" && Math.abs(yuan) >= 2 ** 46) {
    throw new RangeError("大额人民币请以字符串传入，以免丢失分位精度。")
  }
  const match = /^([+-]?)(\d+)(?:\.(\d{1,2}))?$/.exec(input.trim())
  if (!match) throw new RangeError("人民币金额须以元为单位，最多保留两位小数。")
  const [, sign, whole, decimal = ""] = match
  const fen = BigInt(whole) * 100n + BigInt(decimal.padEnd(2, "0"))
  return sign === "-" ? -fen : fen
}

export function roundFen(numerator: bigint, denominator: bigint): bigint {
  if (numerator < 0n) return -roundFen(-numerator, denominator)
  return (numerator + denominator / 2n) / denominator
}

function spellGroup(group: string): string {
  let words = ""
  let pendingZero = false
  for (const [index, character] of [...group].entries()) {
    if (character === "0") {
      pendingZero = words.length > 0
      continue
    }
    if (pendingZero) words += "零"
    words += digits[Number(character)] + digitUnits[group.length - 1 - index]
    pendingZero = false
  }
  return words
}

function spellWholeYuan(whole: string): string {
  if (whole === "0") return "零"
  const groups = whole.padStart(Math.ceil(whole.length / 4) * 4, "0").match(/.{4}/g) ?? []
  let words = ""
  let pendingZero = false
  for (const [index, group] of groups.entries()) {
    if (group === "0000") {
      pendingZero = true
      continue
    }
    if (words && (pendingZero || group.startsWith("0"))) words += "零"
    const position = groups.length - 1 - index
    const unit = (position % 2 === 1 ? "万" : "") + "亿".repeat(Math.floor(position / 2))
    words += spellGroup(group) + unit
    pendingZero = false
  }
  return words
}

export function formatCnAmount(fen: bigint): CnAmount {
  const negative = fen < 0n
  const absolute = negative ? -fen : fen
  if (absolute >= MAX_CN_AMOUNT_FEN) {
    throw new RangeError("人民币金额计算结果超出格式化范围，请检查金额、利率及期限后重试。")
  }
  const whole = (absolute / 100n).toString()
  const fraction = (absolute % 100n).toString().padStart(2, "0")
  const [jiao, cent] = [...fraction].map(Number)
  const uppercaseYuan = `人民币${negative ? "负" : ""}${spellWholeYuan(whole)}元`
  const uppercaseJiao = jiao > 0 ? `${digits[jiao]}角` : ""
  const uppercaseFen = cent > 0 ? `${jiao === 0 ? "零" : ""}${digits[cent]}分` : "整"
  return {
    fen: fen.toString(),
    yuan: `${negative ? "-" : ""}${whole}.${fraction}`,
    uppercase: uppercaseYuan + uppercaseJiao + uppercaseFen,
  }
}

export function toChineseUppercaseAmount(yuan: string | number): string {
  return formatCnAmount(yuanToFen(yuan)).uppercase
}