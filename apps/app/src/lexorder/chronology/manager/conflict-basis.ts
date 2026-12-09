// Direct port from later Goose 70bc32b2; only required pure dependencies retained.
import type { ChronologyAttentionBasis } from "./contracts"
import type { Names } from "./contracts"

const modelPrefix = "model_conflict:"

const ruleWords: Record<string, Names> = {
  date_variation: { en: "the dates differ", zh: "日期记载不同", de: "die Datumsangaben unterscheiden sich" },
  same_title_type_disjoint_dates: { en: "the dates differ", zh: "日期记载不同", de: "die Datumsangaben unterscheiden sich" },
  date_window_ngram_date_variation: { en: "the dates differ", zh: "日期记载不同", de: "die Datumsangaben unterscheiden sich" },
  strict_ngram_date_variation: { en: "the dates differ", zh: "日期记载不同", de: "die Datumsangaben unterscheiden sich" },
  amount_variation: { en: "the amounts differ", zh: "金额记载不同", de: "die Beträge unterscheiden sich" },
  same_title_type_amount_variation: { en: "the amounts differ", zh: "金额记载不同", de: "die Beträge unterscheiden sich" },
  term_number_variation: { en: "the periods or quantities differ", zh: "期限或数量记载不同", de: "die Fristen oder Mengen unterscheiden sich" },
  term_basis_variation: { en: "the periods are counted differently", zh: "期限的计算口径不同", de: "die Fristen werden unterschiedlich berechnet" },
  amount_basis_variation: { en: "the amounts are measured differently", zh: "金额的口径不同", de: "die Beträge beruhen auf unterschiedlichen Berechnungsgrundlagen" },
}

/**
 * The engine's comparison basis in the lawyer's words. A model verdict arrives as
 * `model_conflict: <reason>; <difference>; …`; a rule candidate as a code list, which is never shown as is.
 */
export function conflictBasisText(basis: ChronologyAttentionBasis | undefined): Names & { reason?: string; differences: readonly string[] } {
  if (typeof basis === "object") return modelVerdict(basis.reason.trim(), basis.differences.map(part => part.trim()).filter(Boolean))
  const value = basis?.trim() ?? ""
  if (value.startsWith(modelPrefix)) {
    const [reason = "", ...differences] = value.slice(modelPrefix.length).split(/;\s*/).map(part => part.trim()).filter(Boolean)
    return modelVerdict(reason, differences)
  }
  const codes = value.replace(/^unadjudicated:/, "").split(",").map(code => code.trim()).filter(Boolean)
  const words = [...new Map(codes.flatMap(code => ruleWords[code] ? [[ruleWords[code].zh, ruleWords[code]] as const] : [])).values()]
  if (!words.length) return { en: "", zh: "", differences: [] }
  return {
    en: `First pass: ${words.map(word => word.en).join("; ")}.`,
    zh: `初步比对：${words.map(word => word.zh).join("；")}。`,
    de: `Erster Abgleich: ${words.map(word => word.de).join("; ")}.`,
    differences: [],
  }
}

function modelVerdict(reason: string, differences: string[]): Names & { reason?: string; differences: readonly string[] } {
  const zh = (reason ? `理由：${reason}${/[。.!?！？]$/.test(reason) ? "" : "。"}` : "") + (differences.length ? `不一致之处：${differences.join("；")}。` : "")
  const en = (reason ? `Why: ${reason}${/[。.!?！？]$/.test(reason) ? "" : "."} ` : "") + (differences.length ? `Where they differ: ${differences.join("; ")}.` : "")
  const de = (reason ? `Begründung: ${reason}${/[。.!?！？]$/.test(reason) ? "" : "."} ` : "") + (differences.length ? `Abweichungen: ${differences.join("; ")}.` : "")
  return { en: en.trim(), zh, de: de.trim(), ...(reason ? { reason } : {}), differences }
}
