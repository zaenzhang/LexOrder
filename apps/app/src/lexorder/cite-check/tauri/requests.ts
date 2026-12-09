import { ht } from "./language";
import type { LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { CiteWorkbenchArchiveFileSchema, type CiteWorkbenchArchive, type CiteWorkbenchDocument, type CiteWorkbenchResearch } from "@legalwork/types/lexorder-cite-workbench";
import { sourceBytesSha256 } from "../../file-source";
import { workbenchArchiveEntry } from "../workbench-original";
import { attachWorkbenchSource, citeWorkbenchPath, getCiteWorkbench, getCiteWorkbenchHistory, getWorkbenchResearch, runCiteWorkbench } from "../workbench-client";
import type { CiteCheckScope } from "../cite-check-client";
import type { Anchor, Material, MaterialInspection, WorkspaceScope } from "./personal";
import type { ManuscriptCitation } from "./cite-manuscript-index";

export type HostMaterial = MaterialInspection & { document: CiteWorkbenchDocument; material: Material; archive?: CiteWorkbenchArchive };
type SavedExport = { id: string; workspaceId: string; sessionId: string; reportId: string; relativePath: string; sha256: string; byteLength: number; title: string; createdAt: string; format: "docx" | "csv" | "xlsx" };
type PublishedExport = { receipt: SavedExport; base64: string; fileName: string; mimeType: string };
export function createCitationRequests(scope: CiteCheckScope, callbacks: { onReportSaved?: (id: string) => void | Promise<void>; onReportSelect?: (id: string) => void; onOpenSource?: (entry: LegalworkWorkspaceDirectoryEntry, focusTargetId?: string) => void; chooseDocument?: () => void }, initialReportId?: string) {
  let active = true, selected = initialReportId ?? "", rowId = "";
  let published: PublishedExport | undefined;
  const reportFor = new Map<string, string>();
  const materialCache = new Map<string, HostMaterial>();
  const projectFiles = new Map<string, string>();
  const projectSnapshots = new Map<string, { reportId: string; sourceId: string }>();
  const assertActive = () => { if (!active) throw new Error(ht("This citation workspace has closed", "此核引工作台已关闭", "Dieser Zitierarbeitsbereich wurde geschlossen")); };
  const base = citeWorkbenchPath(scope);
  const queryPath = (suffix: string, params: Record<string, string>) => `${base}${suffix}?${new URLSearchParams(params)}`;
  async function history() {
    const saved = await scope.client.lexorder<{ records: { document: Material; citations: number; toReview: number; decided: number; unchecked: number; updatedAt: string | null }[]; canWrite: boolean }>(base + "/tauri/history");
    assertActive(); for (const row of saved.records) reportFor.set(row.document.id, row.document.id); return saved;
  }
  async function selectReport(id: string) { if (!reportFor.has(id)) await history(); if (!reportFor.has(id)) throw new Error(ht("This report does not belong to this session", "此报告不属于当前会话", "Dieser Bericht gehört nicht zu diesem Chat")); selected = id; callbacks.onReportSelect?.(id); }
  async function currentReport() { if (selected) return selected; const saved = await history(); selected = saved.records[0]?.document.id ?? ""; if (!selected) throw new Error(ht("Choose a citation report first", "请先选择核引报告", "Zuerst einen Zitierbericht auswählen")); return selected; }
  async function listMaterials() {
    const saved = await history();
    const documents = saved.records.filter(row => !selected || row.document.id === selected).map(row => row.document);
    if (selected) {
      const research = await getWorkbenchResearch(scope, selected);
      for (const source of research.sources) { reportFor.set(source.id, selected); documents.push({ id: source.id, name: source.title, version: 1, isLatest: true, ...(source.origin === "library" ? { identity: { kind: "STATUTE", publisher: source.publisher, jurisdiction: "中国内地", url: source.url ?? "", basis: "内置法规库" + (source.versionDate ? "，" + source.versionDate + "生效" : "") + "版本" + (source.url ? "；来源 " + source.url : "") } } : {}), mimeType: source.archive.kind === "pdf" ? "application/pdf" : source.archive.kind === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "text/plain" }); }
    }
    // The existing authorized file API supplies selectable matter files. Hidden
    // support metadata is never offered as a regular material.
    const folders = [""]; let visited = 0;
    while (folders.length && documents.length < 1000 && visited++ < 100) {
      const folder = folders.shift(); if (folder === undefined) break;
      const listing = await scope.client.listWorkspaceDirectory(scope.workspaceId, folder);
      assertActive();
      for (const entry of listing.entries) {
        if (entry.name.startsWith(".")) continue;
        if (entry.kind === "dir") folders.push(entry.path);
        else if (/\.(pdf|docx|txt|md|markdown)$/iu.test(entry.name)) {
          const id = "project:" + entry.path; projectFiles.set(id, entry.path);
          documents.push({ id, name: entry.path, version: 1, isLatest: true, mimeType: /\.pdf$/iu.test(entry.name) ? "application/pdf" : /\.docx$/iu.test(entry.name) ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "text/plain" });
        }
      }
    }
    return { documents, nextCursor: null, canOrganizeMaterials: saved.canWrite };
  }
  async function retainProjectFile(id: string) {
    const path = projectFiles.get(id); if (!path) throw new Error(ht("Choose a file from this matter first", "请先选择本案文件", "Zuerst eine Datei dieser Akte auswählen"));
    const reportId = await currentReport();
    const pinned = projectSnapshots.get(id); if (pinned?.reportId === reportId) return pinned.sourceId;
    const report = await getCiteWorkbench(scope, undefined, reportId);
    const row = rowId || report.result?.report.rows[0]?.id;
    if (!report.result || !row) throw new Error(ht("Open a citation before selecting a source file", "请先打开一条核引，再选择法源文件", "Vor der Quellenauswahl einen Zitateintrag öffnen"));
    const file = await scope.client.downloadWorkspaceFile(scope.workspaceId, path);
    const sourceId = crypto.randomUUID();
    await attachWorkbenchSource(scope, { kind: "project_file", documentId: report.result.document.id, reportId, rowId: row,
      sourceId, path, expectedSha256: await sourceBytesSha256(file.data), title: path.split("/").at(-1)?.slice(0, 200) || path.slice(0, 200), publisher: "", version: "", versionDate: "", partial: false });
    reportFor.set(sourceId, reportId); projectSnapshots.set(id, { reportId, sourceId }); return sourceId;
  }
  async function material(id: string): Promise<HostMaterial> {
    assertActive();
    if (projectFiles.has(id)) id = await retainProjectFile(id);
    const reportId = reportFor.get(id) ?? await currentReport();
    const saved = await scope.client.lexorder<HostMaterial>(queryPath("/tauri/material", { reportId, documentId: id }));
    assertActive(); materialCache.set(id, saved); return saved;
  }
  async function readCase<T>(matterId: string, section: string, params: Record<string, string> = {}): Promise<T> {
    assertActive(); if (matterId !== scope.workspaceId) throw new Error(ht("The original matter has changed", "原案件已变化，请重新打开核引工具", "Die ursprüngliche Akte wurde geändert. Die Zitierprüfung erneut öffnen"));
    let result: unknown;
    if (section === "materials") result = await listMaterials();
    else if (section === "cite-check") {
      if (params.view === "history") result = await history();
      else {
        if (params.manuscript) await selectReport(params.manuscript);
        const reportId = await currentReport();
        const { manuscript: _manuscript, parseRunId: _parseRunId, ...query } = params;
        result = await scope.client.lexorder(queryPath("/tauri", { reportId, ...query }));
        if (params.citation && params.view !== "runs") {
          if (typeof result === "object" && result !== null && "workbenchRowId" in result && typeof result.workbenchRowId === "string") rowId = result.workbenchRowId;
        }
      }
    } else throw new Error(ht("This section is unavailable in the citation workspace", "当前核引工作台不提供此区域", "Dieser Bereich ist in der Zitierprüfung nicht verfügbar"));
    assertActive();
    // The original Tauri components own the generic response contracts. This
    // single bridge cast preserves that API; the server validates every write.
    return result as T;
  }
  async function writeCase<T>(matterId: string, action: string, data: Record<string, unknown>): Promise<T> {
    assertActive(); if (matterId !== scope.workspaceId) throw new Error(ht("The original matter has changed", "原案件已变化，请重新打开核引工具", "Die ursprüngliche Akte wurde geändert. Die Zitierprüfung erneut öffnen"));
    const reportId = typeof data.documentId === "string" && reportFor.get(data.documentId) === data.documentId ? data.documentId : await currentReport();
    const operation = { "save-cite-entry": "save", "preview-cite-pin": "pin", "register-cite-manuscript": "register", "bind-cite-source": "bind", "save-cite-reading-layout": "layout" }[action];
    let result: unknown;
    if (operation) result = await scope.client.lexorder(base + "/tauri/" + operation, { method: "POST", body: { reportId, value: data } });
    else if (action === "preview-cite-goose") {
      const items = Array.isArray(data.items) ? data.items : [];
      result = { items: [], skipped: items.map(item => ({ id: typeof item === "object" && item !== null && "id" in item ? String(item.id) : "", reason: ht("No compatible citation-research model tool is configured in this host. No model call was made.", "当前宿主未配置兼容的核引研究模型工具；未调用模型。", "Hier ist kein kompatibles Modellwerkzeug zur Zitierrecherche eingerichtet. Es wurde kein Modell aufgerufen.") })) };
    } else if (action === "export-cite-check") {
      const format = data.format === "csv" ? "csv" : data.format === "xlsx" ? "xlsx" : "docx";
      published = await scope.client.lexorder<PublishedExport>(base + "/tauri/export", { method: "POST", body: { reportId: typeof data.manuscriptId === "string" ? data.manuscriptId : reportId, format } });
      result = published;
    } else throw new Error(ht("This action is unavailable in the current citation host", "当前宿主不提供此核引操作", "Dieser Zitierprüfungsvorgang ist hier nicht verfügbar"));
    assertActive();
    if (operation === "save" || operation === "register" || operation === "bind") await callbacks.onReportSaved?.(reportId);
    return result as T;
  }
  const personal = {
    async original(id: string) {
      const file = await material(id); if (!file.archive) throw new Error(ht("This older report has no retained original; extracted text remains available.", "此旧报告没有留存原件；提取文字仍可查看。", "Für diesen älteren Bericht wurde kein Original archiviert. Der extrahierte Text bleibt verfügbar."));
      const params = { reportId: file.archive.reportId, ...(file.archive.id !== file.archive.reportId ? { sourceId: file.archive.id } : {}) };
      const saved = CiteWorkbenchArchiveFileSchema.parse(await scope.client.lexorder(queryPath("/archive", params)));
      return Uint8Array.from(atob(saved.base64), value => value.charCodeAt(0)).buffer;
    },
    async upload(upload: { matterId: string; name: string; bytes: ArrayBuffer; requestKey: string }, _expected?: WorkspaceScope) {
      if (upload.matterId !== scope.workspaceId) throw new Error(ht("The original matter has changed", "原案件已变化，请重新打开核引工具", "Die ursprüngliche Akte wurde geändert. Die Zitierprüfung erneut öffnen"));
      const prior = await getCiteWorkbenchHistory(scope);
      const file = new File([upload.bytes], upload.name);
      const kind = /\.pdf$/iu.test(upload.name) ? "pdf" : /\.docx$/iu.test(upload.name) ? "docx" : "text";
      const next = await runCiteWorkbench(scope, kind === "text" ? { kind, title: upload.name.slice(0, 200), text: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(upload.bytes), expectedReportId: prior.latestReportId }
        : { kind, title: upload.name.slice(0, 200), file, expectedReportId: prior.latestReportId });
      if (!next.result) throw new Error(ht("The check did not produce a saved report", "核对未生成已保存报告", "Die Prüfung hat keinen gespeicherten Bericht erzeugt"));
      reportFor.set(next.result.report.id, next.result.report.id); selected = next.result.report.id;
      await callbacks.onReportSaved?.(selected); return { id: selected, name: upload.name };
    },
    async listReports(): Promise<{ view: string; files: string[] }[]> {
      const receipts = await scope.client.lexorder<SavedExport[]>(base + "/tauri/exports"); assertActive();
      return [{ view: "cite", files: receipts.map(receipt => receipt.relativePath) }];
    },
    async openReport(view: string, name: string, focusTargetId?: string) {
      if (view !== "cite") throw new Error(ht("Choose a citation report", "请选择核引报告", "Einen Zitierbericht auswählen"));
      const receipts = await scope.client.lexorder<SavedExport[]>(base + "/tauri/exports");
      const receipt = receipts.find(receipt => receipt.relativePath === name && receipt.workspaceId === scope.workspaceId && receipt.sessionId === scope.sessionId);
      if (!receipt) throw new Error(ht("This exported file is not recorded for this matter and session", "此导出文件没有归属于本案与当前会话的记录", "Diese Exportdatei ist nicht für diese Akte und diesen Chat erfasst"));
      await scope.client.lexorder(base + "/tauri/exports/" + encodeURIComponent(receipt.id)); assertActive();
      if (!callbacks.onOpenSource) throw new Error(ht("The file viewer is unavailable", "文件查看器不可用", "Der Dateibetrachter ist nicht verfügbar"));
      callbacks.onOpenSource({ kind: "file", path: receipt.relativePath, name: `${receipt.title}.${receipt.format}`, size: receipt.byteLength,
        sourceLocator: { expectedSha256: receipt.sha256 } }, focusTargetId ?? "cite-saved-export:" + receipt.relativePath);
    },
  };
  return { scope, readCase, writeCase, personal, activate: () => { active = true; }, dispose: () => { active = false; }, chooseDocument: callbacks.chooseDocument,
    material,
    async selectCitation(id: string) { await readCase(scope.workspaceId, "cite-check", { citation: id }); },
    async hostCitations(id: string): Promise<ManuscriptCitation[]> {
      const saved = await getCiteWorkbench(scope, undefined, id); if (!saved.result) return [];
      const document = saved.result.document;
      return saved.result.report.rows.flatMap(row => {
        const loc = row.citation.location, block = document.blocks.find(block => block.paragraph === loc.paragraph && block.part === loc.part && (loc.page === undefined || block.page === loc.page));
        if (!block || block.text.slice(loc.start, loc.end) !== row.citation.raw) return [];
        const range = { anchorId: block.id, page: block.page ?? null, start: loc.start, end: loc.end, text: row.citation.raw };
        let start = Math.max(0, loc.start - 400), end = Math.min(block.text.length, loc.end + 800);
        if (/[\uDC00-\uDFFF]/u.test(block.text[start] ?? "")) start--;
        if (/[\uD800-\uDBFF]/u.test(block.text[end - 1] ?? "")) end++;
        const context = { anchorId: block.id, page: block.page ?? null, start, end, text: block.text.slice(start, end) };
        return [{ ...range, id: row.id, displayText: row.citation.raw, ranges: [range], kind: row.citation.kind === "statute" ? "statute" : "case", authorityKey: (row.citation.kind === "statute" ? "statute:" : "case:") + row.citation.raw, authorityLabel: row.citation.raw,
          pin: row.citation.kind === "statute" && row.citation.article ? String(row.citation.article) : null, context: { text: context.text, ranges: [context] }, quote: row.citation.kind === "statute" ? row.citation.quote ?? null : null }];
      });
    },
    async prepareManuscript(document: Material) {
      const path = projectFiles.get(document.id); if (!path) return document;
      const prior = await getCiteWorkbenchHistory(scope), bytes = await scope.client.downloadWorkspaceFile(scope.workspaceId, path);
      const next = await runCiteWorkbench(scope, { kind: "project_file", path, expectedSha256: await sourceBytesSha256(bytes.data), title: document.name.slice(0, 200), expectedReportId: prior.latestReportId });
      if (!next.result) throw new Error(ht("The saved draft did not produce a retained report", "所选保存稿未生成留存报告", "Die gespeicherte Fassung hat keinen archivierten Bericht erzeugt"));
      selected = next.result.report.id; reportFor.set(selected, selected); await callbacks.onReportSaved?.(selected);
      return { ...document, id: selected };
    },
    async openOriginal(id: string, focus?: { page?: number | null; text?: string | null }, focusTargetId?: string, beforeOpen?: () => void) {
      const saved = await material(id); if (!saved.archive) throw new Error(ht("This older report has no retained original.", "此旧报告没有留存原件。", "Für diesen älteren Bericht wurde kein Original archiviert."));
      const candidates = saved.document.blocks.filter(block => (focus?.page == null || block.page === focus.page) && Boolean(focus?.text && block.text.includes(focus.text)));
      const block = candidates.length === 1 ? candidates[0] : undefined;
      beforeOpen?.();
      const entry = workbenchArchiveEntry(saved.archive, saved.material.name, block, focus?.text ?? undefined, saved.archive.id === saved.archive.reportId ? undefined : saved.archive.id);
      if (entry.sourceLocator && focus?.page) entry.sourceLocator.page = focus.page;
      callbacks.onOpenSource?.(entry, focusTargetId);
    },
    async inspectMaterial(_matter: string, id: string, _offset = 0) { const saved = await material(id); return saved; },
    async readAnchor(_matter: string, anchor: Anchor) { const saved = materialCache.get(anchor.documentId) ?? await material(anchor.documentId); const block = saved.document.blocks.find(block => block.id === anchor.anchorId); if (saved.document.id !== anchor.runId || !block) throw new Error(ht("The fixed extraction version changed", "固定提取版本已变化，请重新选择原文", "Die festgehaltene Extraktionsversion wurde geändert. Den Originaltext erneut auswählen")); return { text: block.text }; },
    async prepareReport(_view: string) {
      const previous = published?.receipt.id;
      return async (_name: string, _blob: Blob) => {
        assertActive();
        if (!published || published.receipt.id === previous) throw new Error(ht("The export did not return a newly saved file receipt", "本次导出没有返回新保存文件的凭据", "Der Export hat keinen Nachweis für eine neu gespeicherte Datei zurückgegeben"));
        const receipt = published.receipt;
        window.dispatchEvent(new CustomEvent("lexorder-report-saved", { detail: { workspace: { id: scope.workspaceId, folder: null }, view: "cite", path: receipt.relativePath } }));
        // The visible file was committed before this notification. Reopening
        // uses its original receipt and checksum; no report is regenerated.
        return receipt.relativePath;
      };
    },
  };
}
