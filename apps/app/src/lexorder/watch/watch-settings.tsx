import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { t } from "@/i18n";
import { WatchAuthorizationViewSchema, WatchAuthorizationUpdateSchema, type WatchAuthorizationView } from "@legalwork/types/lexorder-watch";
import { LayoutSection, LayoutSectionHeader, LayoutSectionItem, LayoutSectionTitle } from "@/react-app/domains/settings/settings-layout";

export type WatchProvider = "kdniao" | "kuaidi100" | "yuandian";
const providerFields = {
  kdniao: [{ key: "kdniaoBusinessId", label: "lexorder.watch_settings.kdniao_id" }, { key: "kdniaoApiKey", label: "lexorder.watch_settings.kdniao_key" }],
  kuaidi100: [{ key: "kuaidi100Customer", label: "lexorder.watch_settings.kuaidi100_customer" }, { key: "kuaidi100Key", label: "lexorder.watch_settings.kuaidi100_key" }],
  yuandian: [{ key: "yuandianApiKey", label: "lexorder.watch_settings.yuandian_key" }],
} satisfies Record<WatchProvider, { key: string; label: string }[]>;
const providerNames: Record<WatchProvider, string> = { kdniao: "快递鸟", kuaidi100: "快递 100", yuandian: "元典开放平台" };

export function MatterWatchSettings({ client, service }: { client: LegalworkServerClient; service: WatchProvider }) {
  return <ProviderSettings key={`${client.baseUrl}:${client.credentialScope}:${service}`} client={client} service={service} />;
}

function ProviderSettings({ client, service }: { client: LegalworkServerClient; service: WatchProvider }) {
  const fields = providerFields[service];
  const [values, setValues] = useState<Record<string, string>>({});
  const query = useQuery({
    queryKey: ["lexorder-p6-settings", client.baseUrl, client.credentialScope],
    queryFn: ({ signal }) => client.lexorder<{ kdniao: boolean; kuaidi100: boolean; yuandian: boolean }>("/watch/settings", { signal }),
  });
  const save = useMutation({
    mutationFn: (body: Record<string, string>) => client.lexorder("/watch/settings", { method: "PUT", body }),
    onSuccess: async () => { setValues({}); await query.refetch(); },
  });
  return <LayoutSection>
    <LayoutSectionHeader><LayoutSectionTitle>{providerNames[service]}</LayoutSectionTitle></LayoutSectionHeader>
    <LayoutSectionItem>
      {query.isPending ? <p role="status">{t("lexorder.watch_settings.loading")}</p> : query.isError ? <div className="space-y-2">
        <p role="alert">{t("lexorder.watch_settings.load_failed")}</p>
        <Button type="button" variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>
          {t("workspace_files.try_again")}
        </Button>
      </div> :
        <form className="space-y-3" aria-busy={save.isPending} onSubmit={event => {
          event.preventDefault();
          const patch = Object.fromEntries(Object.entries(values).filter(([, value]) => value.trim()));
          if (Object.keys(patch).length) save.mutate(patch);
        }}>
          <p>{providerNames[service]}：{query.data?.[service] ? "已配置" : "尚未配置"}</p>
          <p className="text-sm text-muted-foreground">{service === "yuandian"
            ? "已授权案件的案号或当事人名称会发送到元典开放平台，具体查询范围取决于账号权益。"
            : `物流查询会把运单号及按需填写的核验手机号发送到${providerNames[service]}。`}</p>
          {service === "yuandian" && <p className="text-sm text-muted-foreground">这是元典开放平台的案件监测凭据，与元典智库网站登录分别配置。保存密钥不会授权查询案件。</p>}
          {fields.map(({ key, label }) => <Label className="grid gap-1" key={key}>{t(label)}
            <Input type="password" autoComplete="off" value={values[key] ?? ""} disabled={save.isPending}
              onChange={event => { save.reset(); setValues(old => ({ ...old, [key]: event.target.value })); }} />
          </Label>)}
          {save.isError && <p role="alert">{t("lexorder.watch_settings.save_failed")}</p>}
          {save.isSuccess && <p role="status" className="text-sm text-muted-foreground">{t("lexorder.watch_settings.saved")}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={save.isPending}>{t(save.isPending ? "lexorder.watch_settings.saving" : "lexorder.watch_settings.save")}</Button>
            <Button type="button" variant="outline" disabled={save.isPending}
              onClick={() => save.mutate(Object.fromEntries(fields.map(({ key }) => [key, ""]))) }>清除{providerNames[service]}凭据</Button>
          </div>
          <p className="text-xs text-muted-foreground">只修改此服务的凭据；服务端环境变量提供的凭据可能继续生效。</p>
        </form>}
    </LayoutSectionItem>
    <ProviderAuthorization client={client} service={service} />
  </LayoutSection>;
}

function ProviderAuthorization({ client, service }: { client: LegalworkServerClient; service: WatchProvider }) {
  const [draft, setDraft] = useState<{ workspaceIds: string[]; revision: number } | null>(null);
  const query = useQuery({
    queryKey: ["lexorder-watch-authorization", client.baseUrl, client.credentialScope],
    queryFn: async ({ signal }) => WatchAuthorizationViewSchema.parse(await client.lexorder("/watch/authorization", { signal })),
    enabled: service !== "kuaidi100",
  });
  const save = useMutation({
    mutationFn: () => {
      if (!draft) throw new Error("请先选择需要授权的案件。");
      return client.lexorder<WatchAuthorizationView>("/watch/authorization", {
        method: "PUT", body: WatchAuthorizationUpdateSchema.parse({ service, workspaceIds: draft.workspaceIds, expectedRevision: draft.revision }),
      });
    },
    onSuccess: async () => { setDraft(null); await query.refetch(); },
  });
  if (service === "kuaidi100") return <LayoutSectionItem>
    <p className="text-sm text-muted-foreground">快递 100 当前仅用于从所选送达记录手动查询，不提供自动监测。</p>
  </LayoutSectionItem>;
  const selected = draft?.workspaceIds ?? query.data?.grants[service] ?? [];
  return <LayoutSectionItem className="space-y-3">
    <h3 className="text-sm font-medium">允许自动查询的案件</h3>
    <p className="text-sm text-muted-foreground">只有已保存授权的案件参加此服务的定时查询。只保存密钥、打开页面或切换常用地区都不会授权外查。</p>
    {query.isPending && <p role="status" className="text-sm text-muted-foreground">正在读取案件授权…</p>}
    {query.isError && <p role="alert" className="text-sm text-destructive">读取授权失败，请刷新后重试。</p>}
    {query.data && <fieldset className="space-y-2" disabled={!query.data.writable || save.isPending}>
      <legend className="sr-only">选择允许{providerNames[service]}查询的案件</legend>
      {query.data.workspaces.map(workspace => <label key={workspace.id} className="flex items-center gap-2 text-sm">
        <Checkbox checked={selected.includes(workspace.id)} onCheckedChange={checked => {
          if (!query.data) return;
          save.reset();
          setDraft({ revision: draft?.revision ?? query.data.revision, workspaceIds: checked
            ? [...new Set([...selected, workspace.id])] : selected.filter(id => id !== workspace.id) });
        }} />
        {workspace.name}
      </label>)}
      {!query.data.workspaces.length && <p className="text-sm text-muted-foreground">当前没有可授权的案件。</p>}
      <Button type="button" size="sm" disabled={!draft || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "正在保存授权…" : "保存本服务的案件授权"}</Button>
    </fieldset>}
    {save.isError && <p role="alert" className="text-sm text-destructive">授权未保存。服务器可能已有修改，请放弃本页选择并刷新后核对。</p>}
    {save.isSuccess && <p role="status" className="text-sm text-muted-foreground">本服务的案件授权已保存。</p>}
    <Button type="button" variant="outline" size="sm" disabled={save.isPending || query.isFetching}
      onClick={() => { setDraft(null); save.reset(); void query.refetch(); }}>{draft ? "放弃本页选择并刷新" : "刷新案件授权"}</Button>
  </LayoutSectionItem>;
}
