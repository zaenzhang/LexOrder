import {
  MultiJurisdictionCiteCheckReportSchema as CiteCheckReportSchema,
  type MultiJurisdictionCiteCheckReport as CiteCheckReport,
} from "@legalwork/types/lexorder-multi-cite-check";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import {
  CiteCheckExportSchema, CiteCheckHistorySchema, CiteCheckInputSourceSchema, type CiteCheckHostSource, type CiteCheckReportSummary,
} from "@legalwork/types/lexorder-cite-check";

export type CiteCheckScope = {
  client: LegalworkServerClient;
  workspaceId: string;
  sessionId: string;
};

export type CiteCheckInput = (
  { kind: "text"; text: string; source?: CiteCheckHostSource }
  | { kind: "docx"; file: File }
  | { kind: "project_file"; path: string; expectedSha256?: string }
) & {
  asOf?: string;
};

function reportPath({ workspaceId, sessionId }: CiteCheckScope): string {
  return `/workspaces/${encodeURIComponent(workspaceId)}/sessions/${encodeURIComponent(sessionId)}/cite-check`;
}

export async function getCiteCheckReport(scope: CiteCheckScope, signal?: AbortSignal, reportId?: string): Promise<CiteCheckReport> {
  const suffix = reportId ? `?reportId=${encodeURIComponent(reportId)}` : "";
  return CiteCheckReportSchema.parse(await scope.client.lexorder(reportPath(scope) + suffix, { signal }));
}

export async function getCiteCheckHistory(scope: CiteCheckScope, signal?: AbortSignal): Promise<CiteCheckReportSummary[]> {
  return CiteCheckHistorySchema.parse(await scope.client.lexorder(reportPath(scope) + "/history", { signal }));
}

export async function getCiteCheckInputSource(scope: CiteCheckScope, reportId: string) {
  return CiteCheckInputSourceSchema.parse(await scope.client.lexorder(reportPath(scope) + "/input?reportId=" + encodeURIComponent(reportId)));
}

function readDocxBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const data = reader.result;
      const marker = ";base64,";
      const start = typeof data === "string" ? data.indexOf(marker) : -1;
      if (typeof data === "string" && start !== -1) resolve(data.slice(start + marker.length));
      else reject(new Error("无法读取 Word 文档。"));
    };
    reader.onerror = () => reject(new Error("无法读取 Word 文档。"));
    reader.onabort = () => reject(new Error("Word 文档读取已中断。"));
    reader.readAsDataURL(file);
  });
}

export async function submitCiteCheck(scope: CiteCheckScope, input: CiteCheckInput): Promise<CiteCheckReport> {
  const body = input.kind === "docx"
    ? { kind: input.kind, base64: await readDocxBase64(input.file), asOf: input.asOf, fileName: input.file.name }
    : input;
  return CiteCheckReportSchema.parse(await scope.client.lexorder(reportPath(scope), { method: "POST", body }));
}

export async function updateCiteCheckRow(
  scope: CiteCheckScope,
  reportId: string,
  rowId: string,
  misidentified: boolean,
): Promise<CiteCheckReport> {
  const path = `${reportPath(scope)}/rows/${encodeURIComponent(rowId)}`;
  return CiteCheckReportSchema.parse(await scope.client.lexorder(path, { method: "PUT", body: { reportId, misidentified } }));
}

export async function downloadCiteCheckReport(scope: CiteCheckScope, reportId: string): Promise<void> {
  const path = `${reportPath(scope)}/export?reportId=${encodeURIComponent(reportId)}`;
  const result = CiteCheckExportSchema.parse(await scope.client.lexorder(path));
  const bytes = Uint8Array.from(atob(result.base64), character => character.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: result.mimeType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = result.fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
