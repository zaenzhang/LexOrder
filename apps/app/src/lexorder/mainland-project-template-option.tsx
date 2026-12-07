import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { mainlandCivilProjectTemplate } from "@legalwork/types/workspace";
import { useProjectTemplateCatalog } from "@/react-app/domains/workspace/project-template-catalog";

export function MainlandProjectTemplateOption({ client, onSelect, disabled }: {
  client: LegalworkServerClient | null;
  onSelect: (id: string) => void;
  disabled: boolean;
}) {
  const catalog = useProjectTemplateCatalog(client);
  const [failed, setFailed] = useState(false);
  if (!catalog.ready || catalog.data?.templates.some(template => template.id === "lexorder_civil_commercial")) return null;
  return <div className="space-y-1">
    <Button type="button" variant="link" size="sm" disabled={disabled || catalog.saving} onClick={() => {
      setFailed(false);
      void catalog.save(current => ({ ...current, templates: [...current.templates, mainlandCivilProjectTemplate()] }))
        .then(() => onSelect("lexorder_civil_commercial")).catch(() => setFailed(true));
    }}>{t("lexorder.common_region.add_template")}</Button>
    {failed && <p role="alert" className="text-xs text-destructive">{t("projects.templates.load_failed")}</p>}
  </div>;
}
