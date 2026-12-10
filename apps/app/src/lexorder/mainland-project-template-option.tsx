import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { mainlandCivilProjectTemplate } from "@legalwork/types/workspace";
import { useProjectTemplateCatalog } from "@/react-app/domains/workspace/project-template-catalog";
import { useJurisdictionProfile } from "./jurisdiction-profile-client";

const templateId = "lexorder_civil_commercial";

/** Offers the civil and commercial matter template where the chosen forum's profile names it as its template. */
export function MainlandProjectTemplateOption({ client, forum, onSelect, disabled }: {
  client: LegalworkServerClient | null;
  forum: string | null | undefined;
  onSelect: (id: string) => void;
  disabled: boolean;
}) {
  const catalog = useProjectTemplateCatalog(client);
  const profile = useJurisdictionProfile(forum ? client : null, { jurisdiction: forum });
  const [failed, setFailed] = useState(false);
  if (profile.data?.practice.matterTemplate !== templateId) return null;
  if (!catalog.ready || catalog.data?.templates.some(template => template.id === templateId)) return null;
  return <div className="space-y-1">
    <Button type="button" variant="link" size="sm" disabled={disabled || catalog.saving} onClick={() => {
      setFailed(false);
      void catalog.save(current => ({ ...current, templates: [...current.templates, mainlandCivilProjectTemplate()] }))
        .then(() => onSelect(templateId)).catch(() => setFailed(true));
    }}>{t("lexorder.common_region.add_template")}</Button>
    {failed && <p role="alert" className="text-xs text-destructive">{t("projects.templates.load_failed")}</p>}
  </div>;
}
