import { useId, useRef, useState } from "react";
import { ArrowUpRight, FolderOpen, Bell, CalendarDays, ChevronDown, ChevronRight, ListFilter, Circle, CircleCheck, ExternalLink, Gavel, Loader2, MessageSquarePlus, Timer, Trash2 } from "lucide-react";
import type { CalendarItem } from "@legalwork/types/calendar";
import type { BackOfficeLinkChanges, LegalworkServerClient } from "@/app/lib/legalwork-server";
import { useNavigate } from "react-router-dom";
import { workspaceProjectRoute } from "../../shell/workspace-routes";
import { NativeRecordLinks } from "../back-office/native-record-links";
import { DeadlineLinks } from "./deadline-links";
import type { CalendarSource } from "./calendar-queries";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ItemDetailLabel, ItemDescriptionInput, ItemDialogContent, ItemTitleInput } from "@/react-app/design-system/item-detail";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/sonner";
import { t } from "@/i18n";
import { AssigneeMark } from "../tasks/task-glyphs";
import { DueDateChip, PropertyChip } from "../tasks/task-property-chip";
import { taskMemberOptions } from "../tasks/task-format";
import { useTaskMembers } from "../tasks/tasks-queries";
import { calendarError, calendarKindLabel, formatCalendarDay, HEARING_SOURCE, isHearing } from "./calendar-format";
import { useJurisdictionProfile } from "@/lexorder/jurisdiction-profile-client";
import { viewerTimeZone, zoneDiffers, zoneName } from "@/lexorder/zone-time";
import { useWorkspace } from "../../shell/workspace-provider";
import { startCalendarSession } from "./start-calendar-session";
import { CalendarItemSync } from "@/lexorder/notify/calendar-item-sync";

const UNASSIGNED = "__unassigned__";

export function CalculationDetails({ item }: { item: CalendarItem }) {
  if (item.provenance.kind !== "calculated") return null;
  const calculation = item.provenance.calculation;
  return <Collapsible className="rounded-xl border border-border/60">
    <CollapsibleTrigger render={<Button type="button" variant="ghost" className="h-10 w-full justify-start gap-2 px-3 text-xs font-normal" />}>
      <ChevronRight className="size-3.5 transition-transform in-aria-expanded:rotate-90" />{t("calendar.calculation")}
    </CollapsibleTrigger>
    <CollapsibleContent className="space-y-3 border-t border-border/60 px-4 py-3 text-xs leading-relaxed">
      <p className="font-medium">{formatCalendarDay(calculation.deadlineDay, { dateStyle: "long" })} · {calculation.timeZone}</p>
      <ol className="list-decimal space-y-2 pl-4">{calculation.trace.map((line, index) => <li key={index}>{line}</li>)}</ol>
      <div className="space-y-1">{calculation.sources.map(url => <a key={url} className="flex items-center gap-1.5 break-all text-muted-foreground underline underline-offset-4 hover:text-foreground" href={url} target="_blank" rel="noreferrer"><ExternalLink className="size-3 shrink-0" />{url}</a>)}</div>
    </CollapsibleContent>
  </Collapsible>;
}

export function DeadlineDialog(props: { client: LegalworkServerClient; workspaceId: string; projectId: string; projectName: string; projects?: CalendarSource[]; item: CalendarItem | null; day: string; onClose: () => void; onSaved: () => void }) {
  const [item, setItem] = useState(props.item);
  const navigate = useNavigate();
  const sessionContext = useWorkspace();
  const [starting, setStarting] = useState(false);
  const startingRef = useRef(false);
  const [newId] = useState(() => crypto.randomUUID());
  const [links, setLinks] = useState<BackOfficeLinkChanges>();
  const [project, setProject] = useState<CalendarSource>({ id: props.projectId, name: props.projectName, workspaceId: props.workspaceId, client: props.client });
  const { client, workspaceId } = project;
  const [attachmentPaths, setAttachmentPaths] = useState(item?.attachmentPaths ?? []), [sessionIds, setSessionIds] = useState(item?.sessionIds ?? []);
  const [uploading, setUploading] = useState(false);
  const ids = { title: useId(), description: useId(), source: useId(), timeZone: useId(), reason: useId(), reviewed: useId() };
  const [title, setTitle] = useState(item?.title ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [day, setDay] = useState(item?.start?.slice(0, 10) ?? props.day);
  const advanced = Boolean(item && (!(item.start?.length === 10 || (item.start?.length === 19 && !item.end)) || /(?:RRULE|RDATE)[;:]/i.test(item.ical)));
  // Lexorder: a time of day is kept as the entry's own wall clock (YYYY-MM-DDTHH:MM:SS in its time zone).
  // Other timed values (a court SMS hearing with +08:00, a series) show that clock but are not rewritten here.
  const [time, setTime] = useState(!item?.start || item.start.length === 10 ? "" : item.start.length === 19 ? item.start.slice(11, 16)
    : new Intl.DateTimeFormat("en-GB", { timeZone: item.timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(item.start)));
  const start = advanced && item?.start ? item.start : time ? `${day}T${time}:00` : day;
  const originalSource = item?.provenance.kind === "manual" ? item.provenance.source : "";
  // Lexorder: 开庭 / 期限 / 其他. A hearing is an event whose source carries a hidden marker; court SMS entries keep theirs.
  const smsSource = originalSource.startsWith("court-sms:");
  const [category, setCategory] = useState(!item || item.kind === "deadline" ? "deadline" : isHearing(item) ? "hearing" : "other");
  const kind = category === "deadline" ? "deadline" : "event";
  const [source, setSource] = useState(originalSource.startsWith(HEARING_SOURCE) ? originalSource.slice(HEARING_SOURCE.length) : originalSource), [reason, setReason] = useState("");
  const storedSource = category === "hearing" && !smsSource ? HEARING_SOURCE + source : source;
  // Lexorder: new entries follow the matter's court zone (北京时间 for mainland matters) until the lawyer types another.
  const profile = useJurisdictionProfile(project.client, { workspaceId: project.workspaceId });
  const [typedTimeZone, setTimeZone] = useState(item?.timeZone);
  const timeZone = typedTimeZone ?? profile.data?.timeZone ?? viewerTimeZone();
  const [saving, setSaving] = useState(false), [deleting, setDeleting] = useState(false);
  const [revision, setRevision] = useState(item?.revision ?? 0);
  const [status, setStatus] = useState(item?.status ?? "active"), [verified, setVerified] = useState(item?.verified ?? false);
  // Lexorder: a calculated deadline carries several reminders (7, 3 and 1 day); each one is shown and changed on its own.
  const originalReminders = item ? item.reminders.map(String) : ["1440"];
  const [reminderList, setReminderList] = useState(originalReminders), [assignee, setAssignee] = useState(item?.assigneeUserId ?? UNASSIGNED);
  const members = useTaskMembers({ client, workspaceId });
  const assigneeItems = [{ value: UNASSIGNED, label: t("calendar.unassigned"), primary: t("calendar.unassigned"), detail: undefined }, ...taskMemberOptions(members.data ?? [])];
  if (assignee !== UNASSIGNED && !assigneeItems.some(option => option.value === assignee)) {
    assigneeItems.push({ value: assignee, label: t("calendar.assigned_member"), primary: t("calendar.assigned_member"), detail: undefined });
  }
  const dateChanged = Boolean(item && (start !== item.start || timeZone !== item.timeZone));
  const needsReason = item?.provenance.kind === "calculated" && dateChanged;
  const [syncing, setSyncing] = useState(false);
  const busy = saving || deleting || uploading || starting || syncing;
  const unsavedChanges = Boolean(item && (title.trim() !== item.title || description !== item.description || dateChanged
    || status !== item.status || verified !== item.verified || reminderList.join() !== originalReminders.join()
    || (assignee === UNASSIGNED ? null : assignee) !== item.assigneeUserId
    || storedSource !== originalSource || kind !== item.kind || links !== undefined
    || JSON.stringify(attachmentPaths) !== JSON.stringify(item.attachmentPaths)
    || JSON.stringify(sessionIds) !== JSON.stringify(item.sessionIds)));
  const reminderItems = [
    { value: "none", label: t("calendar.reminder_none") }, { value: "0", label: t("calendar.at_start") },
    { value: "60", label: t("calendar.reminder_hour") }, { value: "1440", label: t("calendar.reminder_day") }, { value: "10080", label: t("calendar.reminder_week") },
  ];
  for (const value of originalReminders) {
    if (reminderItems.some(option => option.value === value)) continue;
    const minutes = Number(value);
    reminderItems.push({ value, label: minutes % 1440 ? t("calendar.minutes_before", { count: minutes }) : t("calendar.days_before", { count: minutes / 1440 }) });
  }
  const statusItems = [{ value: "active", label: t("calendar.active") }, { value: "completed", label: t("calendar.completed") }];
  if (item?.status === "cancelled") statusItems.push({ value: "cancelled", label: t("calendar.cancelled") });
  const save = async (close = true) => {
    if (busy || !title.trim() || !day || (needsReason && !reason.trim())) return;
    setSaving(true);
    try {
      const reminders = [...new Set(reminderList.map(Number))];
      const owner = assignee === UNASSIGNED ? null : assignee;
      const body = item ? { backOfficeLinks: links, revision,
        ...(title.trim() !== item.title ? { title: title.trim() } : {}), ...(description !== item.description ? { description } : {}),
        ...(status !== item.status ? { status } : {}), ...(verified !== item.verified ? { verified } : {}),
        ...(owner !== item.assigneeUserId ? { assigneeUserId: owner } : {}),
        ...(JSON.stringify(attachmentPaths) !== JSON.stringify(item.attachmentPaths) ? { attachmentPaths } : {}),
        ...(JSON.stringify(sessionIds) !== JSON.stringify(item.sessionIds) ? { sessionIds } : {}),
        ...(start !== item.start ? { start, end: null } : {}), ...(timeZone !== item.timeZone ? { timeZone } : {}),
        ...(needsReason ? { reason: reason.trim() } : {}), ...(kind !== item.kind ? { kind } : {}),
        ...(item.provenance.kind === "manual" && storedSource !== originalSource ? { source: storedSource } : {}),
        ...(reminderList.join() !== originalReminders.join() ? { reminders } : {}) }
        : { id: newId, backOfficeLinks: links, attachmentPaths, sessionIds, title: title.trim(), description, start, timeZone, kind, source: storedSource, assigneeUserId: owner, reminders };
      const result = await client.calendarWrite(workspaceId, item ? `/${item.id}` : "", body, item ? "PATCH" : "POST");
      if (result.item) { setRevision(result.item.revision); setLinks(undefined); if (item) setItem(result.item); }
      if (close) { toast.success(t(item ? "calendar.saved" : "calendar.created")); props.onSaved(); }
      return result.item;
    } catch (error) { toast.error(calendarError(error)); } finally { setSaving(false); }
  };
  const startSession = async () => {
    if (!item || busy || startingRef.current) return;
    const workspace = sessionContext.workspaces.find(value => value.id === project.id);
    if (!workspace) { toast.error(t("tasks.linked_project_unavailable")); return; }
    startingRef.current = true;
    const saved = await save(false);
    if (!saved) { startingRef.current = false; return; }
    setStarting(true);
    try {
      const sessionId = await startCalendarSession({ item: saved, client, workspaceId, workspace, baseUrl: sessionContext.baseUrl, token: sessionContext.token });
      props.onSaved();
      sessionContext.onOpenSession(project.id, sessionId);
    } catch (error) { toast.error(calendarError(error)); }
    finally { startingRef.current = false; setStarting(false); }
  };
  const remove = async () => {
    if (!item || busy) return;
    setDeleting(true);
    try {
      await client.calendarWrite(workspaceId, `/${item.id}/delete`, { revision });
      toast.success(t("calendar.deleted")); props.onSaved();
    } catch (error) { toast.error(calendarError(error)); } finally { setDeleting(false); }
  };
  return <Dialog open onOpenChange={open => { if (!open && !busy) props.onClose(); }}>
    <ItemDialogContent>
      <form className="flex min-h-0 flex-col" onSubmit={event => { event.preventDefault(); void save(); }}>
        <DialogHeader className="flex-row items-center justify-between shrink-0 border-b border-border/60 px-6 py-3.5 pe-14">
          <DialogTitle><ItemDetailLabel icon={item && item.kind !== "deadline" ? <CalendarDays /> : <Timer />}>{item ? calendarKindLabel(item.kind) : t("calendar.add")}</ItemDetailLabel></DialogTitle>
          <DialogDescription className="sr-only">{t("calendar.manual_hint")}</DialogDescription>
          {item && <Button type="button" size="sm" variant="outline" disabled={busy || !title.trim() || !day || (needsReason && !reason.trim())} onClick={() => void startSession()}>
            {starting ? <Loader2 className="animate-spin" /> : <MessageSquarePlus />}{t("tasks.start_session")}
          </Button>}
        </DialogHeader>
        <fieldset disabled={busy} className="min-h-0 min-w-0 space-y-5 overflow-y-auto px-5 py-6 sm:px-8">
          <div className="space-y-4">
            <ItemTitleInput id={ids.title} aria-label={t("calendar.name")} autoFocus required maxLength={1000} placeholder={t("calendar.title_placeholder")} value={title} onChange={event => setTitle(event.target.value)} />
            <ItemDescriptionInput id={ids.description} aria-label={t("tasks.field_description")} rows={2} maxLength={20000} placeholder={t("calendar.description_placeholder")} value={description} onChange={event => setDescription(event.target.value)} />
          </div>
          <div className="flex flex-wrap items-center gap-2 [&>[data-slot=select-trigger]]:max-w-72">
            {item && <PropertyChip label={t("calendar.status")} value={status} disabled={busy} items={statusItems.map(option => ({ ...option, leading: option.value === "completed" ? <CircleCheck className="size-3.5 text-green-11" /> : <Circle className="size-3.5 text-muted-foreground" /> }))}
              onChange={value => { if (value === "active" || value === "completed" || value === "cancelled") setStatus(value); }} />}
            {(!item || (item.provenance.kind === "manual" && !smsSource && (item.kind === "deadline" || item.kind === "event"))) && <PropertyChip label={t("calendar.type")} value={category} disabled={busy}
              items={[{ value: "hearing", label: t("calendar.entry_hearing"), leading: <Gavel className="size-3.5 text-muted-foreground" /> },
                { value: "deadline", label: t("calendar.entry_deadline"), leading: <Timer className="size-3.5 text-muted-foreground" /> },
                { value: "other", label: t("calendar.entry_other"), leading: <CalendarDays className="size-3.5 text-muted-foreground" /> }]} onChange={setCategory} />}
            <DueDateChip value={day} disabled={advanced || busy} onChange={value => setDay(value ?? "")} />
            <Input type="time" aria-label={t("calendar.time_of_day")} title={t("calendar.time_of_day")} className="h-8 w-28 text-xs" disabled={advanced || busy} value={time} onChange={event => setTime(event.target.value)} />
            {time && zoneDiffers(timeZone) && <span className="text-xs text-muted-foreground">{zoneName(timeZone)}</span>}
            {(reminderList.length ? reminderList : ["none"]).map((value, index) => <PropertyChip key={index} label={t("calendar.reminder")} value={value} disabled={busy}
              items={reminderItems.map(option => ({ ...option, leading: <Bell className="size-3.5 text-muted-foreground" /> }))}
              onChange={next => setReminderList(current => next === "none" ? current.filter((_, at) => at !== index)
                : current.length ? current.map((kept, at) => at === index ? next : kept) : [next])} />)}
            {Boolean(members.data?.length || item?.assigneeUserId) && <PropertyChip label={t("calendar.assignee")} value={assignee} disabled={busy}
              items={assigneeItems.map(option => ({ ...option, leading: <AssigneeMark name={option.value === UNASSIGNED ? null : option.primary} /> }))} onChange={setAssignee} />}

            {!item && props.projects?.length ? <PropertyChip label={t("calendar.project")} value={project.id} disabled={busy}
              items={props.projects.map(value => ({ value: value.id, label: value.name, leading: <FolderOpen className="size-3.5" /> }))}
              onChange={value => { const next = props.projects?.find(entry => entry.id === value); if (next) { if (next.client.baseUrl !== client.baseUrl) setLinks(undefined); setProject(next); setAttachmentPaths([]); setSessionIds([]); setAssignee(UNASSIGNED); } }} />
            : <Button type="button" variant="outline" size="sm" className="h-8 max-w-full gap-2 px-2.5 text-xs" title={project.name} disabled={busy} onClick={() => { props.onClose(); navigate(workspaceProjectRoute(project.id)); }}><FolderOpen className="size-3.5 shrink-0 text-muted-foreground" /><span className="truncate">{project.name}</span><ArrowUpRight className="size-3 shrink-0 text-muted-foreground" /></Button>}
          </div>
          {(!item || item.kind === "deadline") && <NativeRecordLinks client={client} kind="deadline" workspace={workspaceId} sourceId={item?.id} disabled={busy} draft={links} onDraftChange={setLinks} />}
          {advanced && <p className="text-xs leading-5 text-muted-foreground">{t("calendar.advanced_hint")}</p>}
          <div className="border-t border-border/60 pt-4">
            <DeadlineLinks key={project.id} client={client} workspaceId={workspaceId} projectId={project.id} attachmentPaths={attachmentPaths} sessionIds={sessionIds} disabled={saving || deleting}
              onAttachments={setAttachmentPaths} onSessions={setSessionIds} onBusy={setUploading} onClose={props.onClose} />
          </div>
          <Collapsible className="border-t border-border/60">
            <CollapsibleTrigger render={<Button type="button" variant="ghost" className="h-12 w-full justify-start gap-3 px-0 text-xs font-medium" />}><ListFilter className="size-4 text-muted-foreground" />{t("tasks.details")}<ChevronDown className="ms-auto size-4 text-muted-foreground transition-transform in-aria-expanded:rotate-180" /></CollapsibleTrigger>
            <CollapsibleContent className="space-y-3 pb-1 pt-3">
              {(!item || item.provenance.kind === "manual") && <div className="flex flex-col gap-1.5"><Label htmlFor={ids.source}>{t("calendar.source")}</Label><Input id={ids.source} maxLength={4000} placeholder={t("calendar.source_placeholder")} value={source} onChange={event => setSource(event.target.value)} /></div>}
              <div className="flex flex-col gap-1.5"><Label htmlFor={ids.timeZone}>{t("calendar.timezone")}</Label><Input id={ids.timeZone} required disabled={advanced} value={timeZone} onChange={event => setTimeZone(event.target.value)} /></div>
            </CollapsibleContent>
          </Collapsible>
          {needsReason && <div className="flex flex-col gap-1.5"><Label htmlFor={ids.reason}>{t("calendar.override_reason")}</Label><Textarea id={ids.reason} required maxLength={4000} rows={2} value={reason} onChange={event => setReason(event.target.value)} /></div>}
          {item && item.provenance.kind !== "manual" && <div className="flex items-center gap-2"><Checkbox id={ids.reviewed} checked={verified} onCheckedChange={setVerified} /><Label htmlFor={ids.reviewed} className="text-xs">{t("calendar.verified")}</Label></div>}
          {item && <CalculationDetails item={item} />}
          {item && (item.kind === "deadline" || item.kind === "event") && <CalendarItemSync client={client} workspaceId={workspaceId}
            item={item} disabled={busy || unsavedChanges} unsavedChanges={unsavedChanges} onBusyChange={setSyncing} />}
        </fieldset>
        <DialogFooter className="m-0 shrink-0 border-border/60 bg-muted/20 px-6 py-3.5">
          {item && <Button type="button" variant="ghost" className="sm:mr-auto" disabled={busy} onClick={() => void remove()}>{deleting ? <Loader2 className="animate-spin" /> : <Trash2 />}{t("calendar.delete")}</Button>}
          <Button type="button" variant="ghost" disabled={busy} onClick={props.onClose}>{t("common.cancel")}</Button>
          <Button type="submit" disabled={busy || !title.trim() || !day || (needsReason && !reason.trim())} aria-busy={saving}>{saving && <Loader2 className="animate-spin" />}{t(item ? "calendar.save" : "calendar.add")}</Button>
        </DialogFooter>
      </form>
    </ItemDialogContent>
  </Dialog>;
}
