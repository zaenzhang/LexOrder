import { useState } from "react";
import { X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { deadlineLegalContextKey } from "./deadlines/deadline-client";
import { getLegalContext } from "./legal-context-client";
import { useJurisdictionProfile } from "./jurisdiction-profile-client";

const storageKey = (workspaceId: string, region: string) => `lexorder.practice-region-notice:${workspaceId}:${region}`;

function dismissed(key: string) {
  try { return localStorage.getItem(key) === "1"; } catch { return false; }
}

/** A changed practice region never changes a matter; it only tells the user which jurisdiction still applies here. */
export function PracticeRegionNotice({ client, workspaceId }: { client: LegalworkServerClient; workspaceId: string }) {
  const region = useJurisdictionProfile(client).data?.jurisdiction;
  const forum = useQuery({
    queryKey: deadlineLegalContextKey(client, workspaceId),
    queryFn: ({ signal }) => getLegalContext(client, workspaceId, signal),
  }).data?.context.forum;
  const [closed, setClosed] = useState<string[]>([]);
  if (!region || !forum || region === forum) return null;
  const key = storageKey(workspaceId, region);
  if (closed.includes(key) || dismissed(key)) return null;
  return <div role="status" className="flex items-center gap-1 text-xs text-muted-foreground">
    <span>{t("lexorder.practice_region_notice", {
      region: t("lexorder.jurisdiction." + region), forum: t("lexorder.jurisdiction." + forum),
    })}</span>
    <Button type="button" variant="ghost" size="icon-sm" aria-label={t("common.close")} onClick={() => {
      try { localStorage.setItem(key, "1"); } catch { /* Closing still works for this view. */ }
      setClosed(current => [...current, key]);
    }}><X aria-hidden /></Button>
  </div>;
}
