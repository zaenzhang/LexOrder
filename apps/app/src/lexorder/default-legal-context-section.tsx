import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import {
  LayoutSection, LayoutSectionHeader, LayoutSectionItem, LayoutSectionItemDescription,
  LayoutSectionItemHeader, LayoutSectionItemHeaderActions, LayoutSectionItemTitle, LayoutSectionTitle,
} from "@/react-app/domains/settings/settings-layout";
import { useDefaultLegalContext } from "./default-legal-context-store";
import { JurisdictionSelect } from "./jurisdiction-select";

export function DefaultLegalContextSection() {
  const { forum, hasOwnForum, setForum, useOrganizationDefault } = useDefaultLegalContext();
  const title = t("lexorder.default_jurisdiction");
  return <LayoutSection>
    <LayoutSectionHeader><LayoutSectionTitle>{title}</LayoutSectionTitle></LayoutSectionHeader>
    <LayoutSectionItem>
      <LayoutSectionItemHeader>
        <LayoutSectionItemTitle>{t("lexorder.jurisdiction_label")}</LayoutSectionItemTitle>
        <LayoutSectionItemDescription>{t("lexorder.default_jurisdiction_description")}</LayoutSectionItemDescription>
        <LayoutSectionItemHeaderActions>
          <div className="w-64 max-w-full space-y-2">
            {hasOwnForum ? <>
              <JurisdictionSelect value={forum} onChange={setForum} label={title} />
              <Button type="button" variant="ghost" size="sm" onClick={useOrganizationDefault}>{t("lexorder.use_firm_jurisdiction_defaults")}</Button>
            </> : <>
              <p className="text-xs text-[var(--lw-text-secondary)]">
                {t("lexorder.firm_jurisdiction_default_description")}
              </p>
              <Button type="button" variant="outline" size="sm" onClick={() => setForum(forum)}>{t("lexorder.set_personal_jurisdiction_default")}</Button>
            </>}
          </div>
        </LayoutSectionItemHeaderActions>
      </LayoutSectionItemHeader>
    </LayoutSectionItem>
  </LayoutSection>;
}
