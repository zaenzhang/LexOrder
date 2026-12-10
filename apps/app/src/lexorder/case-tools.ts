import { createContext, useContext } from "react";
import { create } from "zustand";
import type { LegalworkServerClient, LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { workspaceCaseToolRoute, workspaceReviewsRoute, type CaseToolWorkspace } from "@/react-app/shell/workspace-routes";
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
  /** Home starter cards from the matter's jurisdiction profile; omitted shows every tool. */
  starters?: readonly string[];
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
  chronologyViewId?: string;
  chronologyShow?: "review" | "undated" | "outside" | "key";
  chronologyEventId?: string;
  openDocument?: boolean;
  calendar?: { itemId: string; day: string };
};
/** Set by the "Calculate deadline" card; the SMS and deadlines workspace opens its calculator and clears it. */
export const useManualDeadlineRequest = create<{ pending: boolean }>(() => ({ pending: false }));
export type CaseToolOrigin = { href: string; triggerId?: string; fileFocusKey?: string; practice?: boolean; returnAction?: ActiveCaseTool };

export function caseToolRouteInput(search: string): CaseToolContext {
  const query = new URLSearchParams(search);
  const path = query.get("file");
  const timeline = query.get("timeline"), show = query.get("show"), event = query.get("event");
  return {
    sessionId: query.get("session") || undefined,
    reportId: query.get("report") || undefined,
    smsId: query.get("sms") || undefined,
    candidateId: query.get("candidate") || undefined,
    document: path ? { path, expectedSha256: query.get("sha256") || undefined } : undefined,
    chronologyViewId: timeline || undefined,
    chronologyShow: timeline && (show === "review" || show === "undated" || show === "outside" || show === "key") ? show : undefined,
    chronologyEventId: timeline && event ? event : undefined,
  };
}

export type CaseToolRequest = { id: number; tool: CaseTool; context: CaseToolContext; origin: CaseToolOrigin; intent: "open" | "route" };
export type CaseToolScope = CaseToolContext & { projectId: string; workspaceId: string; client: LegalworkServerClient };
export type ActiveCaseTool = CaseToolRequest & { scope: CaseToolScope; open: boolean; blocked?: boolean; entered?: boolean };
type ScopedFile = { id: number; scope: CaseToolScope; entry: LegalworkWorkspaceDirectoryEntry; focusTargetId?: string; actionId?: number };
type State = {
  request: CaseToolRequest | null;
  active: ActiveCaseTool | null;
  file: ScopedFile | null;
  entries: ActiveCaseTool[];
};
let sequence = 0;
export const useCaseTools = create<State>(() => ({ request: null, active: null, file: null, entries: [] }));
export const CaseToolChatContext = createContext<CaseToolContext | null>(null);
export const useCaseToolChatContext = () => useContext(CaseToolChatContext);
export function isBoundCaseToolContext(context: CaseToolContext) {
  return Boolean(context.projectId || context.workspaceId || context.serverUrl || context.credentialScope || context.sessionId
    || context.document || context.reportId || context.smsId || context.candidateId || context.calendar
    || context.chronologyViewId || context.chronologyShow || context.chronologyEventId);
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
export function requestCaseTool(tool: CaseTool, context: CaseToolContext, origin = caseToolOrigin(), intent: CaseToolRequest["intent"] = "open") {
  useCaseTools.setState({ request: { id: ++sequence, tool, context, origin, intent } });
}
export function setActiveCaseTool(active: ActiveCaseTool | null, extra: Partial<Pick<State, "request" | "file">> = {}) {
  useCaseTools.setState(state => ({ ...extra, active,
    entries: active && isCaseToolWorkspace(active.tool)
      ? [...state.entries.filter(entry => entry.id !== active.id), active] : state.entries,
  }));
}
export function updateCaseToolEntry(id: number, update: (entry: ActiveCaseTool) => ActiveCaseTool) {
  useCaseTools.setState(state => {
    const entry = state.entries.find(entry => entry.id === id);
    if (!entry || entry.blocked) return state;
    const next = update(entry);
    return { entries: state.entries.map(entry => entry.id === id ? next : entry), active: state.active?.id === id ? next : state.active };
  });
}
export function sameCaseToolTarget(left: CaseToolContext, right: CaseToolContext) {
  return left.sessionId === right.sessionId && left.reportId === right.reportId
    && left.document?.path === right.document?.path && left.document?.expectedSha256 === right.document?.expectedSha256
    && left.smsId === right.smsId && left.candidateId === right.candidateId
    && left.chronologyViewId === right.chronologyViewId && left.chronologyShow === right.chronologyShow
    && left.chronologyEventId === right.chronologyEventId;
}
function hasExplicitCaseToolTarget(context: CaseToolContext) {
  return Boolean(context.reportId || context.document || context.smsId || context.candidateId || context.smsText
    || context.chronologyViewId || context.chronologyShow || context.chronologyEventId);
}
export function resumableCaseTool(request: CaseToolRequest, scope: CaseToolScope) {
  if (!isCaseToolWorkspace(request.tool)) return undefined;
  const exact = request.intent === "route" || hasExplicitCaseToolTarget(request.context);
  return useCaseTools.getState().entries.slice().reverse().find(entry => entry.tool === request.tool && !entry.blocked
    && sameCaseToolScope(entry.scope, scope)
    && (request.tool !== "cite" || scope.sessionId || !entry.scope.sessionId)
    && (exact ? sameCaseToolTarget(entry.scope, scope) && (request.intent === "route" || entry.scope.smsText === scope.smsText)
      : (!scope.sessionId || entry.scope.sessionId === scope.sessionId) && (request.tool !== "chronology"
        || (!entry.scope.chronologyViewId && !entry.scope.chronologyShow && !entry.scope.chronologyEventId))));
}
export function openCaseTool(request: CaseToolRequest, scope: CaseToolScope) {
  if (useCaseTools.getState().request?.id !== request.id) return false;
  if ((request.context.projectId && request.context.projectId !== scope.projectId)
    || (request.context.workspaceId && request.context.workspaceId !== scope.workspaceId)
    || (request.context.serverUrl && request.context.serverUrl !== scope.client.baseUrl)
    || (request.context.credentialScope && request.context.credentialScope !== scope.client.credentialScope)) return false;
  const previous = resumableCaseTool(request, scope);
  const generic = request.intent === "open" && !hasExplicitCaseToolTarget(request.context);
  const resumedScope = previous && generic ? { ...previous.scope, client: scope.client } : scope;
  setActiveCaseTool({ ...request, id: previous ? previous.id : request.id, scope: resumedScope, open: true }, { request: null });
  return true;
}
export function requestCaseToolFile(scope: CaseToolScope, entry: LegalworkWorkspaceDirectoryEntry, actionId?: number, focusTargetId?: string) {
  const active = useCaseTools.getState().active;
  if (actionId !== undefined && (!active || active.blocked || active.id !== actionId || !sameCaseToolScope(scope, { projectId: active.scope.projectId, workspaceId: active.scope.workspaceId, client: active.scope.client }))) return false;
  const fixed = { ...entry, ...(entry.sourceLocator ? { sourceLocator: structuredClone(entry.sourceLocator) } : {}) };
  setActiveCaseTool(active ? { ...active, open: isCaseToolWorkspace(active.tool) } : null, { file: { id: ++sequence, scope, entry: fixed, focusTargetId, actionId } });
  return true;
}
export function isCaseToolWorkspace(tool: CaseTool): tool is CaseToolWorkspace { return tool !== "review"; }
export function caseToolRoute(tool: CaseTool, scope: CaseToolScope) {
  if (isCaseToolWorkspace(tool)) return workspaceCaseToolRoute(scope.projectId, tool, scope);
  return workspaceReviewsRoute(scope.projectId, scope.reviewId);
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
    if (document.activeElement === target) {
      // Retained panes can move again while their layout effects settle.
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (target.isConnected && document.activeElement === target) stop();
        else schedule();
      });
    }
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(focus); };
  // The origin can be a route that has to mount again, after the dialog releases focus.
  const observer = new MutationObserver(schedule);
  const deadline = setTimeout(stop, 1500);
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["inert", "hidden"] });
  schedule();
}
