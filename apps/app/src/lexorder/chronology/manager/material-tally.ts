// Direct port from later Goose 70bc32b2; only required pure dependencies retained.
import { isObject } from "./value"

type Translate = (en: string, zh: string) => string

/** Codes with which an extraction leaves a material out instead of failing. */
export const skippedMaterialCodes: readonly string[] = ["MATERIAL_NO_READABLE_TEXT", "MATERIAL_SCAN_UNSUPPORTED"]

export type SkippedMaterial = { materialId: string; versionId: string; name: string; code: string }

/** The materials a run left out for having no readable text, as frozen in its inputs (`chronologySkippedMaterials`). */
export function runSkippedMaterials(spec: { inputs?: unknown } | null | undefined): SkippedMaterial[] {
  const inputs = spec?.inputs
  const list = isObject(inputs) ? inputs.chronologySkippedMaterials : undefined
  if (!Array.isArray(list)) return []
  return list.flatMap(item => {
    if (!isObject(item) || !isObject(item.material) || typeof item.material.versionId !== "string") return []
    const code = isObject(item.warning) && typeof item.warning.code === "string" ? item.warning.code : "MATERIAL_NO_READABLE_TEXT"
    // Formal-notice skips have readable text; this count names only unreadable materials.
    if (code === "CHRONOLOGY_FORMAT_NOTICE_SKIPPED") return []
    return [{ materialId: String(item.material.materialId ?? ""), versionId: item.material.versionId, name: typeof item.materialName === "string" ? item.materialName : "", code }]
  })
}

/** Whether a material-status row is known to be skipped by extraction: no readable text, or a scan still waiting for recognition. */
export function rowSkipped(row: { readState?: string; warnings?: readonly { code?: string }[] | null; noText?: boolean }) {
  return Boolean(row.noText) || row.readState === "needs_ocr" || (row.warnings ?? []).some(warning => skippedMaterialCodes.includes(warning.code ?? ""))
}

/**
 * The one way a material count is worded on the chronology pages: every included material, with the ones
 * extraction skips counted separately, e.g. “13 份材料，1 份无可读文字已跳过”.
 */
export function materialCountText(total: number, skipped: number, t: Translate) {
  const base = t(`${total} ${total === 1 ? "material" : "materials"}`, `${total} 份材料`)
  return skipped > 0 ? base + t(`, ${skipped} without readable text skipped`, `，${skipped} 份无可读文字已跳过`) : base
}

/** One warning line per skipped material, named from the case material list. */
export function skippedMaterialLine(item: SkippedMaterial, name: string, t: Translate) {
  return item.code === "MATERIAL_SCAN_UNSUPPORTED"
    ? t(`${name} is a scan without a text layer and was skipped.`, `${name} 是没有文字层的扫描件，已跳过。`)
    : t(`${name} has no readable text and was skipped.`, `${name} 没有可读文字，已跳过。`)
}

/**
 * Where a material stands for the lawyer, on the same basis as the count above:
 * - `read`: read and its drafts handled;
 * - `extracted`: the latest completed extraction read it, its drafts still wait for review (the engine keeps it short of `read` until then);
 * - `skipped`: no readable text, so extraction leaves it out;
 * - `todo`: actually needs a read, or text recognition first;
 * - `off` / `superseded`: left out, or replaced by a newer version.
 */
export type MaterialPhase = "read" | "extracted" | "skipped" | "todo" | "off" | "superseded"

type PhaseRow = Parameters<typeof rowSkipped>[0] & {
  inclusion: string; readState: string; coverage: readonly { runId: string; totalItems: number; completedItems: number }[]
}

export function materialPhase(row: PhaseRow, latestRunId?: string | null): MaterialPhase {
  if (row.inclusion === "excluded") return "off"
  if (row.inclusion === "superseded") return "superseded"
  if (row.readState === "needs_ocr") return "todo"
  if (row.readState === "skipped_notice") return "skipped"
  if (rowSkipped(row)) return "skipped"
  if (row.inclusion === "not_yet") return "todo"
  if (row.readState === "read") return "read"
  if (row.readState === "processed_unproposed") return "extracted"
  const finished = latestRunId && row.coverage.some(item => item.runId === latestRunId && item.totalItems > 0 && item.completedItems === item.totalItems)
  return finished ? "extracted" : "todo"
}

/** The latest extraction that finished with a result: material coverage from it counts as read. */
export function latestCompletedRunId(runs: readonly { runId: string; state: string; frozenChronologyRevision: number }[] | undefined) {
  const done = ["AWAITING_REVIEW", "PARTIALLY_ADOPTED", "ADOPTED", "EXPORTED", "WRITTEN_BACK"]
  return [...runs ?? []].filter(run => done.includes(run.state)).sort((a, b) => b.frozenChronologyRevision - a.frozenChronologyRevision)[0]?.runId ?? null
}

/** A fact count with the drafts still waiting for review, e.g. “0 件事实 · 82 件草稿待审”. */
export function factCountText(facts: number, drafts: number, t: Translate) {
  if (drafts <= 0) return t(`${facts} events`, `${facts} 件`)
  return t(`${facts} ${facts === 1 ? "fact" : "facts"} · ${drafts} ${drafts === 1 ? "draft" : "drafts"} to review`, `${facts} 件事实 · ${drafts} 件草稿待审`)
}
