import { useId } from "react";
import { useQuery } from "@tanstack/react-query";
import type { CiteCheckReport } from "@legalwork/types/lexorder-cite-check";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getCiteCheckHistory, type CiteCheckScope } from "./cite-check-client";
import { citeCheckSourceLabel } from "./input-snapshot";

export function citeCheckHistoryKey(scope: CiteCheckScope) {
  return ["lexorder-cite-check-history", scope.client.baseUrl, scope.client.credentialScope, scope.workspaceId, scope.sessionId];
}

export function CiteCheckReportSource({ report }: { report: CiteCheckReport }) {
  if (report.status === "unchecked") return null;
  const snapshot = report.inputSnapshot;
  return <div className="space-y-1 break-words text-xs text-muted-foreground">
    <p>报告编号：{report.id}</p>
    {!snapshot ? <p>旧报告未记录输入版本，不能据此认定当前文书已经核对。请对需要使用的文书重新核对。</p> : <>
      <p>核对来源：{citeCheckSourceLabel(snapshot.source)}</p>
      <p>案件：{snapshot.workspaceId} · 对话：{snapshot.sessionId}</p>
      <p className="[overflow-wrap:anywhere]">输入版本（SHA-256）：{snapshot.sha256}</p>
      {snapshot.source.kind === "project_file" && <p>
        本案文件：{snapshot.source.path}。此报告对应读取时的保存版本，文件后续修改不会更新报告。
      </p>}
      {snapshot.source.kind === "uploaded_docx" && snapshot.source.fileName && <p>上传文件：{snapshot.source.fileName}</p>}
      {snapshot.source.kind === "host_body" && <p>
        {snapshot.source.documentPath ? `宿主提供的文档地址：${snapshot.source.documentPath}。` : "宿主未提供可验证的保存地址。"}
        本次只核对提交的正文；保存文件、页眉、页脚、脚注和尾注未据此核实。
      </p>}
    </>}
  </div>;
}

export function CiteCheckReportHistory({ scope, reportId, onSelect, disabled }: {
  scope: CiteCheckScope; reportId?: string; onSelect: (id: string | undefined) => void; disabled?: boolean;
}) {
  const id = useId();
  const history = useQuery({ queryKey: citeCheckHistoryKey(scope), queryFn: ({ signal }) => getCiteCheckHistory(scope, signal), refetchOnMount: "always" });
  const label = (report: NonNullable<typeof history.data>[number]) =>
    `${new Date(report.checkedAt).toLocaleString("zh-CN")} · ${report.inputSnapshot ? citeCheckSourceLabel(report.inputSnapshot.source) : "旧报告，未记录输入版本"}`;
  // Without items the closed select shows the raw value, such as "latest".
  const items = [{ value: "latest", label: "最新报告" }, ...(history.data ?? []).map(report => ({ value: report.id, label: label(report) })),
    ...(reportId && !history.data?.some(report => report.id === reportId) ? [{ value: reportId, label: "所选报告" }] : [])];
  return <div className="space-y-2">
    <Label htmlFor={id}>本对话的报告历史</Label>
    <Select items={items} disabled={disabled} value={reportId ?? "latest"} onValueChange={value => { if (typeof value === "string") onSelect(value === "latest" ? undefined : value); }}>
      <SelectTrigger id={id} className="w-full"><SelectValue placeholder="选择核对报告" /></SelectTrigger>
      <SelectContent>
        <SelectItem value="latest">最新报告</SelectItem>
        {reportId && !history.data?.some(report => report.id === reportId) && <SelectItem value={reportId}>所选报告</SelectItem>}
        {history.data?.map(report => <SelectItem key={report.id} value={report.id}>{label(report)}</SelectItem>)}
      </SelectContent>
    </Select>
    {history.isError && <p role="alert" className="text-xs text-destructive">无法读取报告历史。<Button size="xs" variant="link" onClick={() => void history.refetch()}>重试</Button></p>}
  </div>;
}
