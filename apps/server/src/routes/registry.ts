import type { ApprovalService } from "../approvals.js";
import type { ReloadEventStore } from "../events.js";
import type { TokenService } from "../tokens.js";
import type { Actor, ServerConfig } from "../types.js";

export type AuthMode = "none" | "client" | "host" | "host-token";

export interface RequestContext {
  request: Request;
  url: URL;
  params: Record<string, string>;
  config: ServerConfig;
  approvals: ApprovalService;
  reloadEvents: ReloadEventStore;
  tokens: TokenService;
  actor?: Actor;
  agentAccess?: Awaited<ReturnType<typeof import("../wiki/agent-access.js").authenticateWikiAgentRequest>>;
}

export interface Route {
  method: string;
  regex: RegExp;
  keys: string[];
  /** Path segments spelled out in the route (not `:params`): the more, the more specific. */
  literals: number;
  auth: AuthMode;
  handler: (ctx: RequestContext) => Promise<Response>;
}

export type MatchedRoute = Route & { params: Record<string, string> };

/**
 * The route for a request. Where several fit, the one that spells out the most of the path wins
 * (`/hub/installs` over `/hub/:itemId`), whatever order they were added in; equals go by that order.
 */
export function matchRoute(routes: Route[], method: string, path: string): MatchedRoute | null {
  let best: { route: Route; match: RegExpMatchArray } | null = null;
  for (const route of routes) {
    if (route.method !== method) continue;
    const match = path.match(route.regex);
    if (!match) continue;
    if (!best || route.literals > best.route.literals) best = { route, match };
  }
  if (!best) return null;
  const { route, match } = best;
  const params: Record<string, string> = {};
  route.keys.forEach((key, index) => {
    params[key] = decodeURIComponent(match[index + 1]);
  });
  return { ...route, params };
}

export function addRoute(routes: Route[], method: string, path: string, auth: AuthMode, handler: Route["handler"]): void {
  const keys: string[] = [];
  const regex = pathToRegex(path, keys);
  const literals = path.split("/").filter(segment => segment !== "" && !segment.startsWith(":") && !/[*(]/.test(segment)).length;
  routes.push({ method, regex, keys, literals, auth, handler });
}

function pathToRegex(path: string, keys: string[]): RegExp {
  const pattern = path.replace(/:([A-Za-z0-9_]+)/g, (_, key) => {
    keys.push(key);
    return "([^/]+)";
  });
  return new RegExp(`^${pattern}$`);
}
