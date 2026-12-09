import { createContext, useCallback, useContext, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { isContentJurisdictionFilter, matchesContentApplicability, type ContentApplicabilityValue, type ContentJurisdictionFilter } from "@legalwork/types/content-applicability";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { useJurisdictionProfile } from "./jurisdiction-profile-client";
import { ContentApplicabilityFilter } from "./library-applicability";

const Context = createContext<{
  filter: ContentJurisdictionFilter; setFilter: (filter: ContentJurisdictionFilter) => void;
  items: ContentApplicabilityValue[];
  register: (id: string, items: readonly ContentApplicabilityValue[] | null) => void;
} | null>(null);
/** With a client, the region filter starts at the effective jurisdiction until the user picks another. */
export function ContentLibraryApplicabilityProvider({ children, client = null }: { children: ReactNode; client?: LegalworkServerClient | null }) {
  const [chosen, setChosen] = useState<ContentJurisdictionFilter | null>(null);
  const profile = useJurisdictionProfile(client);
  const preferred = profile.data ? "jurisdiction:" + profile.data.jurisdiction : "all";
  const [sources, setSources] = useState<Record<string, readonly ContentApplicabilityValue[]>>({});
  const items = useMemo(() => Object.values(sources).flat(), [sources]);
  // A library whose entries are all general would open empty under the user's own region.
  const usable = isContentJurisdictionFilter(preferred) && (!items.length || items.some(item => matchesContentApplicability(item, preferred)));
  const filter = chosen ?? (usable ? preferred : "all");
  const setFilter = useCallback((next: ContentJurisdictionFilter) => setChosen(next), []);
  const register = useCallback((id: string, items: readonly ContentApplicabilityValue[] | null) => setSources(previous => {
    if (items === null) { const next = { ...previous }; delete next[id]; return next; }
    return { ...previous, [id]: items };
  }), []);
  const value = useMemo(() => ({ filter, setFilter, register, items }), [filter, setFilter, register, items]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useContentLibraryApplicability() {
  return useContext(Context);
}
export function useContentApplicabilityItems(items: readonly ContentApplicabilityValue[]) {
  const id = useId();
  const register = useContext(Context)?.register;
  // Collections are projections of live lists, often rebuilt each render. Keep registration stable.
  const serialized = JSON.stringify(items);
  const stableItems = useMemo(() => items, [serialized]);
  useEffect(() => { register?.(id, stableItems); return () => register?.(id, null); }, [id, register, stableItems]);
}
export function LibraryApplicabilityControl({ visible = true }: { visible?: boolean }) {
  const library = useContentLibraryApplicability();
  return library ? <ContentApplicabilityFilter visible={visible} value={library.filter} onChange={library.setFilter} items={library.items} /> : null;
}
