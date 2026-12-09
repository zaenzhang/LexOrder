/** The actual Tauri citation workspace, with LegalWork server/viewer adapters. */
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import type { LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import type { CiteCheckScope } from "./cite-check-client";
import { CaseCiteCheck } from "./tauri/cite-check";
import { createCitationRequests } from "./tauri/requests";
import { CitationRequestsContext, CiteServerClientContext } from "./tauri/case-scope";
import { LeaveGate } from "./tauri/leave-gate";
import { WorkbenchLeaveContext, WorkbenchLeaveDialog } from "./tauri/workbench-leave";
import "./tauri/cite-review.css";

export type CiteCheckWorkbenchProps = CiteCheckScope & {
  active?: boolean; initialReportId?: string;
  onReportSaved?: (reportId: string) => void | Promise<void>;
  onReportSelect?: (reportId: string) => void;
  onOpenSource?: (entry: LegalworkWorkspaceDirectoryEntry, focusTargetId?: string) => void;
  onLeaveGuard?: (guard: ((action: () => void) => void) | null) => void;
};
export function CiteCheckWorkbench(props: CiteCheckWorkbenchProps) {
  const key = JSON.stringify([props.client.baseUrl, props.client.credentialScope, props.workspaceId, props.sessionId]);
  return <ScopedWorkbench key={key} {...props} />;
}
function ScopedWorkbench(props: CiteCheckWorkbenchProps) {
  const callbacks = useRef(props); callbacks.current = props;
  const gate = useMemo(() => new LeaveGate(), []);
  const api = useMemo(() => {
    const host = createCitationRequests(props, {
      onReportSaved: id => callbacks.current.onReportSaved?.(id), onReportSelect: id => callbacks.current.onReportSelect?.(id),
      onOpenSource: (entry, focus) => callbacks.current.onOpenSource?.(entry, focus),
    }, props.initialReportId);
    return { ...host, writeCase: <T,>(...args: Parameters<typeof host.writeCase<T>>) => gate.write(() => host.writeCase<T>(...args)),
      personal: { ...host.personal, upload: (...args: Parameters<typeof host.personal.upload>) => gate.write(() => host.personal.upload(...args)) } };
  }, [props.client.baseUrl, props.client.credentialScope, props.workspaceId, props.sessionId, gate]);
  useLayoutEffect(() => {
    api.activate();
    return () => api.dispose();
  }, [api]);
  useEffect(() => {
    callbacks.current.onLeaveGuard?.(action => { void gate.request(action); });
    const warn = (event: BeforeUnloadEvent) => { if (gate.state.dirty || gate.state.busy || gate.state.readback) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => { callbacks.current.onLeaveGuard?.(null); window.removeEventListener("beforeunload", warn); };
  }, [api, gate]);
  return <WorkbenchLeaveContext.Provider value={gate}><CitationRequestsContext.Provider value={api}><CiteServerClientContext.Provider value={props.client}>
    <CaseCiteCheck matter={{ id: props.workspaceId, title: "", internalCode: "" }} workspace={{ id: props.workspaceId, folder: null }} manuscriptWorkflow initialReportId={props.initialReportId} active={props.active} />
    <WorkbenchLeaveDialog gate={gate} active={props.active} />
  </CiteServerClientContext.Provider></CitationRequestsContext.Provider></WorkbenchLeaveContext.Provider>;
}
