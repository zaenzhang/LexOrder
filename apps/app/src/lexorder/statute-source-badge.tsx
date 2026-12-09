import { Badge } from "@/components/ui/badge";
import { t } from "@/i18n";

export function StatuteSourceBadge({ kind = "bundled" }: { kind?: "bundled" | "community" | "verified" }) {
  return <Badge variant="outline">{t(`lexorder.statutes_source_${kind}`)}</Badge>;
}
