import { createContext, useContext } from "react";
import { create } from "zustand";
import type { LegalworkServerClient, LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { workspaceCaseToolRoute, workspaceReviewsRoute, workspaceSessionRoute, workspaceViewRoute } from "@/react-app/shell/workspace-routes";
import { caseToolCopy } from "./case-tool-copy";

export type CaseTool = "evidence" | "chronology" | "redaction" | "draft" | "cite" | "sms" | "review";
const caseToolDefinitions: { id: CaseTool; kind: "grid" | "redline" | "summary" }[] = [
  { id: "evidence", kind: "grid" }, { id: "chronology", kind: "summary" },
  { id: "redaction", kind: "redline" }, { id: "draft", kind: "redline" },
  { id: "cite", kind: "summary" }, { id: "sms", kind: "grid" },
];
export const caseTools = caseToolDefinitions.map(tool => ({
  ...tool,
  get title() { return caseToolCopy(tool.id).title; },
  get description() { return caseToolCopy(tool.id).description; },
}));
export type CaseToolContext = {
  projectId?: string;
  serverUrl?: string;
  credentialScope?: string;
  workspaceId?: string;
  sessionId?: string;
  document?: { path: string; expectedSha256?: string };
  reportId?: string;
  reviewId?: string;
  smsId?: string;
  candidateId?: string;
  smsText?: string;
  openDocument?: boolean;
  calendar?: { itemId: string; day: string };
};
export type CaseToolOrigin = { href: string; triggerId?: string; fileFocusKey?: string; practice?: boolean; returnAction?: ActiveCaseTool };
export type CaseToolRequest = { id: number; tool: CaseTool; context: CaseToolContext; origin: CaseToolOrigin };
export type CaseToolScope = CaseToolContext & { projectId: string; workspaceId: string; client: LegalworkServerClient };
export type ActiveCaseTool = CaseToolRequest & { scope: CaseToolScope; open: boolean; blocked?: boolean; entered?: boolean };
type ScopedFile = { id: number; scope: CaseToolScope; entry: LegalworkWorkspaceDirectoryEntry; focusTargetId?: string; actionId?: number };
type State = {
  request: CaseToolRequest | null;
  active: ActiveCaseTool | null;
  file: ScopedFile | null;
};
let sequence = 0;
export const useCaseTools = create<State>(() => ({ request: null, active: null, file: null }));
export const CaseToolChatContext = createContext<CaseToolContext | null>(null);
export const useCaseToolChatContext = () => useContext(CaseToolChatContext);
export function isBoundCaseToolContext(context: CaseToolContext) {
  return Boolean(context.projectId || context.workspaceId || context.serverUrl || context.credentialScope || context.sessionId
    || context.document || context.reportId || context.smsId || context.candidateId || context.calendar);
}

export function caseToolOrigin(triggerId?: string): CaseToolOrigin {
  return { href: caseToolLocationHref(), triggerId };
}
function caseToolLocationHref() {
  // Electron's HashRouter keeps the app path and query inside the URL fragment.
  return window.location.hash.startsWith("#/") ? window.location.hash.slice(1).split("#")[0] : window.location.pathname + window.location.search;
}
export function caseToolCardsId(context: CaseToolContext, directory = false) {
  return `case-tools-${encodeURIComponent(JSON.stringify([directory ? "directory" : context.sessionId ? "session" : "home", context.projectId ?? context.workspaceId ?? "choose", context.sessionId ?? ""]))}`;
}
export function requestCaseTool(tool: CaseTool, context: CaseToolContext, origin = caseToolOrigin()) {
  useCaseTools.setState({ request: { id: ++sequence, tool, context, origin } });
}
export function openCaseTool(request: CaseToolRequest, scope: CaseToolScope) {
  if (useCaseTools.getState().request?.id !== request.id) return false;
  if ((request.context.projectId && request.context.projectId !== scope.projectId)
    || (request.context.workspaceId && request.context.workspaceId !== scope.workspaceId)
    || (request.context.serverUrl && request.context.serverUrl !== scope.client.baseUrl)
    || (request.context.credentialScope && request.context.credentialScope !== scope.client.credentialScope)) return false;
  useCaseTools.setState({ request: null, active: { ...request, scope, open: true } });
  return true;
}
export function requestCaseToolFile(scope: CaseToolScope, entry: LegalworkWorkspaceDirectoryEntry, actionId?: number, focusTargetId?: string) {
  const active = useCaseTools.getState().active;
  if (actionId !== undefined && (!active || active.blocked || active.id !== actionId || !sameCaseToolScope(scope, { projectId: active.scope.projectId, workspaceId: active.scope.workspaceId, client: active.scope.client }))) return false;
  const fixed = { ...entry, ...(entry.sourceLocator ? { sourceLocator: structuredClone(entry.sourceLocator) } : {}) };
  useCaseTools.setState(state => ({ file: { id: ++sequence, scope, entry: fixed, focusTargetId, actionId }, active: state.active ? { ...state.active, open: isCaseToolWorkspace(state.active.tool) } : null }));
  return true;
}
export function isCaseToolWorkspace(tool: CaseTool): tool is "chronology" | "cite" { return tool === "chronology" || tool === "cite"; }
export function caseToolRoute(tool: CaseTool, scope: CaseToolScope) {
  if (isCaseToolWorkspace(tool)) return workspaceCaseToolRoute(scope.projectId, tool, scope);
  if (tool === "review") return workspaceReviewsRoute(scope.projectId, scope.reviewId);
  return scope.sessionId ? workspaceSessionRoute(scope.projectId, scope.sessionId) : workspaceViewRoute(scope.projectId, "tools");
}
export function caseToolTitle(tool: CaseTool) { return caseToolCopy(tool).title; }
export async function readCaseToolDocument(client: LegalworkServerClient, workspaceId: string, path: string) {
  const file = await client.downloadWorkspaceFile(workspaceId, path);
  const hash = await crypto.subtle.digest("SHA-256", file.data);
  return { path, expectedSha256: Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, "0")).join("") };
}
export function sameCaseToolScope(scope: CaseToolScope, current: { projectId: string; workspaceId?: string | null; client?: LegalworkServerClient | null }) {
  return scope.projectId === current.projectId && scope.workspaceId === current.workspaceId
    && scope.client.baseUrl === current.client?.baseUrl && scope.client.credentialScope === current.client?.credentialScope;
}
export function restoreCaseToolFocus(origin: CaseToolOrigin) {
  let frame = 0;
  const stop = () => { observer.disconnect(); clearTimeout(deadline); cancelAnimationFrame(frame); };
  const focus = () => {
    frame = 0;
    if (caseToolLocationHref() !== origin.href) { stop(); return; }
    const trigger = origin.triggerId ? document.getElementById(origin.triggerId) : null;
    const target = trigger?.isConnected && trigger.getClientRects().length ? trigger : origin.fileFocusKey
      ? Array.from(document.querySelectorAll<HTMLButtonElement>("[data-case-file-menu]"))
        .find(element => element.dataset.caseFileMenu === origin.fileFocusKey && element.getClientRects().length) : null;
    if (!target || target.closest("[inert]")) return;
    target.focus();
    if (document.activeElement === target) stop();
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(focus); };
  // The origin can be a route that has to mount again, after the dialog releases focus.
  const observer = new MutationObserver(schedule);
  const deadline = setTimeout(stop, 1500);
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["inert", "hidden"] });
  schedule();
}
