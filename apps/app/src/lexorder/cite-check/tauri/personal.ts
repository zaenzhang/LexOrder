/** Host types for the directly ported Tauri citation components. */
export type Matter = { id: string; title: string; internalCode: string };
export type WorkspaceScope = { id: string; folder: string | null };
export type Material = { id: string; name: string; version: number; isLatest: boolean; mimeType: string | null; identity?: { kind: "STATUTE"; publisher: string; jurisdiction: string; url: string; basis: string } };
export type FixedRange = { documentId: string; parseRunId: string; anchorId: string; start: number; end: number };
export type Anchor = { documentId: string; documentName: string; documentVersion: number; documentSha256: string; runId: string; anchorId: string;
  location: { kind: "PAGE"; page: number } | { kind: "PARAGRAPH" } | { kind: "TEXT"; start?: number; end?: number }; locationLabel: string; excerpt: string };
export type MaterialInspection = { status: { state: string; label: string; detail: string; generation: number; inProgress: boolean; canRetry: boolean; canRepairOcr: boolean;
  coverage: { totalUnits: number; ready: number; pending: number[]; failed: number[]; unsupported: number[]; truncated: number[] } | null }; nextOffset: number | null; items: Anchor[] };
export type CaseRequests = ReturnType<typeof import("./requests").createCitationRequests>;
export const errorMessage = (reason: unknown) => reason instanceof Error ? reason.message : String(reason);
export function isReportForWorkspace(detail: unknown, workspace: WorkspaceScope): detail is { workspace: WorkspaceScope; view: string; path: string } {
  return typeof detail === "object" && detail !== null && "workspace" in detail && typeof detail.workspace === "object" && detail.workspace !== null && "id" in detail.workspace && detail.workspace.id === workspace.id && "view" in detail && typeof detail.view === "string" && "path" in detail && typeof detail.path === "string";
}
