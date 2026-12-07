import { useId, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { LegalworkServerError, type LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CITE_CHECK_MAX_TEXT, CiteCheckInputSchema,
  type CiteCheckReport, type CiteCheckRow, type CiteCheckVerification, type CiteCheckHostSource,
} from "@legalwork/types/lexorder-cite-check";
import {
  downloadCiteCheckReport, getCiteCheckReport, submitCiteCheck, updateCiteCheckRow,
} from "@/lexorder/cite-check/cite-check-client";
import type { WpsDocumentSnapshot } from "../wps";
import { panelError, usePanelLifetime } from "./panel-shared";
import { matchesCiteCheckHostSnapshot } from "@/lexorder/cite-check/input-snapshot";
import { CiteCheckReportHistory, CiteCheckReportSource, citeCheckHistoryKey } from "@/lexorder/cite-check/report-source";

export type CiteCheckPanelProps = {
  client: LegalworkServerClient;
  workspaceId: string;
  sessionId: string;
  onReadSnapshot: () => Promise<WpsDocumentSnapshot>;
  onIsSnapshotCurrent: (snapshot: WpsDocumentSnapshot) => Promise<boolean>;
  onLocateCitation: (snapshot: WpsDocumentSnapshot, row: CiteCheckRow) => Promise<void>;
};

type Freshness = "current" | "changed" | "unbound" | "unknown";
type Operation = "checking" | "loading" | "marking" | "exporting" | "locating" | "refreshing";
const operationLabels: Record<Operation, string> = {
  checking: "正在读取并核对当前正文…", loading: "正在读取本对话上次结果…",
  marking: "正在保存标记…", exporting: "正在导出 Excel…",
  locating: "正在定位引文…", refreshing: "正在检查文档是否已变更…",
};
const lawLabels: Record<CiteCheckVerification["lawStatus"], string> = {
  found: "法规已入库", law_not_found: "法规未入库", unresolved: "法规名称待确认", not_applicable: "不适用",
};
const articleLabels: Record<CiteCheckVerification["articleStatus"], string> = {
  found: "条文存在", article_not_found: "条文未找到", unresolved: "条文待确认", not_applicable: "不适用",
};
const quoteLabels: Record<CiteCheckVerification["quote"]["status"], string> = {
  not_quoted: "未引用原文", matches: "引文一致", differs: "引文有差异", unavailable: "无法核对原文", not_applicable: "不适用",
};
type Version = NonNullable<CiteCheckVerification["version"]>;
const versionLabels: Record<Version["status"], string> = {
  current: "现行有效", historical: "历史版本", not_yet_effective: "尚未施行", unknown: "效力待确认",
};
const rowsPerPage = 20;

function CitationDetails({ row }: { row: CiteCheckRow }) {
  const { citation, verification } = row;
  const { quote, version } = verification;
  return <div className="grid min-w-0 gap-2 text-sm [overflow-wrap:anywhere]">
    <p className="whitespace-pre-wrap break-words font-medium">{citation.raw}</p>
    <p className="text-xs text-muted-foreground">
      {citation.location.part === "footnotes" ? "脚注 · " : citation.location.part === "endnotes" ? "尾注 · " : "正文 · "}
      第 {citation.location.paragraph} 段
      {citation.location.page !== undefined ? ` · 第 ${citation.location.page} 页` : ""}
    </p>
    {citation.kind === "case_number"
      ? <p>案号已识别：{citation.caseNumber}。裁判文书尚待核实。</p>
      : <p>{lawLabels[verification.lawStatus]} · {articleLabels[verification.articleStatus]}</p>}
    <p className={quote.status === "differs" ? "font-medium text-destructive" : undefined}>{quoteLabels[quote.status]}</p>
    {(quote.expected !== undefined || Boolean(quote.differences?.length) || (citation.kind === "statute" && Boolean(citation.quote))) &&
      <details className="rounded-[var(--lw-radius-md)] border p-2">
        <summary className="cursor-pointer text-sm">查看引文对照</summary>
        <dl className="mt-2 grid gap-1 whitespace-pre-wrap break-words">
          {citation.kind === "statute" && citation.quote && <><dt className="text-xs text-muted-foreground">文档引文</dt><dd>{citation.quote}</dd></>}
          {quote.expected !== undefined && <><dt className="text-xs text-muted-foreground">库内原文</dt><dd>{quote.expected || "（空）"}</dd></>}
        </dl>
        {quote.differences?.map((difference, index) => <dl key={index} className="mt-2 grid gap-1 border-s-2 ps-2 whitespace-pre-wrap break-words">
          <dt className="text-xs text-muted-foreground">库内片段</dt><dd>{difference.expected || "（空）"}</dd>
          <dt className="text-xs text-muted-foreground">文档片段</dt><dd>{difference.actual || "（空）"}</dd>
        </dl>)}
      </details>}
    {version ? <div className="grid gap-1 text-xs text-muted-foreground">
      <p>{version.title} · 核对日：{versionLabels[version.asOfStatus]} · 当前：{versionLabels[version.status]}</p>
      <p>{version.effectiveFrom} 起施行{version.effectiveTo ? `，至 ${version.effectiveTo} 前有效` : ""}。</p>
      {version.draft && <p>库内条目为草稿，待复核。</p>}
      {/^https?:\/\//i.test(version.sourceUrl) && <a className="break-all text-primary underline" href={version.sourceUrl} target="_blank" rel="noreferrer noopener">查看法规来源</a>}
    </div> : citation.kind === "statute" ? <p className="text-xs text-muted-foreground">版本待确认。</p> : null}
    <p className="text-sm">论点支持：{verification.relevance}</p>
    {verification.notes.length > 0 && <ul className="list-disc space-y-1 ps-4 text-xs text-muted-foreground">
      {verification.notes.map((note, index) => <li key={index} className="whitespace-pre-wrap break-words">{note}</li>)}
    </ul>}
    {row.misidentified && <p className="text-xs text-muted-foreground">已标为识别错误，记录仍保留。</p>}
  </div>;
}

export function CiteCheckPanel(props: CiteCheckPanelProps) {
  return <CiteCheckPanelScope key={`${props.client.baseUrl}/${props.client.credentialScope}/${props.workspaceId}/${props.sessionId}`} {...props} />;
}

function CiteCheckPanelScope({ client, workspaceId, sessionId, onReadSnapshot, onIsSnapshotCurrent, onLocateCitation }: CiteCheckPanelProps) {
  const queryClient = useQueryClient();
  const alive = usePanelLifetime();
  const id = useId();
  const [asOf, setAsOf] = useState("");
  const [view, setView] = useState<{ report: CiteCheckReport; snapshot: WpsDocumentSnapshot | null }>({
    report: { status: "unchecked", rows: [] }, snapshot: null,
  });
  const [freshness, setFreshness] = useState<Freshness>("unbound");
  const [operation, setOperation] = useState<Operation | null>(null);
  const busy = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [selectedReportId, setSelectedReportId] = useState<string>();
  const scope = { client, workspaceId, sessionId };
  const ready = Boolean(workspaceId && sessionId);
  const report = view.report;
  const pages = Math.max(1, Math.ceil(report.rows.length / rowsPerPage));
  const currentPage = Math.min(page, pages - 1);
  const shownRows = report.rows.slice(currentPage * rowsPerPage, (currentPage + 1) * rowsPerPage);

  function hostSource(snapshot: WpsDocumentSnapshot): CiteCheckHostSource {
    return { kind: "host_body", host: "wps", documentKey: snapshot.documentKey,
      ...(snapshot.documentPath ? { documentPath: snapshot.documentPath } : {}) };
  }

  async function bindCurrentBody(result: CiteCheckReport) {
    const snapshot = await onReadSnapshot();
    const matched = await matchesCiteCheckHostSnapshot(result, scope, hostSource(snapshot), snapshot.text);
    const current = matched && await onIsSnapshotCurrent(snapshot);
    if (!alive.current) return;
    setView({ report: result, snapshot: current ? snapshot : null });
    setFreshness(current ? "current" : "unbound");
  }

  async function perform(kind: Operation, action: () => Promise<void>) {
    if (busy.current || !ready) return;
    busy.current = true;
    setOperation(kind);
    setError(null);
    setNotice(null);
    try { await action(); }
    catch (failure) {
      if (alive.current) setError(failure instanceof LegalworkServerError && failure.status === 409
        ? "本对话的报告已更新，请读取本对话上次结果，或重新核对当前正文。"
        : panelError(failure, "操作失败，请检查本地服务连接后重试。"));
    } finally {
      busy.current = false;
      if (alive.current) setOperation(null);
    }
  }

  async function checkCurrentBody() {
    await perform("checking", async () => {
      const snapshot = await onReadSnapshot();
      if (!alive.current) return;
      if (!snapshot.text.trim()) throw new Error("当前正文为空，请先在 WPS 中打开有内容的文档。");
      if (snapshot.text.length > CITE_CHECK_MAX_TEXT) {
        throw new Error(`当前正文有 ${snapshot.text.length.toLocaleString("zh-CN")} 个字符，超过每次 ${CITE_CHECK_MAX_TEXT.toLocaleString("zh-CN")} 个字符的限额。请拆分文档后核对；本次未截取或提交正文。`);
      }
      const input = CiteCheckInputSchema.safeParse({ kind: "text", text: snapshot.text, source: hostSource(snapshot), ...(asOf ? { asOf } : {}) });
      if (!input.success || input.data.kind !== "text") throw new Error("请填写有效的版本核对日期，或留空先用案件日期，再用北京时间当天。");
      const result = await submitCiteCheck(scope, input.data);
      if (!alive.current) return;
      setView({ report: result, snapshot: null });
      if (result.status !== "unchecked") setSelectedReportId(result.id);
      await queryClient.invalidateQueries({ queryKey: citeCheckHistoryKey(scope) });
      setPage(0);
      setFreshness("unknown");
      try {
        await bindCurrentBody(result);
      } catch {
        if (alive.current) setNotice("核对结果已保存。暂时无法检查当前文档是否仍与读取时相同，请恢复文档后检查状态。");
      }
    });
  }

  async function loadPrevious(reportId?: string) {
    await perform("loading", async () => {
      const result = await getCiteCheckReport(scope, undefined, reportId);
      if (!alive.current) return;
      setView({ report: result, snapshot: null });
      setFreshness("unbound");
      setPage(0);
      setSelectedReportId(result.status === "unchecked" ? undefined : result.id);
      try { await bindCurrentBody(result); }
      catch { if (alive.current) setNotice("报告已打开，但未读取到当前 WPS 正文。恢复文档后可点击「检查文档是否已变更」重新比对。"); }
    });
  }

  async function refreshFreshness() {
    await perform("refreshing", async () => {
      setFreshness("unknown");
      await bindCurrentBody(report);
    });
  }

  async function locate(row: CiteCheckRow) {
    await perform("locating", async () => {
      const snapshot = await onReadSnapshot();
      const current = await matchesCiteCheckHostSnapshot(report, scope, hostSource(snapshot), snapshot.text)
        && await onIsSnapshotCurrent(snapshot);
      if (!alive.current) return;
      setFreshness(current ? "current" : "changed");
      if (!current) throw new Error("文档已切换或正文已修改，请重新核对后再定位。");
      await onLocateCitation(snapshot, row);
      if (alive.current) setNotice("已在 WPS 正文中选中这处引用。");
    });
  }

  async function mark(row: CiteCheckRow) {
    if (report.status !== "checked") return;
    const reportId = report.id;
    await perform("marking", async () => {
      const result = await updateCiteCheckRow(scope, reportId, row.id, !row.misidentified);
      if (!alive.current) return;
      const sameReport = result.status !== "unchecked" && result.id === reportId;
      setView({ report: result, snapshot: sameReport ? view.snapshot : null });
      if (!sameReport) setFreshness("unbound");
    });
  }

  async function exportReport() {
    if (report.status === "unchecked") return;
    await perform("exporting", async () => {
      await downloadCiteCheckReport(scope, report.id);
      if (alive.current) setNotice("已发起 Excel 下载，请查看 WPS 加载项的下载位置。");
    });
  }

  return <section aria-label="核对引文" className="grid min-w-0 gap-4">
    <div className="grid gap-1">
      <h2 className="text-base font-semibold">核对引文</h2>
      <p className="text-sm text-muted-foreground">读取当前 WPS 正文，复用律迹的引文核对。页眉、页脚、脚注和尾注不在本次正文核对范围内。</p>
      <p className="text-xs text-muted-foreground">正文将发送至当前连接的律迹服务，结果保存到所选案件的当前对话。法条入库和引文一致不代表适用性已确认。</p>
    </div>
    {!ready && <p role="status" className="text-sm text-muted-foreground">请先选择案件和一个实际对话。</p>}
    <form className="grid gap-3" onSubmit={event => { event.preventDefault(); void checkCurrentBody(); }}>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-date`}>版本核对日期（可选）</Label>
        <Input id={`${id}-date`} type="date" value={asOf} disabled={operation !== null}
          aria-describedby={`${id}-date-hint`} onChange={event => setAsOf(event.target.value)} />
        <p id={`${id}-date-hint`} className="text-xs text-muted-foreground">留空先用案件的资料核对日期；案件未设置时，使用北京时间当天。每次最多核对 {CITE_CHECK_MAX_TEXT.toLocaleString("zh-CN")} 个字符。</p>
      </div>
      <Button type="submit" disabled={!ready || operation !== null}>{operation === "checking" ? "正在核对…" : "核对当前正文"}</Button>
    </form>
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" size="sm" disabled={!ready || operation !== null}
        onClick={() => void loadPrevious()}>读取本对话上次结果</Button>
      {report.status !== "unchecked" && <Button type="button" variant="outline" size="sm" disabled={operation !== null}
        onClick={() => void exportReport()}>导出 Excel</Button>}
    </div>
    <CiteCheckReportHistory scope={scope} reportId={selectedReportId} onSelect={id => void loadPrevious(id)} disabled={operation !== null} />
    {operation && <p role="status" className="text-sm text-muted-foreground">{operationLabels[operation]}</p>}
    {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
    {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
    {report.status === "unchecked" ? !operation && !error && <p role="status" className="text-sm text-muted-foreground">还没核对。</p> : <>
      <div className="grid gap-2 rounded-[var(--lw-radius-lg)] border p-3 text-sm">
        <p className="font-medium" role="status">{report.status === "no_references" ? "核对过但没找到引用。" : `核对过并有结果，共 ${report.rows.length} 条引用。`}</p>
        <p className="text-xs text-muted-foreground">版本核对日期：{report.asOf} · 核对时间：{new Date(report.checkedAt).toLocaleString("zh-CN")}</p>
        <CiteCheckReportSource report={report} />
        <p className="text-xs text-muted-foreground">{freshness === "unbound"
          ? "这份报告与当前 WPS 正文尚未匹配。可以重新核对当前正文，或恢复原文档后检查版本；不能据此认定保存文件已核对。"
          : freshness === "changed" ? "文档已切换或正文已修改，以下保留的是上次快照结果，请重新核对。"
          : freshness === "unknown" ? "尚未确认当前文档是否与读取时相同。定位前会再次检查。"
          : "结果绑定本次读取的正文快照；后续修改正文后请重新核对。"}</p>
        <Button type="button" size="sm" variant="ghost" disabled={operation !== null}
          onClick={() => void refreshFreshness()}>检查文档是否已变更</Button>
      </div>
      {shownRows.length > 0 && <ol start={currentPage * rowsPerPage + 1} className="grid gap-3">
        {shownRows.map(row => <li key={row.id} className="grid min-w-0 gap-3 rounded-[var(--lw-radius-lg)] border p-3">
          <CitationDetails row={row} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={operation !== null || !view.snapshot || freshness === "changed"}
              onClick={() => void locate(row)}>定位引文</Button>
            <Button type="button" variant="ghost" size="sm" disabled={operation !== null}
              onClick={() => void mark(row)}>{row.misidentified ? "撤销错误标记" : "标为识别错误"}</Button>
          </div>
        </li>)}
      </ol>}
      {pages > 1 && <nav aria-label="核引结果分页" className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" size="sm" variant="outline" disabled={currentPage === 0 || operation !== null}
          onClick={() => setPage(currentPage - 1)}>上一页</Button>
        <span className="text-xs text-muted-foreground">第 {currentPage + 1} / {pages} 页</span>
        <Button type="button" size="sm" variant="outline" disabled={currentPage >= pages - 1 || operation !== null}
          onClick={() => setPage(currentPage + 1)}>下一页</Button>
      </nav>}
    </>}
  </section>;
}
