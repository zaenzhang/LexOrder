import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/i18n";
import { LayoutSection, LayoutSectionHeader, LayoutSectionItem, LayoutSectionTitle } from "@/react-app/domains/settings/settings-layout";

export function MatterWatchSettings({ client }: { client: LegalworkServerClient }) {
  const fields = [
    { key: "kdniaoBusinessId", label: "lexorder.watch_settings.kdniao_id" },
    { key: "kdniaoApiKey", label: "lexorder.watch_settings.kdniao_key" },
    { key: "kuaidi100Customer", label: "lexorder.watch_settings.kuaidi100_customer" },
    { key: "kuaidi100Key", label: "lexorder.watch_settings.kuaidi100_key" },
    { key: "yuandianApiKey", label: "lexorder.watch_settings.yuandian_key" },
  ];
  const [values, setValues] = useState<Record<string, string>>({});
  const query = useQuery({
    queryKey: ["lexorder-p6-settings", client.baseUrl, client.credentialScope],
    queryFn: ({ signal }) => client.lexorder<{ kdniao: boolean; kuaidi100: boolean; yuandian: boolean }>("/watch/settings", { signal }),
  });
  const save = useMutation({
    mutationFn: (body: Record<string, string>) => client.lexorder("/watch/settings", { method: "PUT", body }),
    onSuccess: async () => { setValues({}); await query.refetch(); },
  });
  const services = query.data && [query.data.kdniao && "快递鸟", query.data.kuaidi100 && "快递 100", query.data.yuandian && "元典"].filter(Boolean).join("、");
  return <LayoutSection>
    <LayoutSectionHeader><LayoutSectionTitle>{t("lexorder.watch_settings.title")}</LayoutSectionTitle></LayoutSectionHeader>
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
          <p>{t("lexorder.watch_settings.configured", { services: services || t("lexorder.watch_settings.none") })}</p>
          <p className="text-sm text-muted-foreground">{t("lexorder.watch_settings.destination")}</p>
          {fields.map(({ key, label }) => <Label className="grid gap-1" key={key}>{t(label)}
            <Input type="password" autoComplete="off" value={values[key] ?? ""} disabled={save.isPending}
              onChange={event => { save.reset(); setValues(old => ({ ...old, [key]: event.target.value })); }} />
          </Label>)}
          {save.isError && <p role="alert">{t("lexorder.watch_settings.save_failed")}</p>}
          {save.isSuccess && <p role="status" className="text-sm text-muted-foreground">{t("lexorder.watch_settings.saved")}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={save.isPending}>{t(save.isPending ? "lexorder.watch_settings.saving" : "lexorder.watch_settings.save")}</Button>
            <Button type="button" variant="outline" disabled={save.isPending}
              onClick={() => save.mutate(Object.fromEntries(fields.map(({ key }) => [key, ""]))) }>{t("lexorder.watch_settings.clear")}</Button>
          </div>
        </form>}
    </LayoutSectionItem>
  </LayoutSection>;
}
