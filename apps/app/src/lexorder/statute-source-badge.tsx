import { Badge } from "@/components/ui/badge";
import { t } from "@/i18n";

export function StatuteSourceBadge({ kind = "bundled", effectiveFromBasis, officialValidity }: {
  kind?: "bundled" | "community" | "verified";
  effectiveFromBasis?: "stated" | "publication";
  /** The data source's label; anything but 有效 is shown prominently. */
  officialValidity?: "有效" | "已修改" | "已废止" | "尚未生效";
}) {
  return <>
    {officialValidity && officialValidity !== "有效" && <Badge variant="destructive">{t(`lexorder.statutes_validity.${officialValidity}`)}</Badge>}{" "}
    <Badge variant="outline">{t(`lexorder.statutes_source_${kind}`)}</Badge>
    {effectiveFromBasis === "publication" && <span className="text-xs text-muted-foreground"> {t("lexorder.statutes_effective_unstated")}</span>}
  </>;
}
