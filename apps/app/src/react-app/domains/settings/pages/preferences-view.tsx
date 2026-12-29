/** @jsxImportSource react */
import type { ReactNode } from "react";
import { Switch } from "@/components/ui/switch";

import { t } from "@/i18n";
import { useOrgPolicy } from "../../connections/org-policy";
import { OrgPolicyNote } from "../../connections/org-policy-ui";

import {
  LayoutSection,
  LayoutSectionDescription,
  LayoutSectionHeader,
  LayoutSectionItem,
  LayoutSectionItemDescription,
  LayoutSectionItemHeader,
  LayoutSectionItemHeaderActions,
  LayoutSectionItemTitle,
  LayoutSectionTitle,
  LayoutStack,
} from "../settings-layout";

export type PreferencesViewProps = {
  destinationsView?: ReactNode;
  busy: boolean;
  showThinking: boolean;
  onToggleShowThinking: () => void;
  autoCompactContext: boolean;
  autoCompactContextBusy: boolean;
  onToggleAutoCompactContext: () => void;
  modelCatalogUpdatesEnabled: boolean;
  modelCatalogUpdatesBusy: boolean;
  modelCatalogUpdatesError: string | null;
  onToggleModelCatalogUpdates: () => void;
};

export function PreferencesView(props: PreferencesViewProps) {
  return (
    <LayoutStack>
      <LayoutSection>
        <LayoutSectionHeader>
          <LayoutSectionTitle>{t("settings.privacy_title")}</LayoutSectionTitle>
          <LayoutSectionDescription>{t("settings.privacy_section_desc")}</LayoutSectionDescription>
        </LayoutSectionHeader>

        <LayoutSectionItem>
          <LayoutSectionItemHeader>
            <LayoutSectionItemTitle>{t("settings.model_catalog_updates")}</LayoutSectionItemTitle>
            <LayoutSectionItemDescription>
              {props.modelCatalogUpdatesError ?? t("settings.model_catalog_updates_desc")}
            </LayoutSectionItemDescription>
            <LayoutSectionItemHeaderActions>
              <Switch
                aria-label={t("settings.model_catalog_updates")}
                checked={props.modelCatalogUpdatesEnabled}
                disabled={props.busy || props.modelCatalogUpdatesBusy}
                onCheckedChange={props.onToggleModelCatalogUpdates}
              />
            </LayoutSectionItemHeaderActions>
          </LayoutSectionItemHeader>
        </LayoutSectionItem>
      </LayoutSection>
      {props.destinationsView}
    </LayoutStack>
  );
}
