// LW-FIX-UI3B: additive replacement for forum-picker.tsx; see INTEGRATION-FIXUI3B.md.
import { useEffect, useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { LegalworkServerError, type LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LegalContextViewSchema, type LegalContext, type LegalForumDetails } from "@legalwork/types/lexorder-legal-context";
import { getLegalContext } from "../legal-context-client";
import { deadlineLegalContextKey } from "../deadlines/deadline-client";
import { t } from "@/i18n";

// The picker consumes this display projection; the server validates the complete legal-data catalog.
const catalogProjection = z.object({ institutions: z.array(z.object({
  id: z.string(), name: z.string(), aliases: z.array(z.string()), websiteUrl: z.url(),
  entryType: z.enum(["institution", "guidance"]),
  kind: z.enum(["commercial", "labor-personnel"]), notes: z.array(z.string()),
  rules: z.array(z.object({
    id: z.string(), title: z.string(), scope: z.string(), url: z.url(), versionLabel: z.string(),
    effectiveFrom: z.string().nullable(), checkedOn: z.string(), currentVersionVerified: z.boolean(), notes: z.array(z.string()),
  })),
})) });
type Props = { client: LegalworkServerClient; workspaceId: string };

function ForumEditor({ client, workspaceId, initial, close }: Props & { initial: LegalContext; close: () => void }) {
  const queryClient = useQueryClient();
  const listId = useId();
  const [baseline, setBaseline] = useState(initial);
  const [details, setDetails] = useState<LegalForumDetails | null>(initial.forumDetails ?? null);
  const institutions = useQuery({
    // The directory is the forum's own; a forum without one gets an empty list and the name is typed in.
    queryKey: ["lexorder-arbitration-institutions", client.baseUrl, client.credentialScope, baseline.forum],
    enabled: baseline.forum !== null,
    queryFn: async ({ signal }) => catalogProjection.parse(await client.lexorder(
      "/arbitration-institutions" + (baseline.forum ? "?jurisdiction=" + encodeURIComponent(baseline.forum) : ""), { signal })),
  });
  const selectable = institutions.data?.institutions.filter(item => item.entryType === "institution") ?? [];
  const guidance = institutions.data?.institutions.find(item => item.entryType === "guidance" && item.kind === "labor-personnel");
  const selected = selectable.find(item => item.id === details?.institutionId);
  const rule = selected?.rules.find(item => item.id === details?.rulesId);
  const save = useMutation({
    mutationFn: async () => LegalContextViewSchema.parse(await client.lexorder(
      "/workspaces/" + encodeURIComponent(workspaceId) + "/legal-context", {
        method: "PUT", body: { forum: baseline.forum, forumDetails: details, expectedContext: baseline },
      },
    )),
    onSuccess: view => {
      const key = deadlineLegalContextKey(client, workspaceId);
      queryClient.setQueryData(key, view);
      void queryClient.invalidateQueries({ queryKey: key });
      close();
    },
  });
  const reload = useMutation({
    mutationFn: () => getLegalContext(client, workspaceId),
    onSuccess: view => {
      setBaseline(view.context);
      setDetails(view.context.forumDetails ?? null);
      save.reset();
    },
  });
  const disabled = save.isPending || reload.isPending;
  const conflict = save.error instanceof LegalworkServerError && save.error.status === 409;
  const choices = [
    { value: "unset", label: "未填写" }, { value: "court", label: "法院" },
    { value: "arbitration-institution", label: "仲裁机构" },
  ];
  return <form className="space-y-4" onSubmit={event => { event.preventDefault(); if (!disabled) save.mutate(); }}>
    <Label className="grid gap-2">受理机关类型
      <Select value={details?.kind ?? "unset"} items={choices} disabled={disabled} onValueChange={value => {
        if (value === "unset") setDetails(null);
        else if (value === "court" || value === "arbitration-institution") setDetails({ kind: value });
      }}>
        <SelectTrigger className="w-full" aria-label="受理机关类型"><SelectValue /></SelectTrigger>
        <SelectContent>{choices.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
      </Select>
    </Label>
    {details?.kind === "arbitration-institution" && <>
      <Label className="grid gap-2">仲裁机构名称
        <Input list={listId} maxLength={500} value={details.institutionName ?? ""} disabled={disabled}
          placeholder="输入全称，或从目录中选择" onChange={event => {
            const name = event.target.value;
            const match = selectable.find(item => item.name === name || item.aliases.includes(name));
            setDetails({ kind: "arbitration-institution", institutionName: name, ...(match ? { institutionId: match.id } : {}) });
          }} />
      </Label>
      <datalist id={listId}>{selectable.map(item => <option key={item.id} value={item.name} />)}</datalist>
      {institutions.isLoading && <p role="status" className="text-sm text-muted-foreground">正在读取机构目录…</p>}
      {institutions.isError && <p role="status" className="text-sm text-muted-foreground">
        {institutions.data
          ? "刷新机构目录失败，当前显示上次读取的目录；可以继续直接填写机构名称与规则版本。"
          : "机构目录暂时无法读取，可以直接填写机构名称与规则版本。"}
      </p>}
      {institutions.isSuccess && selectable.length === 0 && <p role="status" className="text-sm text-muted-foreground">
        这个法域暂无机构目录，可以直接填写机构名称与规则版本。
      </p>}
      {(selectable.length > 0 || institutions.isError) && <Button type="button" variant="outline" disabled={institutions.isFetching}
        onClick={() => void institutions.refetch()}>
        {institutions.isFetching ? "正在重新读取目录…" : "重新读取目录"}
      </Button>}
      {selected && <>
        <p className="text-sm"><a href={selected.websiteUrl} target="_blank" rel="noreferrer" className="underline">机构官网</a>
          {selected.kind === "labor-personnel" ? " · 劳动人事争议仲裁" : " · 商事仲裁"}</p>
        <Label className="grid gap-2">适用规则
          <Select value={rule?.id || "manual"} disabled={disabled}
            items={[{ value: "manual", label: "手工填写 / 未选定" }, ...selected.rules.map(item => ({ value: item.id, label: item.title }))]}
            onValueChange={value => {
              const next = selected.rules.find(item => item.id === value);
              setDetails(current => current && ({ ...current, rulesId: next?.id ?? "", rulesVersion: next?.versionLabel ?? "" }));
            }}>
            <SelectTrigger className="w-full" aria-label="适用规则"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="manual">手工填写 / 未选定</SelectItem>
              {selected.rules.map(item => <SelectItem key={item.id} value={item.id}>{item.title}</SelectItem>)}
            </SelectContent>
          </Select>
        </Label>
      </>}
      <Label className="grid gap-2">适用规则版本
        <Input maxLength={500} value={details.rulesVersion ?? ""} disabled={disabled}
          placeholder="按仲裁协议、受理通知和实际适用规则填写" onChange={event => {
            const value = event.target.value;
            setDetails(current => current && ({
              ...current,
              rulesVersion: value,
              rulesId: rule?.versionLabel === value ? rule.id : "",
            }));
          }} />
      </Label>
      {rule && <div className="space-y-1 text-sm text-muted-foreground">
        <p><a href={rule.url} target="_blank" rel="noreferrer" className="underline">规则官方来源</a>
          {" · "}{rule.effectiveFrom ? rule.effectiveFrom + "施行" : "施行日期待核"}
          {" · "}{rule.currentVersionVerified ? "已核对版本来源" : "现行版本待核"}（{rule.checkedOn}）</p>
        <p>{rule.scope}</p>
        {rule.notes.map((note, index) => <p key={index}>{note}</p>)}
      </div>}
      <p className="text-sm text-muted-foreground">{selectable.length > 0 ? "目录为参考草稿；可以填写未收录的机构。" : ""}{guidance ? "劳动仲裁委员会按劳动争议管辖规则确定。" : ""}选择规则版本不会自动认定管辖或变更期限。</p>
      {guidance && <p className="text-sm text-muted-foreground"><a href={guidance.websiteUrl} target="_blank" rel="noreferrer" className="underline">劳动人事争议仲裁说明</a>
        {" · "}请手工填写具体受理委员会，全国制度说明不是受案机构。</p>}
    </>}
    {details?.kind === "court" && <p className="text-sm text-muted-foreground">法院名称在「案件信息」中填写。</p>}
    {save.isError && <div role="alert" className="space-y-2 text-sm">
      <p>受理机关未保存：{save.error.message}</p>
      {conflict && <Button type="button" variant="outline" disabled={disabled} onClick={() => reload.mutate()}>
        重新加载（替换当前编辑）
      </Button>}
    </div>}
    {reload.isError && <p role="alert" className="text-sm">读取最新法域失败，当前编辑已保留，请重试。</p>}
    <DialogFooter><Button type="button" variant="outline" disabled={disabled} onClick={close}>关闭</Button>
      <Button type="submit" disabled={disabled}>{save.isPending ? "正在保存…" : t("lexorder.arbitration.save")}</Button></DialogFooter>
  </form>;
}

function ScopedLegalForumPicker({ client, workspaceId }: Props) {
  const [dialog, setDialog] = useState<{ open: boolean; editing: LegalContext | null }>({
    open: false, editing: null,
  });
  const { open, editing } = dialog;
  const context = useQuery({
    queryKey: deadlineLegalContextKey(client, workspaceId),
    queryFn: ({ signal }) => getLegalContext(client, workspaceId, signal), enabled: open,
  });
  useEffect(() => {
    if (!open || editing !== null || !context.data) return;
    // Each opening owns a new object; refreshed query data must not replace the draft.
    const initial = structuredClone(context.data.context);
    setDialog(current => current.open && current.editing === null
      ? { open: true, editing: initial } : current);
  }, [open, editing, context.data]);
  return <Dialog open={open} onOpenChange={value => {
    setDialog(current => value ? { ...current, open: true } : { open: false, editing: null });
  }}>
    <DialogTrigger render={<Button type="button" size="sm" variant="outline" />}>{t("lexorder.arbitration.open")}</DialogTrigger>
    <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader><DialogTitle>{t("lexorder.arbitration.title")}</DialogTitle>
        <DialogDescription>在法域之外记录法院或仲裁机构；保存后可从原有法域历史查看期限复核提示。</DialogDescription></DialogHeader>
      {editing ? <ForumEditor client={client} workspaceId={workspaceId} initial={editing}
        close={() => {
          // A late save still updates the cache, but may close only its own editor.
          setDialog(current => current.editing === editing
            ? { open: false, editing: null } : current);
        }} />
        : context.isError ? <div className="space-y-2">
          <p role="alert">无法读取案件法域：{context.error.message}</p><Button variant="outline" onClick={() => void context.refetch()}>重试</Button>
        </div> : <p role="status">正在读取案件法域…</p>}
    </DialogContent>
  </Dialog>;
}


export function LegalForumPicker(props: Props) {
  return <ScopedLegalForumPicker key={JSON.stringify([props.client.baseUrl, props.client.credentialScope, props.workspaceId])} {...props} />;
}

