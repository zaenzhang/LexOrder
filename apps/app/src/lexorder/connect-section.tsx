import { useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, FolderOpen } from "lucide-react";
import type { ConnectPlatformId, ConnectSettings, ConnectView } from "@legalwork/types/lexorder-connect";
import { openDesktopPath } from "@/app/lib/desktop";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { Switch } from "@/components/ui/switch";
import { t } from "@/i18n";
import {
  LayoutSection, LayoutSectionHeader, LayoutSectionItem, LayoutSectionItemDescription, LayoutSectionItemHeader,
  LayoutSectionItemHeaderActions, LayoutSectionItemTitle, LayoutSectionTitle, LayoutStack,
} from "@/react-app/domains/settings/settings-layout";

const path = "/connect";

const platforms: Record<ConnectPlatformId, { name: () => string; where: () => string }> = {
  workbuddy: { name: () => "WorkBuddy", where: () => t("lexorder.connect.where_workbuddy") },
  "deepseek-harness": { name: () => "DeepSeek Harness", where: () => t("lexorder.connect.where_deepseek_harness") },
  autoclaw: { name: () => "AutoClaw", where: () => t("lexorder.connect.where_autoclaw") },
  openclaw: { name: () => "OpenClaw", where: () => t("lexorder.connect.where_openclaw") },
  generic: { name: () => t("lexorder.connect.generic"), where: () => t("lexorder.connect.where_generic") },
};

/** Settings → 外部助手: let other assistant tools on this computer use LexOrder, and choose how far. */
export function ConnectSection({ client }: { client: LegalworkServerClient }) {
  const id = useId();
  const queryClient = useQueryClient();
  const queryKey = ["lexorder-connect", client.baseUrl];
  // The recent-calls list changes while this page is open.
  const query = useQuery({ queryKey, queryFn: ({ signal }) => client.lexorder<ConnectView>(path, { signal }), refetchInterval: 10_000 });
  const save = useMutation({
    mutationFn: (settings: ConnectSettings) => client.lexorder<ConnectView>(path, { method: "PUT", body: settings }),
    onSuccess: value => queryClient.setQueryData(queryKey, value),
    onError: () => toast.error(t("lexorder.connect.save_error")),
  });
  const [copied, setCopied] = useState<ConnectPlatformId | null>(null);

  const view = query.data;
  if (!view) return <LayoutSection>
    <LayoutSectionHeader><LayoutSectionTitle>{t("lexorder.connect.title")}</LayoutSectionTitle></LayoutSectionHeader>
    {query.isError && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
      {t("lexorder.connect.load_error")}
      <Button type="button" size="sm" variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>{t("common.refresh")}</Button>
    </div>}
  </LayoutSection>;

  const { settings } = view;
  const change = (patch: Partial<ConnectSettings>) => save.mutate({ ...settings, ...patch });
  const selected = settings.cases === "all" ? null : settings.cases;
  const accessItems = [
    { value: "write", label: t("lexorder.connect.access_write") },
    { value: "read", label: t("lexorder.connect.access_read") },
  ];
  const scopeItems = [
    { value: "all", label: t("lexorder.connect.cases_all") },
    { value: "selected", label: t("lexorder.connect.cases_selected") },
  ];
  const copy = async (platform: ConnectPlatformId, config: string) => {
    try {
      await navigator.clipboard.writeText(config);
      setCopied(platform);
    } catch {
      toast.error(t("lexorder.connect.copy_error"));
    }
  };

  return <LayoutStack>
    <LayoutSection>
      <LayoutSectionHeader><LayoutSectionTitle>{t("lexorder.connect.title")}</LayoutSectionTitle></LayoutSectionHeader>
      <LayoutSectionItem>
        <LayoutSectionItemHeader>
          <LayoutSectionItemTitle><Label htmlFor={`${id}-enabled`}>{t("lexorder.connect.enable")}</Label></LayoutSectionItemTitle>
          <LayoutSectionItemDescription>{t(view.available ? "lexorder.connect.enable_description" : "lexorder.connect.unavailable")}</LayoutSectionItemDescription>
          <LayoutSectionItemHeaderActions>
            <Switch id={`${id}-enabled`} checked={settings.enabled} disabled={save.isPending || !view.available}
              onCheckedChange={enabled => change({ enabled })} />
          </LayoutSectionItemHeaderActions>
        </LayoutSectionItemHeader>
      </LayoutSectionItem>
      {settings.enabled && <LayoutSectionItem>
        <LayoutSectionItemHeader>
          <LayoutSectionItemTitle>{t("lexorder.connect.access")}</LayoutSectionItemTitle>
          <LayoutSectionItemDescription>{t("lexorder.connect.access_description")}</LayoutSectionItemDescription>
          <LayoutSectionItemHeaderActions>
            <Select value={settings.access} items={accessItems} disabled={save.isPending}
              onValueChange={value => { if (value === "write" || value === "read") change({ access: value }); }}>
              <SelectTrigger aria-label={t("lexorder.connect.access")} className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>{accessItems.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
            </Select>
          </LayoutSectionItemHeaderActions>
        </LayoutSectionItemHeader>
      </LayoutSectionItem>}
      {settings.enabled && <LayoutSectionItem>
        <LayoutSectionItemHeader>
          <LayoutSectionItemTitle>{t("lexorder.connect.cases")}</LayoutSectionItemTitle>
          <LayoutSectionItemHeaderActions>
            <Select value={selected ? "selected" : "all"} items={scopeItems} disabled={save.isPending}
              onValueChange={value => change({ cases: value === "selected" ? [] : "all" })}>
              <SelectTrigger aria-label={t("lexorder.connect.cases")} className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>{scopeItems.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
            </Select>
          </LayoutSectionItemHeaderActions>
        </LayoutSectionItemHeader>
        {selected && <ul className="max-h-64 space-y-2 overflow-y-auto">
          {view.cases.map(item => <li key={item.id} className="flex items-center gap-3">
            <Checkbox id={`${id}-case-${item.id}`} checked={selected.includes(item.id)} disabled={save.isPending}
              onCheckedChange={checked => change({ cases: checked ? [...selected, item.id] : selected.filter(value => value !== item.id) })} />
            <Label htmlFor={`${id}-case-${item.id}`} className="min-w-0 truncate font-normal">{item.name}</Label>
          </li>)}
        </ul>}
      </LayoutSectionItem>}
    </LayoutSection>

    {settings.enabled && <LayoutSection>
      <LayoutSectionHeader><LayoutSectionTitle>{t("lexorder.connect.platforms")}</LayoutSectionTitle></LayoutSectionHeader>
      {view.platforms.map(platform => <LayoutSectionItem key={platform.id}>
        <LayoutSectionItemHeader>
          <LayoutSectionItemTitle>{platforms[platform.id].name()}</LayoutSectionItemTitle>
          <LayoutSectionItemDescription>{platforms[platform.id].where()}</LayoutSectionItemDescription>
          <LayoutSectionItemHeaderActions>
            <Button type="button" variant="secondary" size="sm" onClick={() => void copy(platform.id, platform.config)}>
              {copied === platform.id ? <Check className="size-4" /> : <Copy className="size-4" />}
              {t(copied === platform.id ? "lexorder.connect.copied" : "lexorder.connect.copy")}
            </Button>
          </LayoutSectionItemHeaderActions>
        </LayoutSectionItemHeader>
      </LayoutSectionItem>)}
      {view.skillsPath && <LayoutSectionItem>
        <LayoutSectionItemHeader>
          <LayoutSectionItemTitle>{t("lexorder.connect.skills")}</LayoutSectionItemTitle>
          <LayoutSectionItemDescription>{t("lexorder.connect.skills_description")}</LayoutSectionItemDescription>
          <LayoutSectionItemHeaderActions>
            <Button type="button" variant="secondary" size="sm" onClick={() => {
              if (view.skillsPath) void openDesktopPath(view.skillsPath).catch(() => toast.error(t("lexorder.connect.open_error")));
            }}>
              <FolderOpen className="size-4" />{t("lexorder.connect.open_skills")}
            </Button>
          </LayoutSectionItemHeaderActions>
        </LayoutSectionItemHeader>
      </LayoutSectionItem>}
    </LayoutSection>}

    {settings.enabled && <LayoutSection>
      <LayoutSectionHeader><LayoutSectionTitle>{t("lexorder.connect.activity")}</LayoutSectionTitle></LayoutSectionHeader>
      <LayoutSectionItem>
        {view.activity.length === 0
          ? <p className="text-sm text-muted-foreground">{t("lexorder.connect.activity_empty")}</p>
          : <ul className="max-h-72 space-y-1.5 overflow-y-auto text-sm">
            {view.activity.map((entry, index) => <li key={entry.at + index} className="flex min-w-0 items-baseline gap-3">
              <time dateTime={entry.at} className="shrink-0 tabular-nums text-muted-foreground">
                {new Date(entry.at).toLocaleString(undefined, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}
              </time>
              <span className="shrink-0">{entry.client}</span>
              <span className="min-w-0 truncate font-mono text-xs">{entry.tool}</span>
              {entry.caseName && <span className="min-w-0 truncate text-muted-foreground">{entry.caseName}</span>}
              {!entry.ok && <span className="shrink-0 text-destructive">{t("lexorder.connect.activity_failed")}</span>}
            </li>)}
          </ul>}
      </LayoutSectionItem>
    </LayoutSection>}
  </LayoutStack>;
}
