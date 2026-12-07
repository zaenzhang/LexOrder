import type { EvidenceBundleMap } from "@legalwork/types/lexorder-evidence";
import { ApiError } from "../../errors.js";

export const MAX_EVIDENCE_EXPORT_ITEMS = 1_000;
export const MAX_EVIDENCE_EXPORT_PAGES = 2_000;
export const MAX_EVIDENCE_EXPORT_BYTES = 256 * 1024 * 1024;

export function assertEvidenceExportItems(count: number): void {
  if (!Number.isSafeInteger(count) || count < 0 || count > MAX_EVIDENCE_EXPORT_ITEMS) {
    throw new ApiError(413, "lexorder_evidence_item_limit", "本次证据导出最多支持 1000 个条目（重复引用也计数），请分卷导出。原材料和历史导出保留。");
  }
}

export function assertEvidenceExportPages(count: number): void {
  if (!Number.isSafeInteger(count) || count < 0 || count > MAX_EVIDENCE_EXPORT_PAGES) {
    throw new ApiError(413, "lexorder_evidence_page_limit", "本次证据合订最多支持 2000 页（重复引用按实际复制页数累计，图片每次引用及每张隔页各计 1 页），请分卷导出。原材料和历史导出保留。");
  }
}

/** Count every reference before parsing or copying, even when its bytes are cached. */
export function assertEvidenceReferencedBytes(byteLengths: Iterable<number>): void {
  let total = 0;
  for (const length of byteLengths) {
    if (!Number.isSafeInteger(length) || length < 0 || length > MAX_EVIDENCE_EXPORT_BYTES - total) {
      throw new ApiError(413, "lexorder_evidence_reference_limit", "本次合订按每次引用累计的材料大小超过 256 MiB，请减少重复引用或分卷导出。原材料和历史导出保留。");
    }
    total += length;
  }
}

/** Apply the same page/row limits when regenerating catalogs from a saved map. */
export function assertEvidenceCatalogBudget(map: EvidenceBundleMap): void {
  assertEvidenceExportItems(map.entries.length);
  assertEvidenceExportPages(map.pageCount);
  let pages = 0;
  for (const entry of map.entries) {
    assertEvidenceExportPages(entry.pageCount);
    pages += entry.pages.length;
    assertEvidenceExportPages(pages);
  }
}

/** Serialized bytes are checked before publication; page/copy checks run earlier. */
export function assertEvidenceOutputBytes(...byteLengths: number[]): void {
  let total = 0;
  for (const length of byteLengths) {
    if (!Number.isSafeInteger(length) || length < 0 || length > MAX_EVIDENCE_EXPORT_BYTES - total) {
      throw new ApiError(413, "lexorder_evidence_output_limit", "本次证据导出文件总大小超过 256 MiB，请使用适当大小的材料副本或分卷导出。原材料和历史导出保留。");
    }
    total += length;
  }
}
