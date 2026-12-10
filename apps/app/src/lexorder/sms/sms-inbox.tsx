import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calculator, CalendarDays, CalendarPlus } from "lucide-react";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { currentLocale, t } from "@/i18n";
import { surfaceMotionGroup, surfaceMotionItem } from "@/react-app/design-system/surface-motion";
import { calendarValueDay } from "@/react-app/domains/calendar/calendar-format";
import { formatP6Date, P6Error, P6Loading, P6Notes, p6QueryKey, P6SourceLink, P6Sources, p6Text } from "../p6-ui";
import { ConfirmModal } from "@/react-app/design-system/modals/confirm-modal";
import { assignSms, getSmsInbox, parseSms, registerSms, reviewSms, unassignSms, type ParsedCourtSms, type SmsCandidate, type SmsMessage } from "./client";
import { ServiceRecordsPanel } from "./service-records-panel";
import { useManualDeadlineRequest } from "../case-tools";

type RequestAssistant = (input: { sourceId: string; rawText: string; workspaceId: string }) => void;
type OpenCalendar = (input: { workspaceId: string; itemId: string; day: string; smsId: string; candidateId: string }) => void;
type SmsInboxProps = { client: LegalworkServerClient; workspaceId?: string; onAskAssistant?: RequestAssistant; onOpenCalendar?: OpenCalendar; initialSmsId?: string; initialCandidateId?: string; initialText?: string };

const platformLabels: Record<ParsedCourtSms["platform"], string> = {
  "12368": "12368",
  "court-online-service": "人民法院在线服务",
  "local-court-delivery": "法院电子送达",
  unknown: "",
};

const assignmentCopy = {
  zh: {
    title: "核实短信所属案件", description: "确认后在所选案件新建助手会话并填入短信原文，仍由你点击发送。",
    suggested: "匹配到的案件", confirm: "确认并打开助手", chooseFirst: "尚未归案，请先核对并选择所属案件。",
    assigned: "原短信及候选已归入此案。如果归错了案件，可点“撤销归案”后重新选择。",
    loadFailed: "无法读取可选案件", confirmFailed: "归案结果未确认，请重新读取短信后重试。",
    review: "按本案资料重新核算", reviewing: "正在重新核算…", reviewFailed: "重新核算未完成", stale: "本案资料已变化，登记前需重新核算。",
    openCalendar: "打开日历项",
    autoAssigned: (name: string) => `已按案号自动归到「${name}」`,
    unassign: "撤销归案", unassigning: "正在撤销…", unassignFailed: "未能撤销归案",
    unassignTitle: "撤销归案？", unassignConfirm: "撤销归案", unassignRemoves: "将从本案移除：",
    unassignBody: "这条短信会回到“未归案”，可以再归到其他案件。同时移除只由这条短信产生的期限草稿、送达记录和自动加入且尚未保留的开庭日程；其他短信也载明的日期会保留。已加入日历或已保留的日期不会删除，需先在日历中删除。",
  },
  en: {
    title: "Confirm the SMS matter", description: "Create a chat in the selected matter and fill in the original SMS. You still choose when to send it.",
    suggested: "Matched matter", confirm: "Confirm and open assistant", chooseFirst: "The SMS is unassigned. Check and select its matter first.",
    assigned: "The original SMS and candidates belong to this matter. If it is the wrong matter, click “Undo assignment” and choose again.",
    loadFailed: "Could not read the available matters", confirmFailed: "The assignment was not confirmed. Reload the SMS and try again.",
    review: "Recalculate from this matter", reviewing: "Recalculating…", reviewFailed: "Could not recalculate", stale: "Matter details changed. Recalculate before registering.",
    openCalendar: "Open calendar item",
    autoAssigned: (name: string) => `Assigned to “${name}” by case number`,
    unassign: "Undo assignment", unassigning: "Undoing…", unassignFailed: "Could not undo the assignment",
    unassignTitle: "Undo assignment?", unassignConfirm: "Undo assignment", unassignRemoves: "Removed from this matter:",
    unassignBody: "The SMS returns to the unassigned list and can be assigned to another matter. Drafts, service records and untouched automatic hearings that only this SMS produced are removed; dates other SMS also state stay. Dates you added to or kept on the calendar are not deleted: remove them from the calendar first.",
  },
  de: {
    title: "Zugehörige Akte bestätigen", description: "In der gewählten Akte einen Chat erstellen und die ursprüngliche SMS einfügen. Sie entscheiden weiterhin, wann sie gesendet wird.",
    suggested: "Erkannte Akte", confirm: "Bestätigen und Assistent öffnen", chooseFirst: "Die SMS ist noch keiner Akte zugeordnet. Bitte erst die zugehörige Akte prüfen und auswählen.",
    assigned: "SMS und Vorschläge gehören bereits zu dieser Akte. Bei falscher Akte „Zuordnung aufheben“ wählen und neu zuordnen.",
    loadFailed: "Verfügbare Akten konnten nicht gelesen werden", confirmFailed: "Die Zuordnung wurde nicht bestätigt. SMS neu laden und erneut versuchen.",
    review: "Mit dieser Akte neu berechnen", reviewing: "Wird neu berechnet…", reviewFailed: "Neuberechnung fehlgeschlagen", stale: "Aktenangaben wurden geändert. Vor der Registrierung neu berechnen.",
    openCalendar: "Kalendereintrag öffnen",
    autoAssigned: (name: string) => `Anhand des Aktenzeichens „${name}“ zugeordnet`,
    unassign: "Zuordnung aufheben", unassigning: "Wird aufgehoben…", unassignFailed: "Zuordnung konnte nicht aufgehoben werden",
    unassignTitle: "Zuordnung aufheben?", unassignConfirm: "Zuordnung aufheben", unassignRemoves: "Aus dieser Akte entfernt:",
    unassignBody: "Die SMS kehrt in die nicht zugeordneten Nachrichten zurück und kann einer anderen Akte zugeordnet werden. Entwürfe, Zustellungsnachweise und unveränderte automatisch eingetragene Termine, die nur diese SMS erzeugt hat, werden entfernt; Termine, die auch andere SMS nennen, bleiben. In den Kalender übernommene oder behaltene Termine werden nicht gelöscht: zuerst im Kalender entfernen.",
  },
};

function SmsRegisterButton({ client, candidateId, workspaceId, disabled, onRegistered }: {
  client: LegalworkServerClient;
  candidateId: string;
  workspaceId: string;
  disabled?: boolean;
  onRegistered: (candidate: SmsCandidate) => void;
}) {
  const queryClient = useQueryClient();
  const register = useMutation({
    mutationFn: () => registerSms(client, candidateId, workspaceId),
    onSuccess: ({ candidate, calendarItemId }) => {
      onRegistered({ ...candidate, calendarItemId });
      void queryClient.invalidateQueries({ queryKey: p6QueryKey(client) });
      void queryClient.invalidateQueries({ queryKey: ["calendar"] });
    },
  });
  return <div className="space-y-2">
    <Button size="sm" type="button" disabled={disabled || register.isPending} onClick={() => register.mutate()}>
      <CalendarPlus />{p6Text(register.isPending ? "lexorder.p6.sms.registering" : "lexorder.p6.sms.register")}
    </Button>
    {register.isError && <P6Error title={p6Text("lexorder.p6.sms.register_failed")} error={register.error} />}
  </div>;
}

function CaseSelection({ client, message, onAssigned, onConfirm, active }: {
  client: LegalworkServerClient;
  message: SmsMessage;
  onAssigned: (messages: SmsMessage[]) => void;
  onConfirm?: () => (message: SmsMessage) => void;
  active: boolean;
}) {
  const selectId = useId();
  const c = assignmentCopy[currentLocale()];
  const [selected, setSelected] = useState<string | null>(message.match.workspaceId ?? null);
  const [selectOpen, setSelectOpen] = useState(false);
  useEffect(() => { if (!active) setSelectOpen(false); }, [active]);
  const matters = useQuery({
    queryKey: p6QueryKey(client, "sms-matters"),
    queryFn: () => client.listWorkspaces(), retry: false,
  });
  const assign = useMutation({
    mutationFn: async ({ id }: { id: string; confirmed?: (message: SmsMessage) => void }) => {
      const data = await assignSms(client, message.sms.sourceId, id);
      const confirmed = data.messages.find(item => item.sms.sourceId === message.sms.sourceId && item.workspaceId === id);
      if (!confirmed) throw new Error(c.confirmFailed);
      return { data, confirmed };
    },
    onSuccess: ({ data, confirmed }, request) => { onAssigned(data.messages); request.confirmed?.(confirmed); },
  });
  const choices = new Map(message.match.candidates.map(item => [item.workspaceId, item]));
  for (const matter of matters.data?.items ?? []) {
    if (matter.preset === "wiki" || matter.preset === "main-assistant" || choices.has(matter.id)) continue;
    choices.set(matter.id, { workspaceId: matter.id, name: matter.displayName?.trim() || matter.name, caseNumber: "", court: "", exact: false });
  }
  const prospects = [...choices.values()].map(item => ({
    value: item.workspaceId,
    label: [item.name, item.caseNumber, item.court].filter(Boolean).join(" · "),
  }));
  const suggested = message.match.candidates.find(item => item.workspaceId === message.match.workspaceId);
  return <div className="space-y-2">
    {suggested ? <p className="text-sm text-muted-foreground">{c.suggested} · {suggested.name}{suggested.caseNumber ? " · " + suggested.caseNumber : ""}</p> : <p className="text-sm text-muted-foreground">{c.chooseFirst}</p>}
    <Label htmlFor={selectId}>{p6Text("lexorder.p6.sms.choose_case")}</Label>
    <div className="flex flex-wrap gap-2">
      <Select items={prospects} value={selected} onValueChange={setSelected} disabled={assign.isPending}
        open={active && selectOpen} onOpenChange={open => { if (active) setSelectOpen(open); }}>
        <SelectTrigger id={selectId} className="max-w-full"><SelectValue placeholder={p6Text("lexorder.p6.sms.choose_case")} /></SelectTrigger>
        <SelectContent finalFocus={active ? undefined : false}>
          {prospects.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
        </SelectContent>
      </Select>
      <Button size="sm" type="button" disabled={!selected || assign.isPending}
        onClick={() => { if (selected) assign.mutate({ id: selected, confirmed: onConfirm?.() }); }}>
        {assign.isPending ? p6Text("lexorder.p6.sms.assigning") : onConfirm ? c.confirm : p6Text("lexorder.p6.sms.assign")}
      </Button>
    </div>
    {matters.isPending && <P6Loading>{t("common.loading")}</P6Loading>}
    {matters.isError && <P6Error title={c.loadFailed} error={matters.error} retry={() => void matters.refetch()} />}
    {assign.isError && <P6Error title={p6Text("lexorder.p6.sms.assign_failed")} error={assign.error} />}
  </div>;
}

function UnassignButton({ client, message, workspaceId, onAssigned }: {
  client: LegalworkServerClient;
  message: SmsMessage;
  workspaceId: string;
  onAssigned: (messages: SmsMessage[]) => void;
}) {
  const c = assignmentCopy[currentLocale()];
  const [open, setOpen] = useState(false);
  const sourceId = message.sms.sourceId;
  const removed = message.candidates.filter(candidate => candidate.sourceIds.every(id => id === sourceId)).map(candidate => candidate.title);
  const unassign = useMutation({
    mutationFn: () => unassignSms(client, sourceId, workspaceId),
    onSuccess: data => { setOpen(false); onAssigned(data.messages); },
  });
  return <div className="space-y-2">
    <Button type="button" size="sm" variant="outline" onClick={() => { unassign.reset(); setOpen(true); }}>{c.unassign}</Button>
    <ConfirmModal open={open} title={c.unassignTitle} confirmLabel={unassign.isPending ? c.unassigning : c.unassignConfirm}
      cancelLabel={t("common.cancel")} pending={unassign.isPending} onConfirm={() => unassign.mutate()} onCancel={() => setOpen(false)}
      message={<span className="space-y-2">
        <span className="block">{c.unassignBody}</span>
        {removed.length > 0 && <span className="block">{c.unassignRemoves}{removed.join("；")}</span>}
        {unassign.isError && <span role="alert" className="block text-destructive">{c.unassignFailed} · {unassign.error.message}</span>}
      </span>} />
  </div>;
}

function CandidateCard({ client, candidate, smsId, onRegistered, onOpenCalendar }: {
  client: LegalworkServerClient;
  candidate: SmsCandidate;
  smsId: string;
  onRegistered: (candidate: SmsCandidate) => void;
  onOpenCalendar?: OpenCalendar;
}) {
  const c = assignmentCopy[currentLocale()];
  const cache = useQueryClient();
  const day = calendarValueDay(candidate.date);
  const itemId = candidate.calendarItemId;
  const openCalendar = onOpenCalendar && itemId && day ? () => onOpenCalendar({
    workspaceId: candidate.workspaceId, itemId, day, smsId, candidateId: candidate.id,
  }) : undefined;
  const review = useMutation({
    mutationFn: () => reviewSms(client, candidate.id, candidate.workspaceId),
    onSuccess: ({ candidate: updated }) => { onRegistered(updated); void cache.invalidateQueries({ queryKey: p6QueryKey(client) }); },
  });
  return <li data-sms-candidate={candidate.id} tabIndex={-1} className="space-y-2 rounded-[var(--lw-radius-lg)] border border-[var(--lw-border)] bg-[var(--lw-surface)] p-3">
    <div className="flex flex-wrap items-center gap-2">
      <p className="min-w-0 max-w-full break-words font-medium">{candidate.title}</p>
      <Badge variant={candidate.state === "registered" ? "secondary" : "outline"}>
        {p6Text(candidate.state === "registered" ? "lexorder.p6.sms.registered" : "lexorder.p6.draft")}
      </Badge>
    </div>
    <div className="flex flex-wrap gap-x-3 gap-y-1">
      {candidate.date
        ? <time className="tabular-nums" dateTime={candidate.date}>{formatP6Date(candidate.date)}</time>
        : <span className="text-[var(--lw-text-secondary)]">{p6Text("lexorder.p6.pending_date")}</span>}
      {candidate.location && <span className="min-w-0 max-w-full break-words">{candidate.location}</span>}
    </div>
    {candidate.history.length > 0 && <div className="space-y-1 text-[var(--lw-text-secondary)]">
      <p>{p6Text(candidate.kind === "hearing" ? "lexorder.p6.sms.original_time" : "lexorder.p6.sms.previous_dates")}</p>
      <P6Notes notes={candidate.history.map(item => [
        item.date ? formatP6Date(item.date) : p6Text("lexorder.p6.pending_date"), item.location,
      ].filter(Boolean).join(" · "))} />
    </div>}
    <P6Notes notes={candidate.notes} />
    {candidate.reviewRequired && <div className="space-y-2">
      <p role="status" className="text-sm text-muted-foreground">{candidate.reviewReason || c.stale}</p>
      <Button size="sm" variant="outline" disabled={review.isPending} aria-busy={review.isPending} onClick={() => review.mutate()}>{review.isPending ? c.reviewing : c.review}</Button>
      {review.isError && <P6Error title={c.reviewFailed} error={review.error} />}
    </div>}
    <P6Sources basis={candidate.basis} links={candidate.sourceLinks} />
    {candidate.state !== "registered" && <SmsRegisterButton client={client} candidateId={candidate.id}
      workspaceId={candidate.workspaceId} disabled={!candidate.date || candidate.reviewRequired || review.isPending} onRegistered={onRegistered} />}
    {candidate.state === "registered" && openCalendar && <Button type="button" size="sm" variant="outline" onClick={openCalendar}>
      <CalendarDays />{c.openCalendar}
    </Button>}
  </li>;
}

function SmsMessageCard({ client, message, currentWorkspaceId, onAssigned, onRegistered, onAskAssistant, onOpenCalendar, visible }: {
  client: LegalworkServerClient;
  message: SmsMessage;
  currentWorkspaceId?: string;
  onAssigned: (messages: SmsMessage[]) => void;
  onRegistered: (candidate: SmsCandidate) => void;
  onAskAssistant?: RequestAssistant;
  onOpenCalendar?: OpenCalendar;
  visible: boolean;
}) {
  const { sms } = message;
  const c = assignmentCopy[currentLocale()];
  const [assistantOpen, setAssistantOpen] = useState(false);
  const assistantGeneration = useRef(0);
  const visibility = useRef(visible);
  visibility.current = visible;
  useEffect(() => {
    if (!visible) assistantGeneration.current++;
    return () => { assistantGeneration.current++; };
  }, [visible]);
  const changeAssistantOpen = (open: boolean) => { assistantGeneration.current++; setAssistantOpen(open); };
  const openAssistant = (confirmed: SmsMessage) => {
    if (!confirmed.workspaceId || !visibility.current) return;
    onAskAssistant?.({ sourceId: confirmed.sms.sourceId, rawText: confirmed.sms.rawText, workspaceId: confirmed.workspaceId });
  };
  const cases = sms.caseNumbers.length ? sms.caseNumbers.join("、") : sms.caseNumber;
  const blocks = [
    { label: p6Text("lexorder.p6.sms.case_number"), value: cases },
    { label: p6Text("lexorder.p6.sms.court"), value: sms.court },
    { label: p6Text("lexorder.p6.sms.hearing_time"), value: sms.hearing?.startsAt && formatP6Date(sms.hearing.startsAt) },
    { label: p6Text("lexorder.p6.sms.original_time"), value: sms.hearing?.previousStartsAt && formatP6Date(sms.hearing.previousStartsAt) },
    { label: p6Text("lexorder.p6.sms.hearing_location"), value: sms.hearing?.location },
    { label: p6Text("lexorder.p6.sms.documents"), value: sms.documentNames.join("、") },
    { label: p6Text("lexorder.p6.sms.pickup_code"), value: sms.delivery?.pickupCode },
    { label: p6Text("lexorder.p6.service.service_date"), value: sms.delivery?.servedOn },
    { label: p6Text("lexorder.p6.service.signed_date"), value: sms.delivery?.signedOn },
  ].filter(field => field.value);
  const title = sms.hearing?.isRescheduled ? p6Text("lexorder.p6.sms.rescheduled") : p6Text(`lexorder.p6.sms.${sms.kind}`);
  const platform = platformLabels[sms.platform] || sms.sender || p6Text("lexorder.p6.sms.unidentified");
  const assignedCase = message.match.candidates.find(item => item.workspaceId === message.workspaceId);
  return <Card variant="outline" size="sm">
    <CardHeader>
      <div className="flex flex-wrap items-center gap-2">
        <CardTitle role="heading" aria-level={3}>{title}</CardTitle>
        <Badge variant="outline">{platform}</Badge>
        {sms.needsAssistant && <Badge variant="secondary">{p6Text("lexorder.p6.sms.assistant")}</Badge>}
      </div>
    </CardHeader>
    <CardContent className="space-y-3">
      {blocks.length > 0 && <dl className="grid gap-2 sm:grid-cols-2">
        {blocks.map(field => <div key={field.label} className="min-w-0">
          <dt className="text-xs text-[var(--lw-text-secondary)]">{field.label}</dt>
          <dd className="break-words">{field.value}</dd>
        </div>)}
      </dl>}
      {sms.delivery?.url && <P6SourceLink url={sms.delivery.url} label={p6Text("lexorder.p6.sms.delivery_link")} />}
      <P6Notes notes={[...message.match.notes, ...sms.notes, ...message.notes]} />
      {message.workspaceId
        ? <div className="space-y-2">
          <p className="break-words text-[var(--lw-text-secondary)]">
            {assignedCase?.exact ? c.autoAssigned(assignedCase.name) : <>{p6Text("lexorder.p6.sms.chosen_case")}{assignedCase?.name ? " · " + assignedCase.name : ""}</>}
          </p>
          <UnassignButton client={client} message={message} workspaceId={message.workspaceId} onAssigned={onAssigned} />
        </div>
        : <CaseSelection client={client} message={message} onAssigned={onAssigned} active={visible} />}
      {message.candidates.length > 0 && <ul className="space-y-2">
        {message.candidates.map(candidate => <CandidateCard client={client} candidate={candidate} smsId={sms.sourceId} key={candidate.id} onRegistered={onRegistered} onOpenCalendar={onOpenCalendar} />)}
      </ul>}
      <P6Sources basis={sms.basis} links={sms.sourceLinks} />
      <details className="space-y-2">
        <summary className="cursor-pointer text-[var(--lw-text-secondary)]">{p6Text("lexorder.p6.sms.raw")}</summary>
        <p className="whitespace-pre-wrap break-all rounded-[var(--lw-radius-lg)] bg-[var(--lw-sunken)] p-3">{sms.rawText}</p>
      </details>
      {sms.needsAssistant && onAskAssistant && (message.workspaceId && message.workspaceId === currentWorkspaceId
        ? <Button type="button" size="sm" variant="outline" onClick={() => openAssistant(message)}>{p6Text("lexorder.p6.sms.open_assistant")}</Button>
        : <Dialog open={visible && assistantOpen} onOpenChange={open => { if (visible) changeAssistantOpen(open); }}>
          <DialogTrigger render={<Button type="button" size="sm" variant="outline">{p6Text("lexorder.p6.sms.open_assistant")}</Button>} />
          <DialogContent keepMounted={assistantOpen} finalFocus={visible ? undefined : false} className="max-h-[calc(100dvh-3rem)] overflow-y-auto sm:max-w-lg">
            <DialogHeader><DialogTitle>{c.title}</DialogTitle><DialogDescription>{c.description}</DialogDescription></DialogHeader>
            {message.workspaceId ? <div className="space-y-3">
              <p className="font-medium">{p6Text("lexorder.p6.sms.chosen_case")} · {assignedCase?.name ?? message.workspaceId}</p>
              <p className="text-sm text-muted-foreground">{c.assigned}</p>
              <Button onClick={() => { changeAssistantOpen(false); openAssistant(message); }}>{c.confirm}</Button>
            </div> : <CaseSelection client={client} message={message} onAssigned={onAssigned} active={visible} onConfirm={() => {
              const generation = assistantGeneration.current;
              return confirmed => {
                if (!visibility.current || generation !== assistantGeneration.current) return;
                changeAssistantOpen(false); openAssistant(confirmed);
              };
            }} />}
            <DialogFooter><Button variant="outline" onClick={() => changeAssistantOpen(false)}>{t("common.cancel")}</Button></DialogFooter>
          </DialogContent>
        </Dialog>)}
    </CardContent>
  </Card>;
}

function uniqueCandidates(messages: SmsMessage[]) {
  const used = new Set<string>();
  return messages.map(message => ({
    ...message,
    candidates: message.candidates.filter(candidate => {
      if (used.has(candidate.dedupeKey)) return false;
      used.add(candidate.dedupeKey);
      return true;
    }),
  }));
}

function smsFocusTarget(container: HTMLElement | null, smsId?: string, candidateId?: string) {
  if (!smsId && !candidateId) return null;
  const target = Array.from(container?.querySelectorAll<HTMLElement>("[data-sms-record], [data-sms-candidate]") ?? [])
    .find(element => candidateId ? element.dataset.smsCandidate === candidateId : element.dataset.smsRecord === smsId);
  const history = target?.closest("details");
  if (history) history.open = true;
  target?.scrollIntoView({ block: "nearest" });
  return target;
}

export function SmsInbox({ client, workspaceId, onAskAssistant, onOpenCalendar, initialSmsId, initialCandidateId, initialText, visible = true }: SmsInboxProps & { visible?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const [text, setText] = useState(initialText ?? "");
  const [active, setActive] = useState<SmsMessage[]>([]);
  const inbox = useQuery({
    queryKey: p6QueryKey(client, "sms", workspaceId ?? "all"),
    queryFn: ({ signal }) => getSmsInbox(client, workspaceId, signal),
    enabled: visible,
    retry: false,
  });
  // A saved SMS can add a hearing to the calendar and new dates to "待核对".
  const refresh = () => { void queryClient.invalidateQueries({ queryKey: p6QueryKey(client) }); void queryClient.invalidateQueries({ queryKey: ["calendar"] }); };
  const parse = useMutation({
    mutationFn: (raw: string) => parseSms(client, raw, workspaceId),
    onSuccess: (data, submittedText) => {
      setActive(data.messages);
      setText(current => current === submittedText ? "" : current);
      refresh();
    },
  });
  const activeIds = new Set(active.map(message => message.sms.sourceId));
  const history = (inbox.data?.messages ?? []).filter(message => !activeIds.has(message.sms.sourceId));
  const withUniqueCandidates = uniqueCandidates([...active, ...history]);
  const onAssigned = (messages: SmsMessage[]) => {
    const changed = new Map(messages.map(message => [message.sms.sourceId, message]));
    setActive(current => current.map(message => changed.get(message.sms.sourceId) ?? message));
    void queryClient.invalidateQueries({ queryKey: ["calendar"] });
    queryClient.setQueryData<{ messages: SmsMessage[] }>(p6QueryKey(client, "sms", workspaceId ?? "all"), current =>
      current && { messages: current.messages.map(message => changed.get(message.sms.sourceId) ?? message) }
    );
    refresh();
  };
  const onRegistered = (candidate: SmsCandidate) => {
    const update = (message: SmsMessage) => ({
      ...message, candidates: message.candidates.map(item => item.id === candidate.id ? candidate : item),
    });
    setActive(current => current.map(update));
    queryClient.setQueryData<{ messages: SmsMessage[] }>(p6QueryKey(client, "sms", workspaceId ?? "all"), current =>
      current && { messages: current.messages.map(update) });
  };
  useEffect(() => {
    if (!visible || !inbox.data || (!initialSmsId && !initialCandidateId)) return;
    smsFocusTarget(root.current, initialSmsId, initialCandidateId)?.focus({ preventScroll: true });
  }, [visible, inbox.data, initialSmsId, initialCandidateId]);
  const renderMessage = (message: SmsMessage, index: number) => <div key={message.sms.sourceId} {...surfaceMotionItem(index)} data-sms-record={message.sms.sourceId} tabIndex={-1}>
    <SmsMessageCard client={client} message={message} currentWorkspaceId={workspaceId}
      onAssigned={onAssigned} onRegistered={onRegistered} onAskAssistant={onAskAssistant} onOpenCalendar={onOpenCalendar} visible={visible} />
  </div>;
  return <div ref={root} className="space-y-4">
    <form className="space-y-3" onSubmit={event => {
      event.preventDefault();
      if (text.trim() && !parse.isPending) parse.mutate(text);
    }}>
      <Label className="grid gap-2">{p6Text("lexorder.p6.sms.field")}
        <Textarea className="min-h-32" value={text} onChange={event => setText(event.currentTarget.value)}
          disabled={parse.isPending} maxLength={64_000} required />
      </Label>
      <Button type="submit" disabled={!text.trim() || parse.isPending}>
        {p6Text(parse.isPending ? "lexorder.p6.sms.parsing" : "lexorder.p6.sms.parse")}
      </Button>
      {parse.isError && <P6Error title={p6Text("lexorder.p6.sms.parse_failed")} error={parse.error} />}
    </form>
    {active.length > 0 && <section {...surfaceMotionGroup} className="space-y-2">
      <h2 className="font-heading text-base font-medium">{p6Text("lexorder.p6.sms.results")}</h2>
      {withUniqueCandidates.slice(0, active.length).map(renderMessage)}
    </section>}
    <details {...surfaceMotionGroup} className="space-y-2">
      <summary className="cursor-pointer font-medium">{p6Text("lexorder.p6.sms.inbox")}</summary>
      {inbox.isPending && <P6Loading>{p6Text("lexorder.p6.sms.inbox_loading")}</P6Loading>}
      {inbox.isError && <P6Error title={p6Text("lexorder.p6.sms.inbox_failed")} error={inbox.error} retry={() => void inbox.refetch()} />}
      {inbox.isSuccess && (!history.length
        ? <p className="text-sm text-[var(--lw-text-secondary)]">{p6Text("lexorder.p6.sms.empty")}</p>
        : withUniqueCandidates.slice(active.length).map(renderMessage))}
    </details>
  </div>;
}

export function SmsWorkspaceContent({ client, workspaceId, onAskAssistant, onOpenCalendar, initialSmsId, initialCandidateId, initialText, showServiceRecords, showSms = true, children, active = true }: SmsInboxProps & { active?: boolean; showServiceRecords?: boolean;
  /** False where the matter's region has no court SMS: the workspace then opens on the deadlines. */
  showSms?: boolean; children?: (active: boolean, manualRequest: number) => ReactNode }) {
  const [chosenTab, setTab] = useState("sms");
  const tab = showSms || chosenTab !== "sms" || !children ? chosenTab : "deadlines";
  const [seen, setVisited] = useState<string[]>(["sms"]);
  const visited = seen.includes(tab) ? seen : [...seen, tab];
  const [manualRequest, setManualRequest] = useState(0);
  useEffect(() => { if (initialSmsId || initialCandidateId) setTab("sms"); }, [initialSmsId, initialCandidateId]);
  const openCalculator = () => {
    setTab("deadlines"); setVisited(current => current.includes("deadlines") ? current : [...current, "deadlines"]);
    setManualRequest(count => count + 1);
  };
  const calculatorRequested = useManualDeadlineRequest(state => state.pending);
  useEffect(() => {
    if (!calculatorRequested || !active || !children) return;
    useManualDeadlineRequest.setState({ pending: false }); openCalculator();
  }, [calculatorRequested, active]);
  return <section aria-label={p6Text("lexorder.p6.sms.title")} className="min-w-0 space-y-4">
    <Tabs value={tab} onValueChange={value => {
      if (typeof value !== "string") return;
      setTab(value); setVisited(current => current.includes(value) ? current : [...current, value]);
    }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TabsList className="max-w-full flex-wrap group-data-horizontal/tabs:h-auto" aria-label={t("lexorder.sms.tabs")}>
          {showSms && <TabsTrigger value="sms">{t("lexorder.sms.tab_sms")}</TabsTrigger>}
          {showServiceRecords && workspaceId && <TabsTrigger value="service">{t("lexorder.sms.tab_services")}</TabsTrigger>}
          {children && <TabsTrigger value="deadlines">{t("lexorder.sms.tab_deadlines")}</TabsTrigger>}
        </TabsList>
        {children && <Button type="button" variant="outline" size="sm" onClick={openCalculator}><Calculator aria-hidden />{t("lexorder.deadline.manual_calculate")}</Button>}
      </div>
      {showSms && <TabsContent value="sms" keepMounted>
        <SmsInbox key={JSON.stringify([client.baseUrl, client.credentialScope, workspaceId])}
          client={client} workspaceId={workspaceId} visible={active && tab === "sms"}
          initialSmsId={initialSmsId} initialCandidateId={initialCandidateId} initialText={initialText}
          onOpenCalendar={onOpenCalendar} onAskAssistant={onAskAssistant} />
      </TabsContent>}
      {showServiceRecords && workspaceId && <TabsContent value="service" keepMounted className="space-y-3">
        {visited.includes("service") && <><p className="text-sm text-muted-foreground">{t("lexorder.sms.service_hint")}</p>
          <ServiceRecordsPanel client={client} workspaceId={workspaceId} active={active && tab === "service"} /></>}
      </TabsContent>}
      {children && <TabsContent value="deadlines" keepMounted>{visited.includes("deadlines") && children(active && tab === "deadlines", manualRequest)}</TabsContent>}
    </Tabs>
  </section>;
}
