// Direct port from later Goose 70bc32b2; only host imports adapted.
import { type ChronologyFixedMaterial, type ChronologyViewDraft, type ChronologyViewListItem, type ChronologyViewRule } from "./contracts"
import { laneNames, statusNames } from "./model"
import { chronologyViewLimits } from "@legalwork/types/lexorder-chronology-manager"

type T = (en: string, zh: string) => string
export type RuleField = ChronologyViewRule["field"]

export const ruleFields: readonly RuleField[] = ["type", "date", "material", "reviewState", "isKey", "keyword"]
export const fieldNames: Record<RuleField, [string, string]> = {
  type: ["Type", "类型"], date: ["Date", "日期"], material: ["Material", "材料"],
  reviewState: ["Review state", "复核状态"], isKey: ["Key event", "关键事件"], keyword: ["Keyword", "关键词"],
}
export const reviewStateNames = {
  needs_review: statusNames.pending, confirmed: statusNames.confirmed, disputed: statusNames.disputed, rejected: statusNames.rejected,
} as const

/** Shared limits for the exact saved draft; unfinished rows remain only in the editor. */
export const viewLimits = { ...chronologyViewLimits, views: 50 }

export function defaultRule(field: RuleField): ChronologyViewRule {
  switch (field) {
    case "type": return { field, op: "in", values: [] }
    case "date": return { field, op: "intersects", window: { from: "", to: "" } }
    case "material": return { field, op: "in", values: [] }
    case "reviewState": return { field, op: "in", values: ["needs_review"] }
    case "isKey": return { field, op: "eq", value: true }
    case "keyword": return { field, op: "contains", value: "" }
  }
}

export function ruleComplete(rule: ChronologyViewRule) {
  if ("values" in rule) return rule.values.length > 0
  if (rule.field === "date") return Boolean(rule.window.from || rule.window.to)
  if (rule.field === "keyword") return rule.value.trim().length > 0
  return true
}

function sendable(rule: ChronologyViewRule): ChronologyViewRule {
  if (rule.field === "date") return { ...rule, window: { from: rule.window.from || "0001-01-01", to: rule.window.to || "9999-12-31" } }
  if (rule.field === "keyword") return { ...rule, value: rule.value.trim() }
  return rule
}

export const emptyDraft = (): ChronologyViewDraft => ({ name: "", focus: "", mode: "rules", rules: [defaultRule("type")], match: "all", includeEventIds: [], excludeEventIds: [] })

export function draftOf(view: Pick<ChronologyViewListItem, keyof ChronologyViewDraft>): ChronologyViewDraft {
  return { name: view.name, focus: view.focus, mode: view.mode, rules: view.rules, match: view.match,
    includeEventIds: [...view.includeEventIds], excludeEventIds: [...view.excludeEventIds] }
}

/** What is actually sent: unfinished rule rows stay on screen but are left out. */
export function sendableDraft(draft: ChronologyViewDraft): ChronologyViewDraft {
  return { ...draft, name: draft.name.trim(), focus: draft.focus.trim(), rules: draft.mode === "rules" ? draft.rules.filter(ruleComplete).map(sendable) : [] }
}

/** Same limits as Goose view_put, measured on the exact draft sent to the server. */
export function measureDraft(draft: ChronologyViewDraft) {
  const bytes = new TextEncoder().encode(JSON.stringify(draft)).byteLength
  return { rules: draft.rules.length, ids: draft.includeEventIds.length + draft.excludeEventIds.length, bytes,
    over: draft.rules.length > viewLimits.rules || draft.includeEventIds.length + draft.excludeEventIds.length > viewLimits.ids || bytes > viewLimits.bytes }
}

export function materialKey(material: Pick<ChronologyFixedMaterial, "materialId" | "versionId">) {
  return material.materialId + "\u0000" + material.versionId
}

export function ruleText(rule: ChronologyViewRule, t: T, materialName: (material: ChronologyFixedMaterial) => string) {
  const not = rule.op === "not_in"
  const list = (items: readonly string[]) => items.join(t(", ", "、"))
  switch (rule.field) {
    case "type": return t(`Type ${not ? "is not" : "is"} `, `类型${not ? "不是" : "是"}`) + list(rule.values.map(value => t(laneNames[value].en, laneNames[value].zh)))
    case "material": return t(`Material ${not ? "is not" : "is"} `, `材料${not ? "不是" : "是"}`) + list(rule.values.map(materialName))
    case "reviewState": return t(`Review state ${not ? "is not" : "is"} `, `复核状态${not ? "不是" : "是"}`) + list(rule.values.map(value => t(reviewStateNames[value].en, reviewStateNames[value].zh)))
    case "isKey": return rule.value ? t("Key events", "关键事件") : t("Not key", "非关键")
    case "keyword": return t(`Contains “${rule.value}”`, `含“${rule.value}”`)
    case "date": {
      const from = rule.window.from && rule.window.from !== "0001-01-01" ? rule.window.from : "", to = rule.window.to && rule.window.to !== "9999-12-31" ? rule.window.to : ""
      return from && to ? t(`Dated ${from} to ${to}`, `日期 ${from} 至 ${to}`) : from ? t(`Dated from ${from}`, `日期 ${from} 起`) : t(`Dated until ${to}`, `日期至 ${to}`)
    }
  }
}

export function scopeText(view: Pick<ChronologyViewListItem, "mode" | "rules" | "match" | "includeEventIds" | "excludeEventIds">, t: T, materialName: (material: ChronologyFixedMaterial) => string) {
  const parts: string[] = []
  if (view.mode === "rules") parts.push(view.rules.length
    ? view.rules.map(rule => ruleText(rule, t, materialName)).join(view.match === "any" ? t(" or ", " 或 ") : " · ") : t("Every event", "全部事件"))
  if (view.mode === "manual") parts.push(t(`Picked by hand · ${view.includeEventIds.length}`, `手动挑选 ${view.includeEventIds.length} 件`))
  if (view.mode === "focus_pick") parts.push(t(`Picked by focus · ${view.includeEventIds.length} adopted`, `按重点挑选 · 已采纳 ${view.includeEventIds.length} 件`))
  if (view.mode === "rules" && view.includeEventIds.length) parts.push(t(`added by hand ${view.includeEventIds.length}`, `手动加入 ${view.includeEventIds.length}`))
  if (view.excludeEventIds.length) parts.push(t(`taken out ${view.excludeEventIds.length}`, `移出 ${view.excludeEventIds.length}`))
  return parts.join(" · ")
}

export const modeNames: Record<ChronologyViewDraft["mode"], [string, string]> = {
  rules: ["By conditions", "按条件"], focus_pick: ["By focus", "按重点"], manual: ["By hand", "手动"],
}
