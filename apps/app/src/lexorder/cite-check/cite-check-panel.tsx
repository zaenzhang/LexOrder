import { StatuteSourceBadge } from "../statute-source-badge";
import type { MultiJurisdictionCiteCheckReport as CiteCheckReport } from "@legalwork/types/lexorder-multi-cite-check";
import { JurisdictionCoverage } from "./jurisdiction-coverage";
import { useEffect, useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileSearch, RefreshCw, X } from "lucide-react";
import { LegalworkServerError } from "@/app/lib/legalwork-server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { t } from "@/i18n";
import {
  CITE_CHECK_MAX_DOCX_BYTES,
  CITE_CHECK_MAX_TEXT,
  type CiteCheckCitation,
  type CiteCheckLocation,
  type CiteCheckRow,
  type CiteCheckHostSource,
} from "@legalwork/types/lexorder-cite-check";
import {
  downloadCiteCheckReport, getCiteCheckInputSource, getCiteCheckReport, submitCiteCheck, updateCiteCheckRow,
  type CiteCheckInput, type CiteCheckScope,
} from "./cite-check-client";
import { CiteCheckReportHistory, CiteCheckReportSource, citeCheckHistoryKey } from "./report-source";
import type { ResearchNoteDraft } from "../research-notes/research-note-dialog";
import { SaveResearchNote } from "../research-notes/save-research-note";
import { isWordDocumentHost } from "@/word-addin/office";
import { readWordCiteCheckSnapshot } from "@/word-addin/cite-check-snapshot";
import { matchesCiteCheckHostSnapshot } from "./input-snapshot";

const chinese = {
  open: "引文核对",
  description: "核对法条、引文和版本，识别案号。",
  close: "关闭",
  text: "文本",
  docx: "Word 文档",
  source: "核对材料",
  paste: "要核对的文字",
  choose_docx: "选择 Word 文档",
  clear_docx: "移除文档",
  docx_limit: "支持 .docx，最大 {limit} MiB。",
  docx_invalid: "请选择有效的 .docx 文档。",
  text_limit: "每次最多核对 {limit} 个字符。",
  date: "行为或事实发生日",
  date_hint: "按这一天施行的法规版本核对。留空时用案件的资料核对日期，没有则用今天。",
  submit: "开始核对",
  submitting: "正在核对…",
  refresh: "刷新结果",
  export: "导出 Excel",
  exporting: "正在导出…",
  load_error: "无法加载核对结果，请刷新后重试。",
  submit_error: "核对失败，请检查材料后重试。",
  mark_error: "无法保存标记，请重试。",
  export_error: "无法导出核对结果，请重试。",
  stale_report: "这份报告已更新，请查看最新结果。",
  input_changed: "这份文书的保存版本已变化，本次未核对。请打开当前文书后重新选择版本。",
  loading: "正在加载核对结果…",
  unchecked: "还没核对",
  no_references: "核对过但没找到引用",
  checked: "核对过并有结果，共 {count} 条引用",
  report_details: "材料为{source} · 核对时间 {checkedAt} · 版本核对日期 {asOf}",
  result_range: "第 {first} 至 {last} 条，共 {total} 条",
  previous_results: "上一页",
  next_results: "下一页",
  location: "位置",
  reference: "引用",
  provision: "法规与条文",
  quotation: "引文与差异",
  version: "版本",
  relevance: "论点支持",
  action: "操作",
  document_paragraph: "第 {paragraph} 段",
  document_page: "第 {page} 页",
  footnotes: "脚注",
  endnotes: "尾注",
  case_number: "案号",
  guiding_case: "指导案例",
  case_unverified: "已识别案号，待核实",
  law_found: "法规已入库",
  law_not_found: "法规未入库",
  law_unresolved: "法规名称待确认",
  article_found: "条文存在",
  article_not_found: "条文未找到",
  article_unresolved: "条文待确认",
  not_quoted: "未引用原文",
  matches: "引文一致",
  differs: "引文有差异",
  unavailable: "无法核对原文",
  not_applicable: "不适用",
  compare: "查看原文对照",
  original: "材料引文",
  expected: "库内原文",
  expected_fragment: "库内片段",
  actual_fragment: "材料片段",
  version_source: "法规来源",
  version_unknown: "版本待确认",
  current: "现行有效",
  historical: "历史版本",
  not_yet_effective: "尚未施行",
  unknown: "效力待确认",
  version_as_of: "核对日状态为{status}",
  published_on: "于 {date} 公布",
  effective_from: "自 {date} 施行",
  effective_to: "至 {date} 前有效",
  draft: "库内条目为草稿",
  misidentified: "识别错了",
  marked: "已标为识别错误",
  undo: "撤销标记",
};

function label(key: keyof typeof chinese, params: Record<string, string | number> = {}): string {
  const translationKey = `lexorder.cite_check.${key}`;
  const translated = t(translationKey, params);
  if (translated !== translationKey) return translated;
  return chinese[key].replace(/\{(\w+)\}/g, (placeholder, name: string) => String(params[name] ?? placeholder));
}

const reportDateTime = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });
const detailText = "whitespace-pre-wrap [overflow-wrap:anywhere]";
const rowsPerPage = 50;

function formatLocation(location: CiteCheckLocation): string {
  const segments = [];
  if (location.part) segments.push(label(location.part));
  if (location.page) segments.push(label("document_page", { page: location.page }));
  segments.push(label("document_paragraph", { paragraph: location.paragraph }));
  return segments.join(" · ");
}

function formatReference(citation: CiteCheckCitation): string {
  if (citation.kind === "case_number") return citation.caseNumber;
  if (!citation.law || !citation.article) return citation.raw;
  const suffix = citation.articleSuffix ? `之${citation.articleSuffix}` : "";
  const paragraph = citation.paragraph ? `第${citation.paragraph}款` : "";
  const item = citation.item ? `第${citation.item}项` : "";
  return `《${citation.law}》第${citation.article}条${suffix}${paragraph}${item}`;
}

function QuoteResult({ citation, verification }: Pick<CiteCheckRow, "citation" | "verification">) {
  const { quote } = verification;
  const original = citation.kind === "statute" ? citation.quote : undefined;
  return <>
    <span className={quote.status === "differs" ? "font-medium text-destructive" : undefined}>{label(quote.status)}</span>
    {(original || quote.expected !== undefined || Boolean(quote.differences?.length)) && <details className="mt-1.5">
      <summary className="cursor-pointer rounded-[var(--lw-radius-sm)] text-xs text-muted-foreground underline-offset-2 hover:underline">
        {label("compare")}
      </summary>
      <dl className="mt-2 grid gap-y-1">
        {original && <>
          <dt className="text-xs font-medium">{label("original")}</dt>
          <dd className={detailText}>{original}</dd>
        </>}
        {quote.expected !== undefined && <>
          <dt className="text-xs font-medium">{label("expected")}</dt>
          <dd className={detailText}>{quote.expected}</dd>
        </>}
      </dl>
      {quote.differences?.map((difference, index) => <dl key={index} className="mt-2 grid gap-y-1 border-s-2 border-destructive/40 ps-2">
        <dt className="text-xs font-medium">{label("expected_fragment")}</dt>
        <dd className={detailText}>{difference.expected || "—"}</dd>
        <dt className="text-xs font-medium">{label("actual_fragment")}</dt>
        <dd className={detailText}>{difference.actual || "—"}</dd>
      </dl>)}
    </details>}
  </>;
}

function provisionResult({ lawStatus, articleStatus }: CiteCheckRow["verification"]): [string, string] {
  return [
    label(lawStatus === "found" ? "law_found" : lawStatus === "unresolved" ? "law_unresolved" : lawStatus),
    label(articleStatus === "found" ? "article_found" : articleStatus === "unresolved" ? "article_unresolved" : articleStatus),
  ];
}

function EditionResult({ version }: { version: CiteCheckRow["verification"]["version"] }) {
  if (!version) return <span className="text-muted-foreground">{label("version_unknown")}</span>;
  return <div className="grid gap-1">
    <span className="font-medium">{label(version.status)}</span>
    {version.status !== version.asOfStatus && <span className="text-xs">{label("version_as_of", { status: label(version.asOfStatus) })}</span>}
    <span className={detailText}>{version.title}</span>
    {version.publishedOn && <span className="text-xs text-muted-foreground">{label("published_on", { date: version.publishedOn })}</span>}
    <span className="text-xs text-muted-foreground">{label("effective_from", { date: version.effectiveFrom })}</span>
    {version.effectiveTo && <span className="text-xs text-muted-foreground">{label("effective_to", { date: version.effectiveTo })}</span>}
    {version.draft && <span className="text-xs text-muted-foreground">{label("draft")}</span>}
    {/^https?:\/\//i.test(version.sourceUrl) && <a className="w-fit text-xs underline underline-offset-2" href={version.sourceUrl} target="_blank" rel="noreferrer">
      {label("version_source")} <StatuteSourceBadge kind={version.sourceKind} effectiveFromBasis={version.effectiveFromBasis} officialValidity={version.officialValidity} />
    </a>}
  </div>;
}

/**
 * A checked citation as a research note: the reference, the text the material quotes, the library's text and its version.
 * The law date is the date the report checked versions against. A report checked under one jurisdiction files it there;
 * one checked under several leaves the choice to the user.
 */
export function citationResearchNote(row: CiteCheckRow, report: Extract<CiteCheckReport, { status: "checked" }>): ResearchNoteDraft {
  const { citation, verification } = row;
  const { version } = verification;
  const profiles = report.jurisdictionCoverage?.profiles;
  // What the table says about the check itself, so a note never reads as checked when the law was not found.
  const outcome = citation.kind === "statute" ? [...provisionResult(verification), label(verification.quote.status)].join(" · ")
    : verification.notes.length ? undefined : label("case_unverified");
  const section = (heading: string, text: string | undefined) => text ? [`## ${heading}`, text] : [];
  // Same qualifications the result table shows: status on the check date, end date and draft warning.
  const edition = version && [
    version.title, label(version.status),
    ...(version.status !== version.asOfStatus ? [label("version_as_of", { status: label(version.asOfStatus) })] : []),
    label("effective_from", { date: version.effectiveFrom }),
    ...(version.effectiveTo ? [label("effective_to", { date: version.effectiveTo })] : []),
    ...(version.draft ? [label("draft")] : []),
    version.sourceUrl,
  ].join(" · ");
  return {
    title: formatReference(citation), kind: citation.kind === "statute" ? "legislation-note" : "case-note", lawAsOf: report.asOf,
    ...(profiles ? { jurisdiction: profiles.length === 1 ? profiles[0].jurisdiction : null } : {}),
    body: [
      citation.raw,
      ...section(label("provision"), outcome),
      ...section(label("original"), citation.kind === "statute" ? citation.quote : undefined),
      ...section(label("expected"), verification.provisionText ?? verification.quote.expected),
      ...section(label("version"), edition),
      ...section(t("research_notes.check_notes"), verification.notes.map(note => `- ${note}`).join("\n")),
    ].join("\n\n"),
  };
}

function ResultTable({ rows, busy, onMark, report, scope }: {
  rows: CiteCheckRow[]; busy: boolean; onMark: (row: CiteCheckRow) => void;
  report: Extract<CiteCheckReport, { status: "checked" }>; scope: CiteCheckScope;
}) {
  const [page, setPage] = useState(0);
  const first = page * rowsPerPage;
  const last = Math.min(first + rowsPerPage, rows.length);
  return <>
    {rows.length > rowsPerPage && <div className="flex flex-wrap items-center justify-between gap-2">
      <p aria-live="polite" className="text-xs text-muted-foreground">
        {label("result_range", { first: first + 1, last, total: rows.length })}
      </p>
      <div className="flex items-center gap-2">
        <Button type="button" size="xs" variant="outline" disabled={!page} onClick={() => setPage(current => current - 1)}>
          {label("previous_results")}
        </Button>
        <Button type="button" size="xs" variant="outline" disabled={last === rows.length} onClick={() => setPage(current => current + 1)}>
          {label("next_results")}
        </Button>
      </div>
    </div>}
    <Table aria-label={label("open")} className="min-w-[59rem]" containerClassName="rounded-[var(--lw-radius-xl)] border border-border">
      <TableHeader className="bg-muted/45">
        <TableRow>
          <TableHead scope="col">{label("location")}</TableHead>
          <TableHead scope="col" className="w-[22%]">{label("reference")}</TableHead>
          <TableHead scope="col" className="w-[16%]">{label("provision")}</TableHead>
          <TableHead scope="col" className="w-[22%]">{label("quotation")}</TableHead>
          <TableHead scope="col" className="w-[16%]">{label("version")}</TableHead>
          <TableHead scope="col">{label("relevance")}</TableHead>
          <TableHead scope="col">{label("action")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.slice(first, last).map(row => {
          const { citation, verification } = row;
          const location = formatLocation(citation.location);
          const reference = formatReference(citation);
          const isCaseNumber = citation.kind === "case_number";
          const action = label(row.misidentified ? "undo" : "misidentified");
          return <TableRow key={row.id} data-state={row.misidentified ? "selected" : undefined}>
            <TableCell className="align-top text-xs text-muted-foreground">{location}</TableCell>
            <TableCell className={`align-top ${detailText}`}>
              <div className="font-medium">{reference}</div>
              {isCaseNumber && <div className="mt-1 text-xs text-muted-foreground">{label(citation.caseType === "guiding" ? "guiding_case" : "case_number")}</div>}
              {citation.raw !== reference && <div className="mt-1 text-xs text-muted-foreground">{citation.raw}</div>}
              {row.misidentified && <Badge className="mt-2" variant="outline">{label("marked")}</Badge>}
            </TableCell>
            <TableCell className={`align-top ${detailText}`}>
              {isCaseNumber ? verification.notes.length === 0 && label("case_unverified") : <>
                {provisionResult(verification).map((line, index) => <p key={index}>{line}</p>)}
              </>}
              {verification.notes.length > 0 && <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
                {verification.notes.map(note => <li key={note}>{note}</li>)}
              </ul>}
            </TableCell>
            <TableCell className={`align-top ${detailText}`}><QuoteResult citation={citation} verification={verification} /></TableCell>
            <TableCell className={`align-top ${detailText}`}>
              {isCaseNumber ? label("not_applicable") : <EditionResult version={verification.version} />}
            </TableCell>
            <TableCell className="align-top text-muted-foreground">{verification.relevance}</TableCell>
            <TableCell className="align-top">
              <div className="flex flex-col items-start gap-1.5">
                <Button type="button" size="xs" variant="outline" disabled={busy}
                  aria-label={`${action} · ${location} · ${reference}`} onClick={() => onMark(row)}>{action}</Button>
                {!row.misidentified && <SaveResearchNote client={scope.client} workspaceId={scope.workspaceId} draft={() => citationResearchNote(row, report)}>
                  {open => <Button type="button" size="xs" variant="ghost" aria-label={`${t("research_notes.save_action")} · ${reference}`} onClick={open}>{t("research_notes.save_action")}</Button>}
                </SaveResearchNote>}
              </div>
            </TableCell>
          </TableRow>;
        })}
      </TableBody>
    </Table>
  </>;
}

export type CiteCheckPanelProps = CiteCheckScope & {
  initialText?: string;
  initialDocument?: { path: string; expectedSha256?: string };
  reportId?: string;
  onReportCreated?: (report: CiteCheckReport) => void;
  onReportSelect?: (reportId: string | undefined) => void;
  onReportSaved?: (reportId: string) => void | Promise<void>;
  onOpenWorkbench?: () => void;
  onOpenSource?: (path: string, focusTargetId?: string) => void;
};

function reportKey(scope: CiteCheckScope, reportId?: string) {
  return ["lexorder-cite-check", scope.client.baseUrl, scope.client.credentialScope, scope.workspaceId, scope.sessionId, reportId ?? "latest"];
}

export function CiteCheckPanel(props: CiteCheckPanelProps) {
  return <ScopedCiteCheckPanel key={JSON.stringify([...reportKey(props), props.initialDocument])} {...props} />;
}

function ScopedCiteCheckPanel({ initialText = "", initialDocument, reportId: initialReportId, onReportCreated, onReportSelect, onReportSaved, onOpenWorkbench, onOpenSource, ...scope }: CiteCheckPanelProps) {
  const queryClient = useQueryClient();
  const [selectedReportId, setSelectedReportId] = useState(initialReportId);
  useEffect(() => setSelectedReportId(initialReportId), [initialReportId]);
  const queryKey = reportKey(scope, selectedReportId);
  const reportQuery = useQuery({
    queryKey,
    queryFn: ({ signal }) => getCiteCheckReport(scope, signal, selectedReportId),
    refetchOnMount: "always",
  });
  const [kind, setKind] = useState<CiteCheckInput["kind"]>(initialDocument ? "project_file" : "text");
  const [text, setText] = useState(initialText);
  const [hostSource, setHostSource] = useState<CiteCheckHostSource>();
  const [hostReading, setHostReading] = useState(false);
  const [openingInput, setOpeningInput] = useState(false);
  const [inputError, setInputError] = useState<string>();
  useEffect(() => setInputError(undefined), [selectedReportId]);
  const [hostError, setHostError] = useState<string>();
  const [hostVersionNotice, setHostVersionNotice] = useState<{ reportId: string; message: string }>();
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<"docx_limit" | "docx_invalid" | null>(null);
  const [asOf, setAsOf] = useState("");
  const [actionError, setActionError] = useState<"submit_error" | "mark_error" | "export_error" | "stale_report" | "input_changed" | "permission_denied" | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const textId = useId();
  const dateId = useId();
  const fileHint = useId();
  const dateHint = useId();
  const textHint = useId();

  const report = reportQuery.data;
  const completed = report?.status !== "unchecked" ? report : undefined;
  const maxFileSizeMb = CITE_CHECK_MAX_DOCX_BYTES / (1024 * 1024);
  const textTooLong = text.length > CITE_CHECK_MAX_TEXT;

  const cacheReport = async (value: CiteCheckReport, created = false) => {
    await queryClient.cancelQueries({ queryKey });
    if (value.status !== "unchecked") {
      queryClient.setQueryData(reportKey(scope, value.id), value);
      const latest = queryClient.getQueryData<CiteCheckReport>(reportKey(scope));
      if (created || latest?.status !== "unchecked" && latest?.id === value.id) queryClient.setQueryData(reportKey(scope), value);
      setSelectedReportId(value.id);
    }
    if (created) await queryClient.invalidateQueries({ queryKey: citeCheckHistoryKey(scope) });
  };
  const onActionError = (error: Error, fallback: "submit_error" | "mark_error" | "export_error") => {
    if (error instanceof LegalworkServerError && error.status === 403) {
      setActionError("permission_denied");
    } else if (error instanceof LegalworkServerError && error.status === 409) {
      setActionError("input_changed");
      void queryClient.invalidateQueries({ queryKey });
    } else {
      setActionError(fallback);
    }
  };
  const submit = useMutation({
    mutationFn: (input: CiteCheckInput) => submitCiteCheck(scope, input),
    gcTime: 0,
    onSuccess: async value => { await cacheReport(value, true); onReportCreated?.(value); if ("id" in value) { onReportSelect?.(value.id); await onReportSaved?.(value.id); } },
    onError: error => onActionError(error, "submit_error"),
  });
  const mark = useMutation({
    mutationFn: ({ reportId, row }: { reportId: string; row: CiteCheckRow }) => updateCiteCheckRow(scope, reportId, row.id, !row.misidentified),
    onSuccess: async value => { await cacheReport(value); if ("id" in value) await onReportSaved?.(value.id); },
    onError: error => onActionError(error, "mark_error"),
  });
  const download = useMutation({
    mutationFn: (reportId: string) => downloadCiteCheckReport(scope, reportId),
    onError: error => onActionError(error, "export_error"),
  });
  const busy = submit.isPending || mark.isPending || download.isPending || hostReading || openingInput;
  const ready = kind === "text" ? Boolean(text.trim()) && !textTooLong : kind === "project_file" ? Boolean(initialDocument) : Boolean(file);

  return <div className="min-w-0 space-y-4">
    <div className="flex justify-end">
      {onOpenWorkbench && <Button type="button" variant="outline" size="sm" onClick={onOpenWorkbench}><FileSearch />逐条核引工作台</Button>}
    </div>
    <form className="space-y-3" onSubmit={event => {
      event.preventDefault();
      if (busy || !ready) return;
      setActionError(null);
      const date = asOf || undefined;
      if (kind === "text") submit.mutate({ kind, text, asOf: date, source: hostSource });
      else if (kind === "project_file" && initialDocument) submit.mutate({ kind, ...initialDocument, asOf: date });
      else if (kind === "docx" && file) submit.mutate({ kind, file, asOf: date });
    }}>
      <Tabs value={kind} onValueChange={value => {
        if (value === "text" || value === "docx" || value === "project_file") setKind(value);
      }}>
        <TabsList aria-label={label("source")}>
          <TabsTrigger value="text" disabled={submit.isPending}>{label("text")}</TabsTrigger>
          <TabsTrigger value="docx" disabled={submit.isPending}>{label("docx")}</TabsTrigger>
          {initialDocument && <TabsTrigger value="project_file" disabled={submit.isPending}>本案文书</TabsTrigger>}
        </TabsList>
        <TabsContent value="text" className="space-y-2">
          <Label htmlFor={textId}>{label("paste")}</Label>
          <Textarea id={textId} className="min-h-24 max-h-56 resize-y" rows={3} value={text}
            disabled={busy} aria-invalid={textTooLong} aria-describedby={textTooLong ? textHint : undefined} onChange={event => { setText(event.target.value); setHostSource(undefined); }} />
          {isWordDocumentHost() && <div className="space-y-1">
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={async () => {
              setHostReading(true); setHostError(undefined);
              try {
                const snapshot = await readWordCiteCheckSnapshot();
                setText(snapshot.text); setHostSource(snapshot.source);
              } catch (error) { setHostError(error instanceof Error ? error.message : "无法读取 Word 正文，请重试。"); }
              finally { setHostReading(false); }
            }}>{hostReading ? "正在读取 Word 正文…" : "读取当前 Word 正文"}</Button>
            <p className="text-xs text-muted-foreground">仅在点击后读取本次正文，未核实保存文件；页眉、页脚、脚注和尾注不包含在内。修改下方文字后将作为提交文字核对。</p>
          </div>}
          {hostSource && <p className="text-xs text-muted-foreground">已读取 {hostSource.host === "word" ? "Word" : "WPS"} 正文快照，提交时将记录此版本。宿主后续修改不会自动带入。</p>}
          {hostError && <p role="alert" className="text-xs text-destructive">{hostError}</p>}
          {textTooLong && <p id={textHint} role="alert" className="text-xs text-destructive">{label("text_limit", { limit: CITE_CHECK_MAX_TEXT })}</p>}
        </TabsContent>
        {initialDocument && <TabsContent value="project_file" className="space-y-2">
          <p className={`text-sm ${detailText}`}>{initialDocument.path}</p>
          <p className="text-xs text-muted-foreground">核对服务器上本案已保存的 DOCX、TXT 或 Markdown 文件。Word/WPS 尚未保存的编辑不会自动读入。
            {initialDocument.expectedSha256 && " 保存版本变化时将停止核对，请重新选择当前版本。"}</p>
          {onOpenSource && <Button type="button" variant="outline" size="sm" onClick={() => onOpenSource(initialDocument.path)}>打开本案文书</Button>}
        </TabsContent>}
        <TabsContent value="docx" className="space-y-2">
          <input type="file" accept=".docx" hidden ref={fileInput} onChange={event => {
            const selected = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (!selected) return;
            const error = !/\.docx$/i.test(selected.name) || !selected.size
              ? "docx_invalid" : selected.size > CITE_CHECK_MAX_DOCX_BYTES ? "docx_limit" : null;
            setFileError(error);
            setFile(error ? null : selected);
          }} />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" disabled={submit.isPending} aria-describedby={fileHint}
              onClick={() => fileInput.current?.click()}>{label("choose_docx")}</Button>
            {file && <>
              <span className={`min-w-0 text-sm ${detailText}`}>{file.name}</span>
              <Button type="button" size="icon-xs" variant="ghost" title={label("clear_docx")} aria-label={label("clear_docx")}
                disabled={submit.isPending} onClick={() => setFile(null)}><X /></Button>
            </>}
          </div>
          {fileError === "docx_invalid" && <p role="alert" className="text-xs text-destructive">{label(fileError)}</p>}
          <p id={fileHint} role={fileError === "docx_limit" ? "alert" : undefined}
            className={fileError === "docx_limit" ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
            {label("docx_limit", { limit: maxFileSizeMb })}
          </p>
        </TabsContent>
      </Tabs>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <Label htmlFor={dateId}>{label("date")}</Label>
          <Input id={dateId} type="date" className="w-auto" lang="zh-CN" value={asOf}
            aria-describedby={dateHint} disabled={submit.isPending} onChange={event => setAsOf(event.target.value)} />
          <p id={dateHint} className="text-xs text-muted-foreground">{t("lexorder.multi_cite_date_hint")}</p>
        </div>
        <Button type="submit" disabled={busy || !ready}>
          <FileSearch />{label(submit.isPending ? "submitting" : "submit")}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">本次输入会随报告保存在本案服务器，按原案件和会话权限读取；原稿后续修改不会改写留存原文。</p>
    </form>
    <CiteCheckReportHistory scope={scope} reportId={selectedReportId} onSelect={id => { setSelectedReportId(id); onReportSelect?.(id); }} disabled={busy} />
    <div className="space-y-3 border-t border-border pt-4" aria-busy={busy || reportQuery.isFetching}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div aria-live="polite" className="space-y-1">
          {report && <p className="font-medium">{report.status === "no_references"
            ? report.jurisdictionCoverage?.profiles.length === 0
              ? t("lexorder.multi_cite_no_profiles")
              : t("lexorder.multi_cite_no_references")
            : label(report.status, { count: report.rows.length })}</p>}
          {completed && <p className="text-xs text-muted-foreground">{label("report_details", {
            source: label(completed.source),
            checkedAt: reportDateTime.format(new Date(completed.checkedAt)),
            asOf: completed.asOf,
          })}</p>}
          {!report && reportQuery.isPending && <p className="text-sm text-muted-foreground">{label("loading")}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="ghost" disabled={busy || reportQuery.isFetching} onClick={() => {
            setActionError(null);
            void reportQuery.refetch();
          }}><RefreshCw />{label("refresh")}</Button>
          <Button type="button" size="sm" variant="outline" disabled={busy || !completed} onClick={() => {
            if (!completed) return;
            setActionError(null);
            download.mutate(completed.id);
          }}><Download />{label(download.isPending ? "exporting" : "export")}</Button>
        </div>
      </div>
      {completed && <JurisdictionCoverage coverage={completed.jurisdictionCoverage} />}
      {completed && <CiteCheckReportSource report={completed} />}
      {completed && onOpenSource && <div className="space-y-2">
        <Button id={textId + "-report-input"} type="button" size="sm" variant="outline" disabled={busy} onClick={async () => {
          setOpeningInput(true); setInputError(undefined);
          try {
            const input = await getCiteCheckInputSource(scope, completed.id);
            if (input.status === "available") onOpenSource(input.path, textId + "-report-input");
            else setInputError(input.message);
          } catch (failure) { setInputError(failure instanceof Error ? failure.message : "未能读取核对时原文，请重试。"); }
          finally { setOpeningInput(false); }
        }}>{openingInput ? "正在核对原文版本…" : "打开核对时原文"}</Button>
        {inputError && <p role="status" className="text-xs text-muted-foreground">{inputError}</p>}
      </div>}
      {completed?.inputSnapshot?.source.kind === "host_body" && completed.inputSnapshot.source.host === "word" && isWordDocumentHost() && <div className="space-y-1">
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={async () => {
          setHostReading(true);
          try {
            const current = await readWordCiteCheckSnapshot();
            const matched = await matchesCiteCheckHostSnapshot(completed, scope, current.source, current.text);
            setHostVersionNotice({ reportId: completed.id, message: matched
              ? "当前 Word 正文与这份报告的输入快照一致；这仍不证明服务器保存文件相同。"
              : "当前 Word 文档或正文与报告不同，或尚无可验证的文档标识。报告保留原输入版本，请重新读取并核对需要使用的正文。" });
          } catch { setHostVersionNotice({ reportId: completed.id, message: "暂时无法读取当前 Word 正文，不能确认它与这份报告一致。" }); }
          finally { setHostReading(false); }
        }}>检查当前 Word 正文版本</Button>
        {hostVersionNotice?.reportId === completed.id && <p role="status" className="text-xs text-muted-foreground">{hostVersionNotice.message}</p>}
      </div>}
      {reportQuery.isError && <p role="alert" className="text-sm text-destructive">{label("load_error")}</p>}
      {actionError && <p role="alert" className="text-sm text-destructive">{actionError === "permission_denied" ? t("tool_run.permission_denied") : label(actionError)}</p>}
      {report?.status === "checked" && <ResultTable key={report.id} rows={report.rows} busy={busy} report={report} scope={scope} onMark={row => {
        setActionError(null);
        mark.mutate({ reportId: report.id, row });
      }} />}
    </div>
  </div>;
}
