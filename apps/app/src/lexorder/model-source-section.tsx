import { useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DEFAULT_MODEL_MIRROR, type ModelSourceSettings } from "@legalwork/types/lexorder-model-source";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { isDesktopRuntime } from "@/app/lib/runtime-env";
import { pickDirectory } from "@/app/lib/desktop";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { t } from "@/i18n";
import {
  LayoutSection, LayoutSectionHeader, LayoutSectionItem, LayoutSectionItemDescription,
  LayoutSectionItemHeader, LayoutSectionItemTitle, LayoutSectionTitle,
} from "@/react-app/domains/settings/settings-layout";

const route = "/model-source";

export function ModelSourceSection({ client, heading }: { client: LegalworkServerClient; heading?: string }) {
  const queryClient = useQueryClient();
  const id = useId();
  const queryKey = ["lexorder-model-source", client.baseUrl];
  const query = useQuery({ queryKey, queryFn: ({ signal }) => client.lexorder<ModelSourceSettings>(route, { signal }) });
  const [draft, setDraft] = useState<ModelSourceSettings | null>(null);
  const current = draft ?? query.data;
  const save = useMutation({
    mutationFn: (source: ModelSourceSettings) => client.lexorder<ModelSourceSettings>(route, { method: "PUT", body: source }),
    onSuccess: value => {
      queryClient.setQueryData(queryKey, value);
      setDraft(null);
    },
    onError: error => toast.error(t("lexorder.model_source_save_error"), { description: error.message }),
  });
  const title = t("lexorder.model_source_title");
  const options = ["official", "mirror", "local"].map(value => ({ value, label: t("lexorder.model_source." + value) }));

  const chooseFolder = async () => {
    if (!current) return;
    try {
      const folder = await pickDirectory({ title: t("lexorder.model_source_directory") });
      if (typeof folder === "string" && folder) setDraft({ ...current, directory: folder });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    }
  };

  return <LayoutSection>
    <LayoutSectionHeader><LayoutSectionTitle>{heading ?? title}</LayoutSectionTitle></LayoutSectionHeader>
    <LayoutSectionItem>
      <LayoutSectionItemHeader>
        <LayoutSectionItemTitle>{t("lexorder.model_source_label")}</LayoutSectionItemTitle>
        <LayoutSectionItemDescription>{t("lexorder.model_source_description")}</LayoutSectionItemDescription>
      </LayoutSectionItemHeader>
      {query.isError && <p role="alert" className="text-sm text-destructive">{t("lexorder.model_source_load_error")}</p>}
      {current && <form className="space-y-3" onSubmit={event => {
        event.preventDefault();
        if (!save.isPending) save.mutate(current);
      }}>
        <div className="w-64 max-w-full">
          <Select value={current.mode} items={options} disabled={save.isPending} onValueChange={mode => {
            if (mode === "official" || mode === "mirror" || mode === "local") setDraft({ ...current, mode });
          }}>
            <SelectTrigger aria-label={title} className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {current.mode === "mirror" && <div className="space-y-2">
          <Label htmlFor={id}>{t("lexorder.model_source_mirror")}</Label>
          <Input id={id} value={current.mirror} placeholder={DEFAULT_MODEL_MIRROR} disabled={save.isPending}
            onChange={event => setDraft({ ...current, mirror: event.target.value })} />
        </div>}
        {current.mode === "local" && <div className="space-y-2">
          <Label htmlFor={id}>{t("lexorder.model_source_directory")}</Label>
          <div className="flex items-center gap-2">
            <Input id={id} value={current.directory} disabled={save.isPending} required
              onChange={event => setDraft({ ...current, directory: event.target.value })} />
            {isDesktopRuntime() && <Button type="button" variant="outline" disabled={save.isPending}
              onClick={() => void chooseFolder()}>{t("lexorder.model_source_browse")}</Button>}
          </div>
          <p className="text-sm text-muted-foreground">{t("lexorder.model_source_local_hint")}</p>
        </div>}
        <Button type="submit" variant="secondary" disabled={save.isPending}>{t("common.save")}</Button>
      </form>}
    </LayoutSectionItem>
  </LayoutSection>;
}
