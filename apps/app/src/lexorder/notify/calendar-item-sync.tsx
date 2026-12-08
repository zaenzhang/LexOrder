import { lazy, Suspense, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { CalendarItem } from "@legalwork/types/calendar";
import type { AppItemSyncInput, AppMatterSyncResult, AppOperationInput, AppSyncItemResult } from "@legalwork/types/lexorder-im-apps";
import type { NotifyPlatform } from "@legalwork/types/lexorder-notify";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ServiceBrandIcon } from "@/react-app/design-system/service-brand-icon";
import { getNotifyAppsSettings, notifyAppsRequestError, notifyAppsSettingsKey, resolveNotifyAppSync, syncNotifyAppItem } from "./apps-client";
import { SyncResultRow } from "./apps-section-fixui3a";
import { calendarSyncCopy } from "./calendar-sync-copy";
import { SingleMatterSyncDialog } from "./single-sync-dialog";

const NotifyAppsSection = lazy(() => import("./apps-section").then(module => ({ default: module.NotifyAppsSection })));
const platforms: NotifyPlatform[] = ["feishu", "dingtalk", "wecom"];
const names = { feishu: "飞书 / Feishu", dingtalk: "钉钉 / DingTalk", wecom: "企业微信 / WeCom" };
type Receipt = { input: AppOperationInput; result: AppMatterSyncResult };
type Props = { client: LegalworkServerClient; workspaceId: string; item: CalendarItem; disabled: boolean; unsavedChanges?: boolean; onBusyChange: (busy: boolean) => void };

function ItemSync({ client, workspaceId, item, disabled, unsavedChanges, onBusyChange }: Props) {
  const copy = calendarSyncCopy();
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [platform, setPlatform] = useState<NotifyPlatform>("feishu");
  const [configuring, setConfiguring] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const [error, setError] = useState("");
  const query = useQuery({ queryKey: notifyAppsSettingsKey(client), enabled: open && client.canApprove,
    queryFn: ({ signal }) => getNotifyAppsSettings(client, signal) });
  const receiptKey = ["lexorder-calendar-sync-receipt", client.baseUrl, client.credentialScope, workspaceId, item.id];
  const { data: receipt } = useQuery<Receipt | null>({ queryKey: receiptKey, queryFn: () => null, initialData: null,
    enabled: false, staleTime: Infinity, gcTime: Infinity });
  const channel = query.data?.channels.find(value => value.platform === platform);
  const supportsSync = channel?.capabilities.sendTodo.supported || channel?.capabilities.syncEvent.supported;
  const configured = channel?.configured && channel.enabled && supportsSync;
  const preview = async () => {
    if (checking || busy || disabled) return;
    setChecking(true); setError("");
    try {
      const [settings, current] = await Promise.all([query.refetch(), client.calendarItem(workspaceId, item.id)]);
      if (settings.error) throw settings.error;
      if (current.item.revision !== item.revision || current.item.id !== item.id) { setError(copy.changed); return; }
      const latest = settings.data?.channels.find(value => value.platform === platform);
      if (!latest?.configured || !latest.enabled) { setError(copy.needsConfig); return; }
      setConfirming(true);
    } catch (caught) { setError(notifyAppsRequestError(caught)); }
    finally { setChecking(false); }
  };
  const perform = async (work: () => Promise<void>) => {
    if (active.current) return false;
    active.current = true; setBusy(true); onBusyChange(true); setError("");
    try { await work(); return true; }
    catch (caught) { setError(notifyAppsRequestError(caught, true)); return false; }
    finally { active.current = false; setBusy(false); onBusyChange(false); }
  };
  const confirm = (input: AppItemSyncInput) => perform(async () => {
    const result = await syncNotifyAppItem(client, workspaceId, input);
    cache.setQueryData<Receipt>(receiptKey, { input, result });
    setConfirming(false); setOpen(false);
  });
  const resolve = async (row: AppSyncItemResult, remoteId: string | null) => {
    if (!receipt) return;
    await perform(async () => {
      const result = await resolveNotifyAppSync(client, workspaceId, { ...receipt.input, sourceId: row.sourceId, operation: row.operation, remoteId });
      cache.setQueryData<Receipt>(receiptKey, current => current ? { ...current, result: { ...current.result,
        items: current.result.items.map(value => value.sourceId === row.sourceId && value.operation === row.operation
          ? { ...value, status: remoteId === null ? "failed" : "unchanged", message: result.message, remoteId: remoteId ?? undefined } : value),
      } } : current);
    });
  };
  return <div className="min-w-0 space-y-2">
    <Button type="button" size="sm" variant="outline" disabled={disabled || busy || !client.canApprove} onClick={() => { setOpen(true); setError(""); }}>{copy.action}</Button>
    {unsavedChanges && <p className="text-xs text-muted-foreground">{copy.unsaved}</p>}
    {receipt && <div aria-live="polite" className="min-w-0 text-sm">
      <p className="text-xs text-muted-foreground">{copy.receipt} · {names[receipt.result.platform]}</p>
      {receipt.result.items.map(row => <SyncResultRow key={`${row.sourceId}:${row.operation}`} item={row} busy={busy} onResolve={resolve} />)}
      {receipt.result.notes.map(note => <p key={note} className="text-xs text-muted-foreground">{note}</p>)}
    </div>}
    {!open && error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
    <Dialog open={open} onOpenChange={value => { if (!busy && !checking) { setOpen(value); setConfiguring(false); } }}>
      <DialogContent className="max-h-[calc(100dvh-3rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{copy.title}</DialogTitle><DialogDescription>{configuring ? copy.configuration : copy.description}</DialogDescription></DialogHeader>
        <p className="break-words text-sm font-medium">{item.title}</p>
        {!client.canApprove ? <p role="status">{copy.readOnly}</p> : configuring ? <Suspense fallback={<p role="status">{copy.checking}</p>}>
          <NotifyAppsSection client={client} platform={platform} />
        </Suspense> : <div className="space-y-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label={copy.title}>
            {platforms.map(value => <Button key={value} type="button" variant="choice" aria-pressed={platform === value} disabled={checking || busy}
              onClick={() => { setPlatform(value); setError(""); }}><ServiceBrandIcon service={value} />{names[value]}</Button>)}
          </div>
          {query.isPending && <p role="status">{copy.checking}</p>}
          {query.isError && <p role="alert">{copy.loadFailed} <Button variant="link" onClick={() => void query.refetch()}>{copy.retry}</Button></p>}
          {channel && !configured && <p className="text-sm text-muted-foreground">{supportsSync ? copy.needsConfig : copy.unsupported}</p>}
          <Button type="button" variant="outline" disabled={checking || busy} onClick={() => { setConfiguring(true); setError(""); }}>{copy.configure}</Button>
        </div>}
        {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy || checking} onClick={() => { setOpen(false); setConfiguring(false); }}>{copy.back}</Button>
          {configuring ? <Button type="button" onClick={() => { setConfiguring(false); void query.refetch(); }}>{copy.backToSync}</Button>
            : <Button type="button" disabled={!configured || checking || busy || disabled} onClick={() => void preview()}>{checking ? copy.checking : copy.preview}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
    {query.data && <SingleMatterSyncDialog client={client} workspaceId={workspaceId} input={{ platform, expectedRevision: query.data.revision }}
      calendarItemId={item.id} calendarItemRevision={item.revision} open={confirming} busy={busy} error={error}
      onOpenChange={value => { if (!busy) { setConfirming(value); if (!value) setOpen(false); } }} onConfirm={confirm} />}
  </div>;
}

export function CalendarItemSync(props: Props) {
  return <ItemSync key={JSON.stringify([props.client.baseUrl, props.client.credentialScope, props.workspaceId, props.item.id, props.item.revision])} {...props} />;
}
