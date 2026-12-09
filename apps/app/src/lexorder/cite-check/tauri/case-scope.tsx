import { createContext, useContext } from "react";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { CaseRequests } from "./personal";
export const CitationRequestsContext = createContext<CaseRequests | null>(null);
export const CiteWorkspaceActiveContext = createContext(true);
export const useCiteWorkspaceActive = () => useContext(CiteWorkspaceActiveContext);
export function useCaseRequests() { const value = useContext(CitationRequestsContext); if (!value) throw new Error("Citation workspace is not connected"); return value; }
/** The server connection, for host features such as the case library next to a statute. */
export const CiteServerClientContext = createContext<LegalworkServerClient | null>(null);
