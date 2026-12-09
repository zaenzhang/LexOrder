import { useEffect, useId, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FileText, Loader2, RefreshCw } from "lucide-react";
import type { LexorderOfficeConvertInput, LexorderOfficeConvertResult } from "@legalwork/types/lexorder-office-convert";
import type { LegalworkServerClient, LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EvidenceSelect as Select, EvidenceSelectContent as SelectContent } from "./evidence-select";
import { FolderIcon } from "@/react-app/design-system/folder-icon";

export type OfficeConverter = (input: LexorderOfficeConvertInput) => Promise<LexorderOfficeConvertResult>;

type Props = {
  client: LegalworkServerClient;
  workspaceId: string;
  convertOffice?: OfficeConverter;
  onOpenFile: (entry: LegalworkWorkspaceDirectoryEntry, focusTargetId?: string) => void;
  active?: boolean;
};

const engines = [
  { value: "auto", label: "自动选择（优先 Word）" },
  { value: "word", label: "Microsoft Word" },
  { value: "wps", label: "WPS 文字" },
];

function OfficeConvertDialog({ client, workspaceId, convertOffice, onOpenFile, close, active = true, triggerId }: Props & { close: () => void; triggerId: string }) {
  const [folder, setFolder] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<LegalworkWorkspaceDirectoryEntry | null>(null);
  const [engine, setEngine] = useState<NonNullable<LexorderOfficeConvertInput["engine"]>>("auto");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<LexorderOfficeConvertResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const engineId = useId();
  const queries = useQueryClient();
  const queryKey = ["lexorder-office-files", client.baseUrl, workspaceId, client.credentialScope, folder];
  const listing = useQuery({
    queryKey,
    queryFn: () => client.listWorkspaceDirectory(workspaceId, folder),
    enabled: active && Boolean(convertOffice),
  });
  useEffect(() => { if (!active) void queries.cancelQueries({ queryKey, exact: true }); }, [active, client.baseUrl, client.credentialScope, workspaceId, folder, queries]);
  const entries = (listing.data?.entries ?? []).filter(entry => !entry.name.startsWith(".")
    && (entry.kind === "dir" || /\.(doc|docx)$/i.test(entry.name))
    && entry.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => Number(b.kind === "dir") - Number(a.kind === "dir") || a.name.localeCompare(b.name));

  const convert = async () => {
    if (!active || busy || !selected || !convertOffice) return;
    setBusy(true); setResult(null); setError(null);
    try {
      const converted = await convertOffice({ workspaceId, serverBaseUrl: client.baseUrl, path: selected.path, engine });
      setResult(converted);
      if (converted.ok) {
        void queries.invalidateQueries({ queryKey: ["lexorder-office-files", client.baseUrl, workspaceId] });
        void queries.invalidateQueries({ queryKey: ["lexorder-evidence-files", client.baseUrl, workspaceId] });
        void queries.invalidateQueries({ queryKey: ["project-files", workspaceId] });
        void queries.invalidateQueries({ queryKey: ["workspace-files", workspaceId] });
      }
    } catch (failure) {
      setError(failure instanceof Error ? `转换未完成：${failure.message}` : "转换未完成，请检查本机 Word/WPS 后重试。");
    } finally { setBusy(false); }
  };

  return <Dialog open={active} onOpenChange={open => { if (active && !open) close(); }}>
    <DialogContent keepMounted initialFocus={active ? undefined : false} finalFocus={active ? undefined : false} className="max-h-[calc(100dvh-3rem)] gap-4 overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>Word/WPS 转 PDF</DialogTitle>
        <DialogDescription>选择案件中的 DOC 或 DOCX 文档。使用本机程序转换，PDF 保存到原文档所在文件夹；重名时另存新文件。</DialogDescription>
      </DialogHeader>
      {!convertOffice ? <p role="status" className="text-sm text-muted-foreground">
        请在桌面版中使用本机转换，或先在 Word/WPS 中导出 PDF，再加入证据目录。
      </p> : <>
        <div className="flex min-w-0 items-center gap-2">
          <Button type="button" variant="ghost" size="icon-sm" disabled={!folder || busy} aria-label="返回上一级文件夹"
            onClick={() => { setFolder(folder.split("/").slice(0, -1).join("/")); setSearch(""); }}><ArrowLeft /></Button>
          <span className="min-w-0 flex-1 truncate text-sm" title={folder}>{folder || "案件文件"}</span>
          <Button type="button" variant="ghost" size="icon-sm" disabled={listing.isFetching || busy} aria-label="刷新文件列表"
            onClick={() => void listing.refetch()}><RefreshCw /></Button>
        </div>
        <Input value={search} disabled={busy} aria-label="搜索 Word 文档" placeholder="搜索 Word 文档"
          onChange={event => setSearch(event.target.value)} />
        <div className="max-h-72 min-h-32 overflow-y-auto" aria-busy={listing.isFetching}>
          {listing.isPending ? <p role="status" className="p-3 text-sm text-muted-foreground">正在读取文件…</p>
            : listing.error ? <p role="alert" className="p-3 text-sm text-destructive">无法读取案件文件：{listing.error.message}</p>
              : !entries.length ? <p className="p-3 text-sm text-muted-foreground">此文件夹没有匹配的 Word 文档。</p>
                : <ul>{entries.map(entry => <li key={entry.path}>
                  <Button type="button" disabled={busy} variant={entry.kind !== "dir" && selected?.path === entry.path ? "secondary" : "ghost"}
                    className="w-full justify-start" aria-pressed={entry.kind === "dir" ? undefined : selected?.path === entry.path}
                    onClick={() => {
                      if (entry.kind === "dir") { setFolder(entry.path); setSearch(""); }
                      else { setSelected(entry); setResult(null); setError(null); }
                    }}>
                    {entry.kind === "dir" ? <FolderIcon empty={entry.empty === true} className="size-4" /> : <FileText className="size-4" />}
                    <span className="truncate" title={entry.path}>{entry.name}</span>
                  </Button>
                </li>)}</ul>}
        </div>
        {listing.data?.truncated && <p className="text-xs text-muted-foreground">文件较多，仅显示部分结果。请进入具体文件夹查找。</p>}
        {selected && <p className="break-all text-sm">已选：{selected.path}</p>}
        <div className="grid gap-2">
          <Label htmlFor={engineId}>转换程序</Label>
          <Select active={active} value={engine} items={engines} disabled={busy} onValueChange={value => {
            if (value === "auto" || value === "word" || value === "wps") setEngine(value);
          }}>
            <SelectTrigger id={engineId} className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent active={active}>{engines.map(choice => <SelectItem key={choice.value} value={choice.value}>{choice.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </>}
      {busy && <p role="status" className="text-sm text-muted-foreground">正在调用本机 Word/WPS；关闭此窗口后转换仍会继续。</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {result && <div role={result.ok ? "status" : "alert"} className="grid gap-2 text-sm">
        <p>{result.message}</p>
        {result.ok && <p className="break-all text-muted-foreground">{result.pdfPath}</p>}
      </div>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={close}>关闭</Button>
        {result?.ok && <Button type="button" variant="outline" disabled={!active} onClick={() => {
          if (!active) return;
          onOpenFile({ kind: "file", path: result.pdfPath, name: result.pdfPath.split("/").at(-1) ?? "转换后的 PDF" }, triggerId);
          close();
        }}>打开 PDF</Button>}
        {convertOffice && <Button type="button" disabled={!selected || busy} onClick={() => void convert()}>
          {busy && <Loader2 className="animate-spin" />}{busy ? "正在转换…" : "转换为 PDF"}
        </Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

/** Host conversion is supplied at the shared entry point described in INTEGRATION-P3R.md. */
export function OfficeConvertButton(props: Props) {
  const [open, setOpen] = useState(false);
  const triggerId = useId();
  return <>
    <Button id={triggerId} type="button" variant="outline" size="sm" disabled={props.active === false} onClick={() => { if (props.active !== false) setOpen(true); }}><FileText />Word/WPS 转 PDF</Button>
    {open && <OfficeConvertDialog key={`${props.client.baseUrl}\0${props.client.credentialScope}\0${props.workspaceId}`} {...props} triggerId={triggerId} close={() => setOpen(false)} />}
  </>;
}
