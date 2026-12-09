import { useState } from "react";
import type { LegalJurisdiction } from "@legalwork/types/lexorder-legal-context";
import { normalizeJurisdictionCode } from "@legalwork/types/lexorder-multi-jurisdiction";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { usePersonalLegalPreference } from "./personal-preferences-client";

export function newMatterLegalContextChoice(forum: LegalJurisdiction | null, laws: readonly string[], entered: string) {
  return {
    forum,
    governingLaw: [...new Set([...laws, ...(entered.trim() ? [entered] : [])].map(normalizeJurisdictionCode))],
    comparative: [],
    asOf: null,
  };
}

export function useNewMatterLegalContext(client: LegalworkServerClient | null = null) {
  const preference = usePersonalLegalPreference(client);
  const [selectedForum, setForum] = useState<LegalJurisdiction | null | undefined>(undefined);
  const forum = selectedForum === undefined ? preference.data?.forum ?? null : selectedForum;
  const [laws, setLaws] = useState<string[]>([]);
  const [enteredLaw, setEnteredLaw] = useState("");
  return {
    forum, setForum, laws, setLaws, enteredLaw, setEnteredLaw,
    choice: { ...newMatterLegalContextChoice(forum, laws, enteredLaw),
      forum: selectedForum === undefined && !preference.data ? undefined : forum },
    reset() { setForum(undefined); setLaws([]); setEnteredLaw(""); },
  };
}
