import { useEffect, useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PackageSearch, Plus } from "lucide-react";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { surfaceMotionGroup, surfaceMotionItem } from "@/react-app/design-system/surface-motion";
import { Textarea } from "@/components/ui/textarea";
import type { ExpressTrackingResult, ServiceMethod, ServiceRecord, ServiceRecordInput, ServiceRecordPatch } from "../../../../../packages/types/src/lexorder-service";
import { formatP6Date, P6Error, P6Loading, P6Notes, p6QueryKey, P6Sources, p6Text } from "../p6-ui";
import { getRecordTracking, getServiceRecords, saveServiceRecord, updateServiceRecord } from "./service-records-client";

type CaseProps = { client: LegalworkServerClient; workspaceId: string };
const methods: ServiceMethod[] = ["electronic", "postal", "direct", "announcement"];
const editableFields = ["documentName", "method", "serviceDate", "signedDate", "trackingNumber", "companyCode", "phoneLastFour", "notes"] satisfies (keyof ServiceRecordPatch)[];

function methodLabel(method: ServiceMethod): string {
  return p6Text(`lexorder.p6.service.${method}`);
}

function ServiceEditor({ client, workspaceId, initial, onSaved, onCancel, active }: CaseProps & {
  initial?: ServiceRecord;
  onSaved: () => void;
  onCancel: () => void;
  active: boolean;
}) {
  const methodId = useId();
  const [documentName, setDocumentName] = useState(initial?.documentName ?? "");
  const [method, setMethod] = useState<ServiceMethod>(initial?.method ?? "electronic");
  const [methodOpen, setMethodOpen] = useState(false);
  useEffect(() => { if (!active) setMethodOpen(false); }, [active]);
  const [serviceDate, setServiceDate] = useState(initial?.serviceDate ?? "");
  const [signedDate, setSignedDate] = useState(initial?.signedDate ?? "");
  const [trackingNumber, setTrackingNumber] = useState(initial?.trackingNumber ?? "");
  const [companyCode, setCompanyCode] = useState(initial?.companyCode ?? "");
  const [phoneLastFour, setPhoneLastFour] = useState(initial?.phoneLastFour ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const save = useMutation({
    mutationFn: (input: ServiceRecordInput) => {
      if (!initial) return saveServiceRecord(client, workspaceId, input);
      const patch: ServiceRecordPatch = Object.fromEntries(editableFields
        .filter(field => (input[field] ?? undefined) !== initial[field])
        .map(field => [field, input[field]]));
      if (!Object.keys(patch).length) return Promise.resolve({ record: initial });
      return updateServiceRecord(client, workspaceId, initial.id, patch);
    },
    onSuccess: onSaved,
  });
  const items = methods.map(value => ({ value, label: methodLabel(value) }));
  return <form className="space-y-4 rounded-[var(--lw-radius-xl)] border border-[var(--lw-border)] bg-[var(--lw-sunken)] p-4"
    onSubmit={event => {
      event.preventDefault();
      if (save.isPending || !documentName.trim()) return;
      save.mutate({
        documentName: documentName.trim(), method,
        serviceDate: serviceDate || null, signedDate: signedDate || null,
        trackingNumber: method === "postal" ? trackingNumber.trim() || null : null,
        companyCode: method === "postal" ? companyCode.trim() || null : null,
        phoneLastFour: method === "postal" ? phoneLastFour.trim() || null : null,
        notes: notes.trim() || null,
      });
    }}>
    <fieldset disabled={save.isPending} className="grid gap-3 sm:grid-cols-2">
      <Label className="grid gap-2">{p6Text("lexorder.p6.service.document")}
        <Input autoFocus={active} required maxLength={500} value={documentName} onChange={event => setDocumentName(event.currentTarget.value)} />
      </Label>
      <div className="space-y-2">
        <Label htmlFor={methodId}>{p6Text("lexorder.p6.service.method")}</Label>
        <Select items={items} value={method} onValueChange={value => { if (value) setMethod(value); }} disabled={save.isPending}
          open={active && methodOpen} onOpenChange={open => { if (active) setMethodOpen(open); }}>
          <SelectTrigger id={methodId} className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent finalFocus={active ? undefined : false}>
            {items.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <Label className="grid gap-2">{p6Text("lexorder.p6.service.service_date")}
        <Input type="date" value={serviceDate} onChange={event => setServiceDate(event.currentTarget.value)} />
      </Label>
      <Label className="grid gap-2">{p6Text("lexorder.p6.service.signed_date")}
        <Input type="date" value={signedDate} onChange={event => setSignedDate(event.currentTarget.value)} />
      </Label>
      {method === "postal" && <>
        <Label className="grid gap-2">{p6Text("lexorder.p6.service.tracking")}
          <Input value={trackingNumber} maxLength={80} onChange={event => setTrackingNumber(event.currentTarget.value)} />
        </Label>
        <Label className="grid gap-2">{p6Text("lexorder.p6.service.company")}
          <Input value={companyCode} maxLength={40} placeholder={p6Text("lexorder.p6.service.company_auto")}
            pattern="[A-Za-z0-9_\\-]{1,40}" onChange={event => setCompanyCode(event.currentTarget.value)} />
        </Label>
        <Label className="grid gap-2">{p6Text("lexorder.p6.service.phone_last_four")}
          <Input value={phoneLastFour} inputMode="numeric" autoComplete="off" maxLength={4} pattern="[0-9]{4}"
            onChange={event => setPhoneLastFour(event.currentTarget.value)} />
        </Label>
      </>}
      <Label className="grid gap-2 sm:col-span-2">{p6Text("lexorder.p6.service.notes")}
        <Textarea value={notes} maxLength={4_000} onChange={event => setNotes(event.currentTarget.value)} />
      </Label>
    </fieldset>
    {save.isError && <P6Error title={p6Text("lexorder.p6.service.save_failed")} error={save.error} />}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" size="sm" disabled={save.isPending || !documentName.trim()}>
        {p6Text(save.isPending ? "lexorder.p6.service.saving" : "lexorder.p6.service.save")}
      </Button>
      <Button type="button" size="sm" variant="outline" disabled={save.isPending} onClick={onCancel}>
        {p6Text("lexorder.p6.service.cancel")}
      </Button>
    </div>
  </form>;
}

function TrackingSummary({ result }: { result: ExpressTrackingResult }) {
  if (result.status !== "ok") return <div className="space-y-2 text-sm" role="status">
    <p>{result.message}</p>
    {result.companies && <P6Notes notes={result.companies.map(company => company.name + " · " + company.code)} />}
  </div>;
  return <div className="space-y-2 text-sm">
    <p role="status">{result.message}</p>
    <p className="text-xs text-[var(--lw-text-secondary)]">
      {p6Text("lexorder.p6.service.tracking_checked")}{" "}
      <time dateTime={result.checkedAt}>{formatP6Date(result.checkedAt)}</time>
    </p>
    {result.tracks.length > 0
      ? <ol className="space-y-2 border-s border-[var(--lw-border)] ps-3">
        {result.tracks.map((track, index) => <li key={track.time + ":" + index}>
          <time className="block text-xs tabular-nums text-[var(--lw-text-secondary)]">{formatP6Date(track.time)}</time>
          <p className="break-words">{track.description}</p>
        </li>)}
      </ol>
      : <p className="text-[var(--lw-text-secondary)]">{p6Text("lexorder.p6.service.tracking_empty")}</p>}
    <P6Sources basis={[result.basis]} links={[result.sourceUrl]} />
  </div>;
}

function TrackingForm({ client, workspaceId, record }: CaseProps & { record: ServiceRecord }) {
  const [phone, setPhone] = useState("");
  const queryClient = useQueryClient();
  const lookup = useMutation({
    mutationFn: () => getRecordTracking(client, workspaceId, record.id, phone || undefined),
    onSuccess: result => {
      if (result.status === "ok") void queryClient.invalidateQueries({ queryKey: p6QueryKey(client) });
    },
    onSettled: () => setPhone(""),
  });
  const result = lookup.data?.status === "ok" ? lookup.data : record.tracking;
  return <div className="space-y-2">
    <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
      event.preventDefault();
      if (!lookup.isPending) lookup.mutate();
    }}>
      <Label className="grid min-w-40 gap-2 text-xs">
        {p6Text("lexorder.p6.service.phone_number")}
        <Input type="tel" inputMode="numeric" autoComplete="off" maxLength={11} pattern="[0-9]{11}" value={phone}
          disabled={lookup.isPending} onChange={event => setPhone(event.currentTarget.value)} />
      </Label>
      <Button type="submit" size="sm" variant="outline" disabled={lookup.isPending}>
        <PackageSearch />{p6Text(lookup.isPending ? "lexorder.p6.service.looking_up" : "lexorder.p6.service.lookup")}
      </Button>
    </form>
    {lookup.isError && <P6Error title={p6Text("lexorder.p6.service.lookup_failed")} error={lookup.error} />}
    {lookup.data && lookup.data.status !== "ok" && <TrackingSummary result={lookup.data} />}
    {result && <TrackingSummary result={result} />}
  </div>;
}

function RecordCard({ client, workspaceId, record, onEdit, editing }: CaseProps & {
  record: ServiceRecord;
  onEdit: (trigger: HTMLButtonElement) => void;
  editing: boolean;
}) {
  const fields = [
    { label: p6Text("lexorder.p6.service.service_date"), value: record.serviceDate },
    { label: p6Text("lexorder.p6.service.signed_date"), value: record.signedDate },
    ...(record.method === "postal" ? [
      { label: p6Text("lexorder.p6.service.tracking"), value: record.trackingNumber },
      { label: p6Text("lexorder.p6.service.company"), value: record.tracking?.companyCode ?? record.companyCode },
    ] : []),
  ];
  return <Card variant="outline" size="sm">
    <CardHeader>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <CardTitle className="min-w-0 max-w-full break-words" role="heading" aria-level={3}>{record.documentName}</CardTitle>
        <Badge variant="outline">{methodLabel(record.method)}</Badge>
        <Badge variant="secondary">{p6Text("lexorder.p6.draft")}</Badge>
      </div>
      <CardAction><Button type="button" variant="ghost" size="sm" disabled={editing} onClick={event => onEdit(event.currentTarget)}>
        {p6Text("lexorder.p6.service.edit")}
      </Button></CardAction>
    </CardHeader>
    <CardContent className="space-y-3">
      <dl className="grid gap-2 sm:grid-cols-2">
        {fields.map(field => <div key={field.label} className="min-w-0">
          <dt className="text-xs text-[var(--lw-text-secondary)]">{field.label}</dt>
          <dd className="break-words">{field.value || "—"}</dd>
        </div>)}
      </dl>
      {record.notes && <p className="whitespace-pre-wrap break-words">{record.notes}</p>}
      {record.deadlineIds.length > 0 && <details className="space-y-1">
        <summary className="cursor-pointer">{p6Text("lexorder.p6.service.deadlines")}</summary>
        <P6Notes notes={record.deadlineIds} />
      </details>}
      <P6Sources basis={[record.basis]} links={record.sourceUrl ? [record.sourceUrl] : []} />
      {record.method === "postal" && record.trackingNumber && <TrackingForm client={client} workspaceId={workspaceId} record={record}
        key={record.id + ":" + record.serviceUpdatedAt} />}
    </CardContent>
  </Card>;
}

function RecordsPanel({ client, workspaceId, initialRecordId, active }: CaseProps & { initialRecordId?: string; active: boolean }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<ServiceRecord | "new" | null>(null);
  const editTrigger = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (active && editing === null && editTrigger.current) {
      editTrigger.current.focus();
      editTrigger.current = null;
    }
  }, [active, editing]);
  const closeEditor = () => setEditing(null);
  const records = useQuery({
    queryKey: p6QueryKey(client, "service", workspaceId),
    queryFn: ({ signal }) => getServiceRecords(client, workspaceId, signal),
    enabled: active,
    retry: false,
  });
  const sourceRecord = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!active || !initialRecordId || !records.data?.records.some(record => record.id === initialRecordId)) return;
    sourceRecord.current?.focus(); sourceRecord.current?.scrollIntoView({ block: "nearest" });
  }, [active, initialRecordId, records.data]);
  const visible = records.data?.records.filter(record => !initialRecordId || record.id === initialRecordId) ?? [];
  return <Card variant="outline">
    <CardHeader>
      <CardTitle role="heading" aria-level={2}>{p6Text("lexorder.p6.service.title")}</CardTitle>
      <CardAction><Button size="sm" type="button" variant="outline" disabled={editing !== null} onClick={event => {
        editTrigger.current = event.currentTarget;
        setEditing("new");
      }}>
        <Plus />{p6Text("lexorder.p6.service.new")}
      </Button></CardAction>
    </CardHeader>
    <CardContent {...surfaceMotionGroup} className="space-y-3">
      {editing && <ServiceEditor client={client} workspaceId={workspaceId} initial={editing === "new" ? undefined : editing} active={active}
        key={editing === "new" ? editing : editing.id}
        onCancel={closeEditor} onSaved={() => {
          closeEditor();
          void queryClient.invalidateQueries({ queryKey: p6QueryKey(client) });
        }} />}
      {records.isPending && <P6Loading>{p6Text("lexorder.p6.service.loading")}</P6Loading>}
      {records.isError && <P6Error title={p6Text("lexorder.p6.service.load_failed")} error={records.error} retry={() => void records.refetch()} />}
      {records.isSuccess && initialRecordId && !visible.length && <p role="status">{p6Text("lexorder.p6.service.source_missing")}</p>}
      {records.isSuccess && (!records.data.records.length && !initialRecordId
        ? <p className="text-sm text-[var(--lw-text-secondary)]">{p6Text("lexorder.p6.service.empty")}</p>
        : visible.map((record, index) => <div key={record.id} {...surfaceMotionItem(index)} ref={record.id === initialRecordId ? sourceRecord : undefined}
          tabIndex={record.id === initialRecordId ? -1 : undefined} data-service-record-source={record.id === initialRecordId ? "true" : undefined}>
          <RecordCard client={client} workspaceId={workspaceId} record={record}
          editing={editing !== null} onEdit={trigger => {
            editTrigger.current = trigger;
            setEditing(record);
          }} /></div>))}
    </CardContent>
  </Card>;
}

export function ServiceRecordsPanel({ client, workspaceId, initialRecordId, active = true }: CaseProps & { initialRecordId?: string; active?: boolean }) {
  return <RecordsPanel key={JSON.stringify([client.baseUrl, client.credentialScope, workspaceId, initialRecordId])}
    client={client} workspaceId={workspaceId} initialRecordId={initialRecordId} active={active} />;
}
