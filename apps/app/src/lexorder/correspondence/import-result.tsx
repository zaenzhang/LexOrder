import { useState } from "react";
import { ZodError } from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LegalworkServerError, type LegalworkServerClient, type LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import type { CorrespondenceImportResult } from "../../../../../packages/types/src/lexorder-correspondence";
import { evidenceQueryKey, getEvidence } from "../evidence/evidence-client";
import { addCorrespondenceEvidence } from "./client";

export type CorrespondenceCaseProps = {
  client: LegalworkServerClient;
  workspaceId: string;
  onOpenFile: (entry: LegalworkWorkspaceDirectoryEntry) => void;
};

export function importError(error: unknown): string {
  if (error instanceof ZodError) {
    return error.issues.find(issue => issue.code === "custom")?.message
      ?? "填写内容或文件参数不符合要求，请检查邮箱地址、日期范围和文件大小。";
  }
  if (error instanceof LegalworkServerError && error.code === "lexorder_evidence_revision") {
    return "证据清单已发生变化。本次未覆盖清单，请再次点击“加入证据清单”读取最新版本后追加。";
  }
  return error instanceof Error
    ? `操作未完成。详细信息：${error.message}`
    : "操作未完成，请稍后重试。";
}

export function ImportError({ error }: { error: unknown }) {
  return error ? <p role="alert" className="break-words text-sm text-destructive">{importError(error)}</p> : null;
}

export function ImportNotes({ notes }: { notes: readonly string[] }) {
  return notes.length ? <ul className="list-disc space-y-1 break-words ps-5 text-sm text-[var(--lw-text-secondary)]">
    {[...new Set(notes)].map(note => <li key={note}>{note}</li>)}
  </ul> : null;
}

export function CorrespondenceImportResultView({ client, workspaceId, onOpenFile, result }: CorrespondenceCaseProps & {
  result: CorrespondenceImportResult;
}) {
  const queries = useQueryClient();
  const [shown, setShown] = useState(50);
  const append = useMutation({
    retry: false,
    mutationFn: async () => {
      const current = await getEvidence(client, workspaceId);
      return addCorrespondenceEvidence(client, workspaceId, { importId: result.importId, revision: current.list.revision });
    },
    onSuccess: () => { void queries.invalidateQueries({ queryKey: evidenceQueryKey(client, workspaceId), exact: true }); },
  });
  const open = (path: string) => onOpenFile({ kind: "file", name: path.split("/").at(-1) ?? path, path });
  const outputs = [
    { path: result.transcriptPath, name: "打开整理稿" },
    { path: result.htmlPath, name: "打开打印版" },
    ...(result.transcriptPdfPath ? [{ path: result.transcriptPdfPath, name: "打开整理稿 PDF" }] : []),
    ...(result.imagePdfPath ? [{ path: result.imagePdfPath, name: "打开原图合订 PDF" }] : []),
    { path: result.manifestPath, name: "打开来源清单" },
  ];
  return <section className="space-y-4 rounded-[var(--lw-radius-xl)] border border-[var(--lw-border)] p-4" aria-label="导入结果">
    <div className="space-y-1">
      <h3 className="font-medium">{result.title} · 整理草稿</h3>
      <p role="status" className="text-sm text-[var(--lw-text-secondary)]">
        已保存 {result.originals.length} 个原始文件、{result.records.length} 条记录和 {result.chronologyCandidates.length} 条大事记候选。
      </p>
      <p className="break-all text-xs text-[var(--lw-text-secondary)]">保存位置：{result.folder}</p>
    </div>
    <div className="flex flex-wrap gap-2">{outputs.map(output => <Button key={output.path} type="button" size="sm" variant="outline"
      onClick={() => open(output.path)}>{output.name}</Button>)}</div>
    <ImportNotes notes={result.notes} />
    <div className="space-y-2">
      <Button type="button" variant="secondary" disabled={append.isPending || append.isSuccess || !result.evidenceCandidates.length}
        onClick={() => append.mutate()}>
        {append.isPending ? "正在加入…" : append.isSuccess ? "已加入证据清单" : "加入证据清单"}
      </Button>
      {append.isSuccess && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">证据清单已保存，版本 {append.data.revision}。可在证据目录补充证明目的并导出。</p>}
      {!result.evidenceCandidates.length && <p className="text-sm text-[var(--lw-text-secondary)]">当前没有可直接合订的文件。可将打印版另存为 PDF 后，从证据目录选择该文件。</p>}
      <ImportError error={append.error} />
    </div>
    <details className="space-y-2">
      <summary className="cursor-pointer text-sm font-medium">原始文件与附件（{result.originals.length}）</summary>
      <ul className="space-y-2">{result.originals.map(original => <li key={original.path} className="space-y-1">
        <Button type="button" variant="link" size="sm" className="h-auto max-w-full whitespace-normal text-left" onClick={() => open(original.path)}>{original.name}</Button>
        <p className="break-all text-xs text-[var(--lw-text-secondary)]">SHA-256：{original.sha256}</p>
      </li>)}</ul>
    </details>
    <details className="space-y-3" open>
      <summary className="cursor-pointer text-sm font-medium">逐条记录与出处（{result.records.length}）</summary>
      <ol className="space-y-3">{result.records.slice(0, shown).map(record => <li key={record.id} className="space-y-2 border-b border-[var(--lw-border)] pb-3">
        <p className="text-sm font-medium">{record.speaker || "发言人待核"} · {record.sentAtText || record.sentAt || "时间待核"}</p>
        <p className="whitespace-pre-wrap break-words text-sm">{record.text || (record.needsOcr ? "原图已保存，文字待识别。" : "此条记录没有文字内容。")}</p>
        <p className="text-xs text-[var(--lw-text-secondary)]">
          {record.source.imageBundlePage ? `原图合订第 ${record.source.imageBundlePage} 页 · ` : ""}
          {record.source.page ? `原文件第 ${record.source.page} 页 · ` : ""}
          {record.source.lineStart ? `原文第 ${record.source.lineStart}${record.source.lineEnd && record.source.lineEnd !== record.source.lineStart ? "–" + record.source.lineEnd : ""} 行 · ` : ""}
          {record.extraction === "user-transcription" ? "用户转写 · " : record.extraction === "ocr" ? "识别文字 · " : ""}
          <Button type="button" size="xs" variant="link" onClick={() => open(record.source.path)}>打开来源</Button>
        </p>
        <ImportNotes notes={record.notes} />
      </li>)}</ol>
      {shown < result.records.length && <Button type="button" variant="outline" size="sm" onClick={() => setShown(value => value + 100)}>再显示 100 条</Button>}
    </details>
    <p className="text-sm text-[var(--lw-text-secondary)]">大事记候选和来源标记随来源清单保存。发言人、时间和证明目的仍需结合原件核对。</p>
  </section>;
}
