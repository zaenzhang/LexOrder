import { useState, type ReactNode, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { t, currentLocale } from "@/i18n";
import { ContentLibraryApplicabilityProvider, LibraryApplicabilityControl, useContentLibraryApplicability } from "./library-applicability-context";
import { IntegrationLibraryLayoutContext, IntegrationLibrarySearchContext, IntegrationSearch } from "@/react-app/domains/settings/pages/integration-library";

export function contentDiscoveryText(kind: "bundled" | "team") {
  return { zh: { bundled: "随包目录", team: "团队目录" }, en: { bundled: "Bundled catalog", team: "Team catalog" }, de: { bundled: "Mitgelieferter Katalog", team: "Team-Katalog" } }[currentLocale()][kind];
}

/** Discovery owns its search and scope, so closing it restores the original library. */
type DiscoveryProps = { title: string; onClose: () => void; children: (query: string) => ReactNode; returnFocus?: RefObject<HTMLButtonElement | null>; searchLabel?: string; active?: boolean; focusNestedDialogs?: boolean };
export function ContentDiscoveryDialog(props: DiscoveryProps) {
  return <ContentLibraryApplicabilityProvider><DiscoveryContent {...props} /></ContentLibraryApplicabilityProvider>;
}

function DiscoveryContent({ title, onClose, children, returnFocus, searchLabel, active = true, focusNestedDialogs = false }: DiscoveryProps) {
  const [query, setQuery] = useState("");
  const applicability = useContentLibraryApplicability();
  return <Dialog open={active} onOpenChange={open => { if (active && !open) onClose(); }}>
    <DialogContent keepMounted focusNestedDialogs={focusNestedDialogs} finalFocus={active ? returnFocus : false} className="flex max-h-[88dvh] min-h-0 flex-col sm:max-w-2xl">
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription className="sr-only">{title}</DialogDescription></DialogHeader>
      <IntegrationLibraryLayoutContext.Provider value={{ actions: null, search: null, source: "all" }}>
        <IntegrationSearch value={query} onChange={setQuery} label={searchLabel ?? t("workflows.search")} />
        <LibraryApplicabilityControl visible={active} />
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <IntegrationLibrarySearchContext.Provider value={{ query, hasOtherResults: false, applicabilityFilter: applicability?.filter ?? "all" }}>{children(query)}</IntegrationLibrarySearchContext.Provider>
        </div>
      </IntegrationLibraryLayoutContext.Provider>
      <DialogFooter><Button variant="outline" onClick={onClose}>{t("common.close")}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
