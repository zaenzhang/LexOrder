import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { t } from "@/i18n";
import {
  LayoutSection, LayoutSectionHeader, LayoutSectionItem, LayoutSectionItemDescription,
  LayoutSectionItemHeader, LayoutSectionItemHeaderActions, LayoutSectionItemTitle, LayoutSectionTitle,
} from "@/react-app/domains/settings/settings-layout";

type StatuteLibrarySettings = { directory: string | null };
const path = "/statutes/settings";

export function StatuteLibrarySection({ client }: { client: LegalworkServerClient }) {
  const queryClient = useQueryClient();
  const queryKey = ["lexorder-statute-settings", client.baseUrl];
  const query = useQuery({ queryKey, queryFn: ({ signal }) => client.lexorder<StatuteLibrarySettings>(path, { signal }) });
  const [draft, setDraft] = useState<string | null>(null);
  const directory = draft ?? query.data?.directory ?? "";
  const save = useMutation({
    mutationFn: () => client.lexorder<StatuteLibrarySettings>(path, { method: "PUT", body: { directory: directory.trim() || null } }),
    onSuccess: value => {
      queryClient.setQueryData(queryKey, value);
      setDraft(null);
    },
    onError: error => toast.error(t("lexorder.statutes_save_error"), { description: error.message }),
  });
  const title = t("lexorder.statutes_directory");
  return <LayoutSection>
    <LayoutSectionHeader><LayoutSectionTitle>{t("lexorder.statutes_title")}</LayoutSectionTitle></LayoutSectionHeader>
    <LayoutSectionItem>
      <LayoutSectionItemHeader>
        <LayoutSectionItemTitle>{title}</LayoutSectionItemTitle>
        <LayoutSectionItemDescription>{t("lexorder.statutes_directory_description")}</LayoutSectionItemDescription>
        <LayoutSectionItemDescription>{t("lexorder.cite_check.library")}</LayoutSectionItemDescription>

        <LayoutSectionItemHeaderActions>
          <form className="flex items-center gap-2" onSubmit={event => {
            event.preventDefault();
            if (!save.isPending) save.mutate();
          }}>
            <Input aria-label={title} className="w-64 max-w-full" value={directory} disabled={save.isPending}
              onChange={event => setDraft(event.target.value)} />
            <Button type="submit" variant="secondary" disabled={save.isPending}>{t("common.save")}</Button>
          </form>
        </LayoutSectionItemHeaderActions>
      </LayoutSectionItemHeader>
      {query.isError && <p role="alert" className="text-sm text-destructive">{t("lexorder.statutes_load_error")}</p>}
    </LayoutSectionItem>
  </LayoutSection>;
}
