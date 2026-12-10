/** @jsxImportSource react */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Library, X } from "lucide-react";
import type { LawDataStatus, LawDataUpdate } from "@legalwork/types/lexorder-law-data";

import type { LegalworkServerClient } from "../../../../app/lib/legalwork-server";
import { t } from "../../../../i18n";
import { useLocale } from "../../../../i18n/use-locale";

/** Catalog version whose notice the user closed; a newer catalog shows the card again. */
const DISMISSED_KEY = "lexorder.lawDataNoticeDismissed";
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
/** While the server downloads a newer catalog in the background, ask again shortly for its result. */
const REFRESHING_RECHECK_MS = 15_000;

/** A pack's short name: a local pack's region, otherwise its title before any bracketed note. */
export function lawDataUpdateName(update: Pick<LawDataUpdate, "title" | "region">): string {
  return update.region || update.title.split(/[（(]/u)[0].trim() || update.title;
}

function readDismissed(): string | null {
  try { return window.localStorage.getItem(DISMISSED_KEY); } catch { return null; }
}

/**
 * Card under the sidebar navigation, beside the app update card, when the law data catalog has newer content for
 * installed packs. Opens Settings > Statute library; closing it hides it until the next catalog version.
 */
export function SidebarLawDataBadge({ client, onOpenLawDataSettings }: { client: LegalworkServerClient; onOpenLawDataSettings: () => void }) {
  const locale = useLocale();
  const [dismissed, setDismissed] = React.useState(readDismissed);
  const status = useQuery({
    queryKey: ["lexorder-law-data", client.baseUrl, "status"],
    queryFn: ({ signal }) => client.lexorder<LawDataStatus>("/law-data/status", { signal }),
    refetchInterval: query => query.state.data?.refreshing ? REFRESHING_RECHECK_MS : CHECK_INTERVAL_MS,
    refetchOnWindowFocus: true,
    retry: false,
  }).data;
  const version = status?.catalogVersion;
  if (!status?.updates.length || !version || dismissed === version) return null;
  const names = new Intl.ListFormat(locale, { type: "conjunction" }).format([...new Set(status.updates.map(lawDataUpdateName))]);
  const dismiss = () => {
    setDismissed(version);
    try { window.localStorage.setItem(DISMISSED_KEY, version); } catch { /* Hidden for this window only. */ }
  };

  return (
    <div className="mt-auto px-2 pt-2 mac:titlebar-no-drag">
      <div className="group relative rounded-lg border border-[color:var(--glass-border)] bg-sidebar-accent transition-colors mac:bg-black/5 mac:hover:bg-black/10 dark:mac:bg-white/10 dark:mac:hover:bg-white/15">
        <button type="button" onClick={onOpenLawDataSettings} className="flex w-full items-center gap-2 p-3 pr-8 text-left">
          <Library className="size-4 shrink-0 text-sidebar-accent-foreground" strokeWidth={2.5} />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium text-sidebar-accent-foreground">{t("lexorder.law_data.notice_title", { version })}</div>
            <div className="truncate text-xs text-sidebar-foreground/70" title={names}>{names}</div>
          </div>
        </button>
        <button
          type="button"
          aria-label={t("sidebar.update_dismiss")}
          title={t("sidebar.update_dismiss")}
          onClick={dismiss}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-sidebar-foreground/50 hover:text-sidebar-foreground"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
