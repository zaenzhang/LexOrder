import { t } from "@/i18n";
import {
  LayoutSection, LayoutSectionHeader, LayoutSectionItem, LayoutSectionItemDescription,
  LayoutSectionItemHeader, LayoutSectionItemHeaderActions, LayoutSectionItemTitle, LayoutSectionTitle,
} from "@/react-app/domains/settings/settings-layout";
import { useDefaultLegalContext } from "./default-legal-context-store";
import { JurisdictionSelect } from "./jurisdiction-select";

export function DefaultLegalContextSection() {
  const { forum, setForum } = useDefaultLegalContext();
  const title = t("lexorder.default_jurisdiction");
  return <LayoutSection>
    <LayoutSectionHeader><LayoutSectionTitle>{title}</LayoutSectionTitle></LayoutSectionHeader>
    <LayoutSectionItem>
      <LayoutSectionItemHeader>
        <LayoutSectionItemTitle>{t("lexorder.jurisdiction_label")}</LayoutSectionItemTitle>
        <LayoutSectionItemDescription>{t("lexorder.default_jurisdiction_description")}</LayoutSectionItemDescription>
        <LayoutSectionItemHeaderActions>
          <div className="w-64 max-w-full"><JurisdictionSelect value={forum} onChange={setForum} label={title} /></div>
        </LayoutSectionItemHeaderActions>
      </LayoutSectionItemHeader>
    </LayoutSectionItem>
  </LayoutSection>;
}
