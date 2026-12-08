import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { AppItemSyncInput, AppOperationInput } from "@legalwork/types/lexorder-im-apps";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ServiceBrandIcon } from "@/react-app/design-system/service-brand-icon";
import { notifyAppsRequestError, previewNotifyAppMatterSync } from "./apps-client";
import { calendarSyncCopy } from "./calendar-sync-copy";

type Props = {
  client: LegalworkServerClient; workspaceId: string; input: AppOperationInput;
  open: boolean; busy: boolean; calendarItemId?: string; calendarItemRevision?: number;
  error?: string;
  onOpenChange: (open: boolean) => void; onConfirm: (input: AppItemSyncInput) => Promise<boolean>;
};
const names = { feishu: "飞书", dingtalk: "钉钉", wecom: "企业微信" };

function Confirmation({ client, workspaceId, input, open, busy, calendarItemId, calendarItemRevision, error, onOpenChange, onConfirm }: Props) {
  const copy = calendarSyncCopy();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [unexpectedError, setUnexpectedError] = useState("");
  const itemSelectId = useId();
  const [operation, setOperation] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["lexorder-im-sync-preview", client.baseUrl, client.credentialScope, workspaceId, input.platform, input.expectedRevision],
    queryFn: ({ signal }) => previewNotifyAppMatterSync(client, workspaceId, input, signal), enabled: open, retry: false,
    refetchOnWindowFocus: false,
  });
  const preview = query.data;
  const items = preview?.items.filter(item => !calendarItemId || item.itemId === calendarItemId) ?? [];
  const selected = items.find(item => selectedId ? item.sourceId === selectedId : item.itemId === calendarItemId);
  const changed = selected && calendarItemRevision !== undefined && selected.itemRevision !== calendarItemRevision;
  const target = preview?.targets.find(value => value.operation === operation) ?? (preview?.targets.length === 1 ? preview.targets[0] : undefined);
  const date = (value: string) => selected ? new Intl.DateTimeFormat("zh-CN", { timeZone: selected.timeZone, dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "";
  const ready = selected && target && !changed && !query.isFetching && !query.isError && !busy;
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[calc(100dvh-3rem)] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><ServiceBrandIcon service={input.platform} />确认同步到{names[input.platform]}</DialogTitle>
        <DialogDescription>选择本案一条已登记事项，核对目标和写入类型后确认。预览不会向平台写入。</DialogDescription>
      </DialogHeader>
      {query.isPending && <p role="status">正在读取本案已登记事项…</p>}
      {query.isError && <p role="alert" className="text-sm text-destructive">{notifyAppsRequestError(query.error)}</p>}
      {(error || unexpectedError) && <p role="alert" className="text-sm text-destructive">{error || unexpectedError}</p>}
      {preview && <div className="min-w-0 space-y-4">
        <div className="space-y-2">
          <Label htmlFor={itemSelectId}>本案事项</Label>
          <Select value={selected?.sourceId ?? ""} disabled={busy || query.isFetching} items={items.map(item => ({ value: item.sourceId, label: item.title }))} onValueChange={setSelectedId}>
            <SelectTrigger id={itemSelectId} className="w-full"><SelectValue placeholder="选择一条已登记事项" /></SelectTrigger>
            <SelectContent>{items.map(item => <SelectItem key={item.sourceId} value={item.sourceId}>{item.title}</SelectItem>)}</SelectContent>
          </Select>
          {!items.length && <p className="text-sm text-muted-foreground">{calendarItemId ? copy.itemUnavailable : "本案未来三十天没有符合该平台设置的已登记期限或开庭。"}</p>}
          {changed && <p role="alert" className="text-sm text-destructive">{copy.changed}</p>}
        </div>
        <fieldset className="space-y-2" disabled={busy}>
          <legend className="text-sm font-medium">写入类型与目标</legend>
          <RadioGroup value={target?.operation ?? ""} onValueChange={setOperation}>
            {preview.targets.map(value => <Label key={value.operation} className="items-start gap-2">
              <RadioGroupItem value={value.operation} disabled={busy} />
              <span className="min-w-0 break-words">{value.operation === "todo" ? "创建待办" : "创建或更新日程"}
                <span className="block text-xs text-muted-foreground">{value.operation === "event" ? `日历：${value.calendarId || "平台默认日历"}` : `接收人：${value.assigneeIds.join("、") || "尚未设置"}`}；操作人：{value.operatorId || "应用默认"}</span>
              </span>
            </Label>)}
          </RadioGroup>
          {!preview.targets.length && <p className="text-sm text-muted-foreground">此平台当前没有已启用且支持的写入类型，请在集成的企业应用设置中核对。</p>}
        </fieldset>
        {selected && <div className="space-y-1 break-words rounded-lg border border-border p-3 text-sm">
          <p className="font-medium">{selected.title}</p>
          <p>{target?.operation === "todo" ? `待办到期：${date(selected.dueAt)}` : `日程：${date(selected.startAt)} 至 ${date(selected.endAt)}`}</p>
          <p className="text-xs text-muted-foreground">时区：{selected.timeZone}。平台提醒沿用本案日历记录；变更后需重新预览。</p>
        </div>}
        <p className="break-words text-xs text-muted-foreground">{copy.destination}：{input.platform === "feishu" ? "accounts.feishu.cn、open.feishu.cn" : input.platform === "dingtalk" ? "api.dingtalk.com" : "qyapi.weixin.qq.com"}。{copy.sentFields}</p>
        {preview.notes.map(note => <p key={note} className="text-xs text-muted-foreground">{note}</p>)}
      </div>}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={() => void query.refetch()}>刷新预览</Button>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>返回</Button>
        <Button type="button" disabled={!ready} onClick={() => {
          if (!selected || !target || !ready) return;
          setUnexpectedError("");
          void onConfirm({ ...input, sourceId: selected.sourceId, sourceVersion: selected.sourceVersion,
            operation: target.operation, targetKey: target.targetKey }).then(confirmed => {
              if (confirmed) onOpenChange(false);
            }).catch(caught => setUnexpectedError(notifyAppsRequestError(caught, true)));
        }}>{busy ? "正在同步…" : "确认同步这一项"}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

export function SingleMatterSyncDialog(props: Props) {
  return <Confirmation key={JSON.stringify([props.client.baseUrl, props.client.credentialScope, props.workspaceId, props.input.platform, props.input.expectedRevision, props.calendarItemId, props.calendarItemRevision, props.open])} {...props} />;
}
