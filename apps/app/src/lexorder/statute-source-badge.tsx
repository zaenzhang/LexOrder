import { Badge } from "@/components/ui/badge";
import { t } from "@/i18n";

export function StatuteSourceBadge({ kind = "bundled", effectiveFromBasis }: {
  kind?: "bundled" | "community" | "verified";
  effectiveFromBasis?: "stated" | "publication";
}) {
  return <>
    <Badge variant="outline">{t(`lexorder.statutes_source_${kind}`)}</Badge>
    {effectiveFromBasis === "publication" && <span className="text-xs text-muted-foreground"> {t("lexorder.statutes_effective_unstated")}</span>}
  </>;
}
