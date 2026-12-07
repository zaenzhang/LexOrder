import { useDeferredValue, useEffect, useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, Upload } from "lucide-react";
import { t } from "@/i18n";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { MatterLedgerImportResult, MatterLedgerRow } from "../../../../../packages/types/src/lexorder-matter-ledger";
import type { LexorderP6CopyKey } from "../p6-copy";
import { formatP6Date, P6Error, P6Loading, P6Notes, p6QueryKey, P6Sources, p6Text } from "../p6-ui";
import { exportLedger, getLedger, importLedger, type LedgerFilters } from "./client";

const emptyFilters: LedgerFilters = { stage: "", assignee: "", query: "" };

const headings: LexorderP6CopyKey[] = [
  "lexorder.p6.ledger.case_name",
  "lexorder.p6.sms.case_number",
  "lexorder.p6.ledger.cause",
  "lexorder.p6.sms.court",
  "lexorder.p6.ledger.parties",
  "lexorder.p6.ledger.stage",
  "lexorder.p6.ledger.assignee",
  "lexorder.p6.ledger.next_deadline",
  "lexorder.p6.ledger.received_date",
  "lexorder.p6.ledger.internal_number",
  "lexorder.p6.ledger.archive_number",
];

function FilterSelect({ value, label, all, options, onChange }: {
  value: string;
  label: string;
  all: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  const items = [{ value: "", label: all }, ...options.map(option => ({ value: option, label: option }))];
  return <div className="min-w-36 space-y-2">
    <Label htmlFor={id}>{label}</Label>
    <Select items={items} value={value} onValueChange={next => onChange(next ?? "")}>
      <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>
        {items.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
      </SelectContent>
    </Select>
  </div>;
}

function LedgerRows({ rows, onOpenMatter, focusMatterId }: {
  rows: MatterLedgerRow[];
  onOpenMatter?: (workspaceId: string) => void;
  focusMatterId?: string | null;
}) {
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const focused = useRef<string | null>(null);
  useEffect(() => {
    if (!focusMatterId) { focused.current = null; return; }
    const target = buttons.current.get(focusMatterId);
    if (target && focused.current !== focusMatterId) { target.focus(); focused.current = focusMatterId; }
  }, [focusMatterId, rows]);
  return <Table containerClassName="rounded-[var(--lw-radius-xl)] border border-[var(--lw-border)]" className="min-w-max">
    <TableHeader><TableRow className="bg-[var(--lw-sunken)]">
      {headings.map(heading => <TableHead key={heading} scope="col">{p6Text(heading)}</TableHead>)}
    </TableRow></TableHeader>
    <TableBody>{rows.map(row => {
      const parties = [...new Set([...row.parties.map(party => party.type === "person" ? party.name : party.organizationName), row.partyText]
        .filter(Boolean))].join("、");
      return <TableRow key={row.workspaceId}>
        <TableCell className="max-w-56 whitespace-normal">
          {onOpenMatter
            ? <Button type="button" variant="link" className="h-auto whitespace-normal p-0 text-start"
                ref={element => { if (element) buttons.current.set(row.workspaceId, element); else buttons.current.delete(row.workspaceId); }}
                onClick={() => onOpenMatter(row.workspaceId)}>{row.name}</Button>
            : <span className="font-medium">{row.name}</span>}
          <P6Sources basis={[row.basis, ...row.notes]} links={row.sourceUrls} />
        </TableCell>
        <TableCell>{row.caseNumber || "—"}</TableCell>
        <TableCell className="max-w-48 whitespace-normal">{row.cause || "—"}</TableCell>
        <TableCell className="max-w-48 whitespace-normal">{row.court || "—"}</TableCell>
        <TableCell className="max-w-52 whitespace-normal">{parties || "—"}</TableCell>
        <TableCell>{row.stage || "—"}</TableCell>
        <TableCell>{row.assignee || "—"}</TableCell>
        <TableCell className={row.nextDeadline?.overdue ? "text-destructive" : undefined}>
          {row.nextDeadline
            ? <><time dateTime={row.nextDeadline.date}>{formatP6Date(row.nextDeadline.date)}</time>
              <p className="max-w-44 whitespace-normal text-xs">{row.nextDeadline.title}</p></>
            : "—"}
        </TableCell>
        <TableCell>{row.receivedDate ? formatP6Date(row.receivedDate) : "—"}</TableCell>
        <TableCell>{row.internalNumber || "—"}</TableCell>
        <TableCell>{row.archiveNumber || "—"}</TableCell>
      </TableRow>;
    })}</TableBody>
  </Table>;
}

function ImportSummary({ result }: { result: MatterLedgerImportResult }) {
  return <div className="space-y-2 rounded-[var(--lw-radius-lg)] border border-[var(--lw-border)] p-3" role="status">
    <h2 className="text-sm font-medium">{p6Text("lexorder.p6.ledger.import_result")}</h2>
    <p className="text-sm tabular-nums">
      {p6Text("lexorder.p6.ledger.import_created")} {result.created} ·{" "}
      {p6Text("lexorder.p6.ledger.import_updated")} {result.updated} ·{" "}
      {p6Text("lexorder.p6.ledger.import_skipped")} {result.skipped} ·{" "}
      {p6Text("lexorder.p6.ledger.import_errors")} {result.failed}
    </p>
    <P6Notes notes={result.rows.filter(row => row.message).map(row =>
      [row.sheet, p6Text("lexorder.p6.ledger.import_row") + " " + row.row, row.caseNumber, row.message].filter(Boolean).join(" · ")
    )} />
  </div>;
}

export function LedgerPage({ client, onOpenMatter, filterValues, onFiltersChange, onBack, focusMatterId }: {
  client: LegalworkServerClient;
  onOpenMatter?: (workspaceId: string) => void;
  filterValues?: LedgerFilters;
  onFiltersChange?: (filters: LedgerFilters) => void;
  onBack?: () => void;
  focusMatterId?: string | null;
}) {
  const queryClient = useQueryClient();
  const [localFilters, setLocalFilters] = useState(emptyFilters);
  const { stage, assignee, query: search } = filterValues ?? localFilters;
  const changeFilters = (filters: LedgerFilters) => { setLocalFilters(filters); onFiltersChange?.(filters); };
  const query = useDeferredValue(search.trim());
  const fileInput = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const entered = useRef(false);
  const filters = { stage, assignee, query };
  const usingFilters = Boolean(stage || assignee || query);
  const key = p6QueryKey(client, "ledger");
  const inventory = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getLedger(client, emptyFilters, signal),
    retry: false,
  });
  const filtered = useQuery({
    queryKey: [...key, stage, assignee, query],
    queryFn: ({ signal }) => getLedger(client, filters, signal),
    enabled: usingFilters,
    retry: false,
  });
  const ledger = usingFilters ? filtered : inventory;
  useEffect(() => {
    if (!onBack || entered.current || focusMatterId && !ledger.isSuccess) return;
    if (!focusMatterId || !ledger.data?.rows.some(row => row.workspaceId === focusMatterId)) heading.current?.focus();
    entered.current = true;
  }, [onBack, focusMatterId, ledger.isSuccess, ledger.data]);
  const importFile = useMutation({
    mutationFn: (file: File) => {
      if (file.size === 0 || file.size > 5 * 1024 * 1024 || !/\.(csv|xlsx)$/i.test(file.name)) {
        throw new Error(p6Text("lexorder.p6.ledger.file_limit"));
      }
      return importLedger(client, file);
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: key }); },
  });
  const exportFile = useMutation({ mutationFn: (current: LedgerFilters) => exportLedger(client, current) });
  const options = inventory.data?.rows ?? [];
  const stages = [...new Set([...options.map(row => row.stage), stage].filter(Boolean))].sort((a, b) => a.localeCompare(b, "zh-CN"));
  const assignees = [...new Set([...options.map(row => row.assignee), assignee].filter(Boolean))].sort((a, b) => a.localeCompare(b, "zh-CN"));
  const busy = importFile.isPending || exportFile.isPending;
  return <section className="mx-auto min-h-0 min-w-0 w-full max-w-[100rem] flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        {onBack && <Button type="button" variant="ghost" size="icon-sm" onClick={onBack} aria-label={t("common.back")}><ArrowLeft /></Button>}
        <h1 ref={heading} tabIndex={-1} className="font-heading text-2xl font-semibold">{p6Text("lexorder.p6.ledger.title")}</h1>
      </div>
      <div className="flex flex-wrap gap-2">
        <Input ref={fileInput} className="hidden" type="file" accept=".csv,.xlsx" aria-label={p6Text("lexorder.p6.ledger.import")}
          onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file && !busy) importFile.mutate(file);
          }} />
        <Button type="button" variant="outline" disabled={busy} onClick={() => fileInput.current?.click()}>
          <Upload />{p6Text(importFile.isPending ? "lexorder.p6.ledger.importing" : "lexorder.p6.ledger.import")}
        </Button>
        <Button type="button" variant="outline" disabled={busy || ledger.isPending || ledger.isError}
          onClick={() => exportFile.mutate({ ...filters, query: search.trim() })}>
          <Download />{p6Text(exportFile.isPending ? "lexorder.p6.ledger.exporting" : "lexorder.p6.ledger.export")}
        </Button>
      </div>
    </header>
    <div className="flex flex-wrap items-end gap-3">
      <Label className="grid min-w-48 flex-1 gap-2">{p6Text("lexorder.p6.ledger.search")}
        <Input type="search" value={search} onChange={event => changeFilters({ stage, assignee, query: event.currentTarget.value })}
          placeholder={p6Text("lexorder.p6.ledger.search_hint")} />
      </Label>
      <FilterSelect value={stage} onChange={stage => changeFilters({ stage, assignee, query: search })} options={stages} label={p6Text("lexorder.p6.ledger.stage")}
        all={p6Text("lexorder.p6.ledger.all_stages")} />
      <FilterSelect value={assignee} onChange={assignee => changeFilters({ stage, assignee, query: search })} options={assignees} label={p6Text("lexorder.p6.ledger.assignee")}
        all={p6Text("lexorder.p6.ledger.all_assignees")} />
    </div>
    {importFile.isError && <P6Error title={p6Text("lexorder.p6.ledger.import_failed")} error={importFile.error} />}
    {importFile.isSuccess && <ImportSummary result={importFile.data} />}
    {exportFile.isError && <P6Error title={p6Text("lexorder.p6.ledger.export_failed")} error={exportFile.error} />}
    {ledger.isPending && <P6Loading>{p6Text("lexorder.p6.ledger.loading")}</P6Loading>}
    {ledger.isError && <P6Error title={p6Text("lexorder.p6.ledger.load_failed")} error={ledger.error} retry={() => void ledger.refetch()} />}
    {ledger.isSuccess && <>
      {ledger.data.issues.length > 0 && <details className="space-y-2 text-sm">
        <summary className="cursor-pointer">{p6Text("lexorder.p6.ledger.issues")}</summary>
        <P6Notes notes={ledger.data.issues.map(issue => issue.name + " · " + issue.message)} />
      </details>}
      {ledger.data.rows.length > 0 ? <LedgerRows rows={ledger.data.rows} onOpenMatter={onOpenMatter} focusMatterId={focusMatterId} />
        : <p role="status" className="text-sm text-[var(--lw-text-secondary)]">
          {p6Text(usingFilters ? "lexorder.p6.ledger.empty" : "lexorder.p6.ledger.no_cases")}
        </p>}
    </>}
  </section>;
}
