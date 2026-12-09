import { useState } from "react";
import type { LegalJurisdiction } from "@legalwork/types/lexorder-legal-context";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import {
  LayoutSection, LayoutSectionHeader, LayoutSectionItem, LayoutSectionItemDescription,
  LayoutSectionItemHeader, LayoutSectionItemHeaderActions, LayoutSectionItemTitle, LayoutSectionTitle,
} from "@/react-app/domains/settings/settings-layout";
import { readLegacyLegalPreference, discardLegacyLegalPreference } from "./default-legal-context-store";
import { usePersonalLegalPreference, useSavePersonalLegalPreference } from "./personal-preferences-client";
import { JurisdictionSelect } from "./jurisdiction-select";
import { JurisdictionProfileSummary } from "./jurisdiction-profile-summary";

function PreferenceSection({ client }: { client: LegalworkServerClient | null }) {
  const query = usePersonalLegalPreference(client);
  const save = useSavePersonalLegalPreference(client);
  const [draft, setDraft] = useState<LegalJurisdiction | null | undefined>();
  const [legacy, setLegacy] = useState(readLegacyLegalPreference);
  const view = query.data;
  const title = t("lexorder.default_jurisdiction");
  const disabled = !view?.writable || save.isPending;
  const commit = (forum: LegalJurisdiction | null, hasOwnForum: boolean) => {
    if (!view || disabled) return;
    save.mutate({ forum, hasOwnForum, expectedRevision: view.revision }, { onSuccess: () => {
      setDraft(undefined);
      discardLegacyLegalPreference();
      setLegacy(undefined);
    } });
  };
  return <LayoutSection>
    <LayoutSectionHeader><LayoutSectionTitle>{title}</LayoutSectionTitle></LayoutSectionHeader>
    <LayoutSectionItem>
      <LayoutSectionItemHeader>
        <LayoutSectionItemTitle>{title}</LayoutSectionItemTitle>
        <LayoutSectionItemDescription>{t("lexorder.default_jurisdiction_description")}</LayoutSectionItemDescription>
        <LayoutSectionItemHeaderActions>
          <div className="w-72 max-w-full space-y-2">
            {view && <>
              <JurisdictionSelect value={draft === undefined ? view.forum : draft} onChange={value => { setDraft(value); save.reset(); }} label={title} disabled={disabled} />
              <p className="text-xs text-muted-foreground">{t("lexorder.common_region.origin." + view.source)}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" disabled={disabled || (draft === undefined && view.hasOwnForum)} onClick={() => commit(draft === undefined ? view.forum : draft, true)}>{t("common.save")}</Button>
                {view.hasOwnForum && <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => commit(null, false)}>{t("lexorder.use_firm_jurisdiction_defaults")}</Button>}
              </div>
              {view.reason && <p className="text-xs text-muted-foreground">{view.reason}</p>}
              {legacy && !view.hasOwnForum && view.revision === 0 && <div className="space-y-1 text-xs text-muted-foreground">
                <p>{t("lexorder.common_region.legacy", { region: legacy.forum ? t("lexorder.jurisdiction." + legacy.forum) : t("lexorder.jurisdiction_unset") })}</p>
                <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => commit(legacy.forum, true)}>{t("lexorder.common_region.adopt_legacy")}</Button>
              </div>}
            </>}
            {query.isPending && client && <p role="status" className="text-xs text-muted-foreground">{t("lexorder.common_region.loading")}</p>}
            {(!client || query.isError) && <p role="alert" className="text-xs text-destructive">{t("lexorder.common_region.unavailable")}</p>}
            {query.isError && <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>{t("lexorder.common_region.retry")}</Button>}
            {save.isError && <p role="alert" className="text-xs text-destructive">{save.error.message} <Button type="button" variant="link" size="sm" onClick={() => void query.refetch()}>{t("common.refresh")}</Button></p>}
            {save.isSuccess && <p role="status" className="text-xs text-muted-foreground">{t("lexorder.common_region.saved")}</p>}
            <JurisdictionProfileSummary client={client} />
          </div>
        </LayoutSectionItemHeaderActions>
      </LayoutSectionItemHeader>
    </LayoutSectionItem>
  </LayoutSection>;
}

export function DefaultLegalContextSection({ client = null }: { client?: LegalworkServerClient | null }) {
  return <PreferenceSection key={JSON.stringify([client?.baseUrl, client?.credentialScope])} client={client} />;
}
