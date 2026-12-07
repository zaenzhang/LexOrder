import { useState } from "react";
import type { LegalJurisdiction } from "@legalwork/types/lexorder-legal-context";
import { normalizeJurisdictionCode } from "@legalwork/types/lexorder-multi-jurisdiction";

export function newMatterLegalContextChoice(forum: LegalJurisdiction | null, laws: readonly string[], entered: string) {
  return {
    forum,
    governingLaw: [...new Set([...laws, ...(entered.trim() ? [entered] : [])].map(normalizeJurisdictionCode))],
    comparative: [],
    asOf: null,
  };
}

export function useNewMatterLegalContext() {
  const [forum, setForum] = useState<LegalJurisdiction | null>(null);
  const [laws, setLaws] = useState<string[]>([]);
  const [enteredLaw, setEnteredLaw] = useState("");
  return {
    forum, setForum, laws, setLaws, enteredLaw, setEnteredLaw,
    choice: newMatterLegalContextChoice(forum, laws, enteredLaw),
    reset() { setForum(null); setLaws([]); setEnteredLaw(""); },
  };
}
