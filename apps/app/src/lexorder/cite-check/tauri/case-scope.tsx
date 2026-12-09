import { createContext, useContext } from "react";
import type { CaseRequests } from "./personal";
export const CitationRequestsContext = createContext<CaseRequests | null>(null);
export function useCaseRequests() { const value = useContext(CitationRequestsContext); if (!value) throw new Error("Citation workspace is not connected"); return value; }
