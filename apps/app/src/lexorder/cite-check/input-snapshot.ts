import type { CiteCheckHostSource, CiteCheckInputSnapshot, CiteCheckReport } from "@legalwork/types/lexorder-cite-check";

export function citeCheckSourceLabel(source: CiteCheckInputSnapshot["source"]): string {
  if (source.kind === "project_file") return "本案已保存文件";
  if (source.kind === "uploaded_docx") return "上传的 Word 文档";
  if (source.kind === "host_body") return `${source.host === "wps" ? "WPS" : "Word"} 正文快照（未核实保存版本）`;
  return "提交的文字";
}

/** Equality is scoped to the exact host buffer. A path or identical citation
 * alone never establishes that this is the same input version. */
export async function matchesCiteCheckHostSnapshot(
  report: CiteCheckReport, scope: { workspaceId: string; sessionId: string }, source: CiteCheckHostSource, text: string,
): Promise<boolean> {
  if (report.status === "unchecked") return false;
  const saved = report.inputSnapshot;
  if (!saved || saved.kind !== "text" || saved.workspaceId !== scope.workspaceId || saved.sessionId !== scope.sessionId
    || saved.source.kind !== "host_body" || saved.source.host !== source.host || saved.source.documentKey !== source.documentKey) return false;
  const bytes = new TextEncoder().encode(text);
  if (bytes.byteLength !== saved.byteLength) return false;
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  const hex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
  return hex === saved.sha256;
}
