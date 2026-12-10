import { isProjectView, type ProjectView } from "../domains/session/panel/project-view";
import type { SettingsTab } from "../../app/types";

export type ComposerToolSection = "workflows" | "skills" | "integrations";
export type ComposerSettingsSection = ComposerToolSection | "plugins" | "connectors" | "providers" | "account";

export type IntegrationsSection = "all" | "mcp" | "plugins" | "storage";

/** Integrations are a page of the App library; a section opens it on that part. */
export function integrationsRoute(section?: IntegrationsSection) {
  return `/apps?view=integrations${section && section !== "all" ? `&section=${section}` : ""}`;
}

export function integrationsSectionFromSearch(search: string): IntegrationsSection {
  const section = new URLSearchParams(search).get("section");
  return section === "mcp" || section === "plugins" || section === "storage" ? section : "all";
}

export function composerSettingsPath(section: ComposerSettingsSection) {
  switch (section) {
    case "workflows": return "/workflows";
    case "integrations": return integrationsRoute();
    case "plugins": return integrationsRoute("plugins");
    case "connectors": return integrationsRoute("mcp");
    case "skills": return "/settings/workflows/skills";
    case "providers": return "/settings/ai";
    case "account": return "/settings/account";
  }
}

export function homeRoute(projectId?: string | null) {
  const project = projectId?.trim();
  return project ? `/home?project=${encodeURIComponent(project)}` : "/home";
}

export function homeProjectIdFromSearch(search: string) {
  return new URLSearchParams(search).get("project")?.trim() || null;
}

/** Home owns its project selection. A legacy chat URL needs a known session owner. */
export function workdayProjectForRoute(pathname: string, context: {
  homeProjectId?: string | null;
  routeWorkspaceId?: string | null;
  chatOwnerId?: string | null;
}): string | null {
  if (context.homeProjectId !== undefined) return context.homeProjectId;
  if (pathname.startsWith("/workspace/") && !sessionMainPage(pathname)) return context.routeWorkspaceId ?? null;
  if (/^\/session\/[^/]+\/?$/.test(pathname)) return context.chatOwnerId ?? null;
  return null;
}

export function workspaceSessionRoute(workspaceId: string, sessionId?: string | null) {
  const workspace = encodeURIComponent(workspaceId.trim());
  const session = sessionId?.trim();
  return session
    ? `/workspace/${workspace}/session/${encodeURIComponent(session)}`
    : `/workspace/${workspace}/session`;
}

export function wikiWorkspaceRoute(workspaceId: string, sessionId?: string | null) {
  const root = `/wikis/${encodeURIComponent(workspaceId.trim())}`;
  return sessionId?.trim() ? `${root}/session/${encodeURIComponent(sessionId.trim())}` : root;
}

/** Only concrete in-app chat routes may be navigated from agent Markdown. */
export function parseWorkspaceSessionLink(href: string) {
  const match = /^#?(\/workspace\/[\w-]+\/session\/[\w-]+)$/.exec(href.trim());
  return match?.[1] ?? null;
}

/** Last-session restoration belongs only to an empty chat route, never a project page. */
export function isSessionIndexRoute(pathname: string) {
  return /^(?:\/workspace\/[^/]+)?\/session\/?$/.test(pathname);
}

export function workspaceSettingsRoute(
  workspaceId: string,
  tab: SettingsTab | "extensions/mcp" | "extensions/plugins" | string = "general",
) {
  return `/workspace/${encodeURIComponent(workspaceId.trim())}/settings/${tab}`;
}

export function globalSettingsRoute(tab: SettingsTab) {
  return `/settings/${tab}`;
}

export function legacySessionRoute(sessionId?: string | null) {
  const session = sessionId?.trim();
  return session ? `/session/${encodeURIComponent(session)}` : "/session";
}

export function workspaceProjectRoute(workspaceId: string) {
  return `/workspace/${encodeURIComponent(workspaceId.trim())}/project`;
}

export function workspaceTasksRoute(workspaceId: string) {
  return `/workspace/${encodeURIComponent(workspaceId.trim())}/tasks`;
}

export function workspaceReviewsRoute(workspaceId: string, reviewId?: string) {
  return `/workspace/${encodeURIComponent(workspaceId.trim())}/reviews${reviewId ? `?review=${encodeURIComponent(reviewId)}` : ""}`;
}

export function workspaceCalendarRoute(workspaceId: string) { return `/workspace/${encodeURIComponent(workspaceId.trim())}/calendar`; }

export type CaseToolWorkspace = "evidence" | "chronology" | "redaction" | "draft" | "cite" | "sms";

export function caseToolWorkspaceFromPath(pathname: string): CaseToolWorkspace | undefined {
  const tool = /^\/workspace\/[^/]+\/tools\/([^/]+)\/?$/.exec(pathname)?.[1];
  return tool === "evidence" || tool === "chronology" || tool === "redaction" || tool === "draft" || tool === "cite" || tool === "sms" ? tool : undefined;
}

export function workspaceCaseToolRoute(workspaceId: string, tool: CaseToolWorkspace, context: {
  sessionId?: string; reportId?: string; document?: { path: string; expectedSha256?: string }; smsId?: string; candidateId?: string;
  chronologyViewId?: string; chronologyShow?: "review" | "undated" | "outside" | "key"; chronologyEventId?: string;
} = {}) {
  const search = new URLSearchParams();
  if (context.sessionId) search.set("session", context.sessionId);
  if (context.reportId) search.set("report", context.reportId);
  if (context.smsId) search.set("sms", context.smsId);
  if (context.candidateId) search.set("candidate", context.candidateId);
  if (tool === "chronology" && context.chronologyViewId) {
    search.set("timeline", context.chronologyViewId);
    if (context.chronologyShow) search.set("show", context.chronologyShow);
    if (context.chronologyEventId) search.set("event", context.chronologyEventId);
  }
  if (context.document) {
    search.set("file", context.document.path);
    if (context.document.expectedSha256) search.set("sha256", context.document.expectedSha256);
  }
  const query = search.toString();
  return `/workspace/${encodeURIComponent(workspaceId.trim())}/tools/${tool}${query ? `?${query}` : ""}`;
}

export function workspaceViewRoute(workspaceId: string, view: ProjectView) {
  return `/workspace/${encodeURIComponent(workspaceId.trim())}/${view === "home" ? "project" : view}`;
}

export function projectViewFromPath(pathname: string): ProjectView | undefined {
  if (caseToolWorkspaceFromPath(pathname)) return "tools";
  const match = /^\/workspace\/[^/]+\/([^/]+)\/?$/.exec(pathname);
  const view = match?.[1] === "project" ? "home" : match?.[1];
  return isProjectView(view) && view !== "back-office" ? view : undefined;
}

/** Routed main panes are derived synchronously so content and sidebar cannot disagree. */
export function sessionMainPage(pathname: string) {
  if (pathname.startsWith("/wikis/")) return "wikis";
  if (pathname.startsWith("/apps/")) return "apps";
  switch (pathname) {
    case "/projects": return "projects";
    case "/files": return "files";
    case "/requests": return "requests";
    case "/tasks": return "tasks";
    case "/scheduled": return "scheduled";
    case "/calendar": return "calendar";
    case "/workflows": return "workflows";
    case "/recorder": return "recorder";
    case "/wikis": return "wikis";
    case "/apps": return "apps";
    case "/evals": return "evals";
    default: return /^\/workspace\/[^/]+\/evals$/.test(pathname) ? "evals" : null;
  }
}

/** The app a `/apps/:appId` page shows; null on the App library itself. */
export function appPageId(pathname: string) {
  return /^\/apps\/([^/]+)\/?$/.exec(pathname)?.[1] ?? null;
}
