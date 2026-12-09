import {
  CiteCheckLawyerMarkInputSchema,
  CiteCheckMarksSnapshotSchema,
  CiteWorkbenchExportQuerySchema,
  CiteWorkbenchExportSchema,
  CiteWorkbenchInputSchema,
  CiteWorkbenchViewSchema,
  CiteWorkbenchHistorySchema, CiteWorkbenchResearchSchema, CiteWorkbenchSourceDocumentSchema, CiteWorkbenchFindSourcesSchema,
  CiteWorkbenchSourceInputSchema, CiteWorkbenchReviewInputSchema, CiteWorkbenchLookupInputSchema,
  type CiteWorkbenchSourceInput, type CiteWorkbenchReviewInput, type CiteWorkbenchLookupInput,
  CITE_WORKBENCH_MAX_FILE_BYTES,
  type CiteCheckLawyerMarkInput,
  type CiteWorkbenchExportQuery,
} from "../../../../../packages/types/src/lexorder-cite-workbench";
import type { CiteCheckScope } from "./cite-check-client";

export type WorkbenchDocumentInput = ({ kind: "text"; text: string } | { kind: "docx" | "pdf"; file: File } | { kind: "project_file"; path: string; expectedSha256: string }) & {
  title: string;
  asOf?: string;
  expectedReportId: string | null;
};

export function citeWorkbenchPath({ workspaceId, sessionId }: CiteCheckScope): string {
  return `/workspaces/${encodeURIComponent(workspaceId)}/sessions/${encodeURIComponent(sessionId)}/cite-check/workbench`;
}

export async function getCiteWorkbench(scope: CiteCheckScope, signal?: AbortSignal, reportId?: string) {
  return CiteWorkbenchViewSchema.parse(await scope.client.lexorder(citeWorkbenchPath(scope) + (reportId ? `?reportId=${encodeURIComponent(reportId)}` : ""), { signal }));
}
export async function getCiteWorkbenchHistory(scope: CiteCheckScope, signal?: AbortSignal) {
  return CiteWorkbenchHistorySchema.parse(await scope.client.lexorder(`${citeWorkbenchPath(scope)}/history`, { signal }));
}
const reportQuery = (reportId: string) => `?reportId=${encodeURIComponent(reportId)}`;
export async function getWorkbenchResearch(scope: CiteCheckScope, reportId: string, signal?: AbortSignal) {
  return CiteWorkbenchResearchSchema.parse(await scope.client.lexorder(`${citeWorkbenchPath(scope)}/research${reportQuery(reportId)}`, { signal }));
}
export async function getWorkbenchSource(scope: CiteCheckScope, reportId: string, sourceId: string, signal?: AbortSignal) {
  return CiteWorkbenchSourceDocumentSchema.parse(await scope.client.lexorder(`${citeWorkbenchPath(scope)}/sources/${encodeURIComponent(sourceId)}${reportQuery(reportId)}`, { signal }));
}
export async function findWorkbenchSources(scope: CiteCheckScope, reportId: string, rowId: string, signal?: AbortSignal) {
  return CiteWorkbenchFindSourcesSchema.parse(await scope.client.lexorder(`${citeWorkbenchPath(scope)}/rows/${encodeURIComponent(rowId)}/find-sources${reportQuery(reportId)}`, { signal }));
}
export async function attachWorkbenchSource(scope: CiteCheckScope, input: CiteWorkbenchSourceInput, signal?: AbortSignal) {
  return CiteWorkbenchResearchSchema.parse(await scope.client.lexorder(`${citeWorkbenchPath(scope)}/sources`, { method: "POST", body: CiteWorkbenchSourceInputSchema.parse(input), signal }));
}
export async function saveWorkbenchReview(scope: CiteCheckScope, rowId: string, input: CiteWorkbenchReviewInput) {
  return CiteWorkbenchResearchSchema.parse(await scope.client.lexorder(`${citeWorkbenchPath(scope)}/rows/${encodeURIComponent(rowId)}/review`, { method: "PUT", body: CiteWorkbenchReviewInputSchema.parse(input) }));
}
export async function recordWorkbenchLookup(scope: CiteCheckScope, input: CiteWorkbenchLookupInput) {
  return CiteWorkbenchResearchSchema.parse(await scope.client.lexorder(`${citeWorkbenchPath(scope)}/lookups`, { method: "POST", body: CiteWorkbenchLookupInputSchema.parse(input) }));
}

export function readWorkbenchUpload(file: File): Promise<string> {
  if (!file.size || file.size > CITE_WORKBENCH_MAX_FILE_BYTES) {
    throw new Error("请选择大小在 8 MiB 以内的有效文书。");
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = reader.result;
      const marker = ";base64,";
      const start = typeof value === "string" ? value.indexOf(marker) : -1;
      if (typeof value !== "string" || start < 0) reject(new Error("无法读取所选文书。"));
      else resolve(value.slice(start + marker.length));
    };
    reader.onerror = () => reject(new Error("无法读取所选文书。"));
    reader.onabort = () => reject(new Error("文书读取已中断。"));
    reader.readAsDataURL(file);
  });
}

export async function runCiteWorkbench(scope: CiteCheckScope, input: WorkbenchDocumentInput, signal?: AbortSignal) {
  const body = CiteWorkbenchInputSchema.parse(input.kind === "text" || input.kind === "project_file" ? input : {
    kind: input.kind,
    title: input.title,
    asOf: input.asOf,
    expectedReportId: input.expectedReportId,
    base64: await readWorkbenchUpload(input.file),
  });
  return CiteWorkbenchViewSchema.parse(await scope.client.lexorder(citeWorkbenchPath(scope), { method: "POST", body, signal }));
}

export async function saveCiteWorkbenchMark(scope: CiteCheckScope, rowId: string, input: CiteCheckLawyerMarkInput) {
  return CiteCheckMarksSnapshotSchema.parse(await scope.client.lexorder(
    `${citeWorkbenchPath(scope)}/rows/${encodeURIComponent(rowId)}`,
    { method: "PUT", body: CiteCheckLawyerMarkInputSchema.parse(input) },
  ));
}

export async function downloadCiteWorkbench(scope: CiteCheckScope, input: CiteWorkbenchExportQuery): Promise<void> {
  const query = CiteWorkbenchExportQuerySchema.parse(input);
  const params = new URLSearchParams(query);
  const result = CiteWorkbenchExportSchema.parse(await scope.client.lexorder(`${citeWorkbenchPath(scope)}/export?${params}`));
  const bytes = Uint8Array.from(atob(result.base64), character => character.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: result.mimeType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = result.fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
