import { expect, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { ApiError } from "../errors.js";
import { OcrManager } from "../ocr/manager.js";
import { DocumentPreparation } from "../document-preparation/service.js";
import { registerLexorderRoutes } from "../routes/lexorder.js";
import { matchRoute, type RequestContext, type Route } from "../routes/registry.js";
import type { ServerConfig, WorkspaceInfo } from "../types.js";
import { writeLegalContext } from "./legal-context-store.js";

test("authorized case API shares document and research scope with Agent reads on a read-only server", async () => {
  const root = await mkdtemp(join(tmpdir(), "lexorder-jurisdiction-routes-"));
  const a: WorkspaceInfo = { id: "cn-case", path: join(root, "a"), name: "Synthetic mainland", preset: "starter", workspaceType: "local" };
  const b: WorkspaceInfo = { ...a, id: "de-case", path: join(root, "b"), name: "Synthetic Germany" };
  const config: ServerConfig = { host: "127.0.0.1", port: 0, token: "synthetic", hostToken: "synthetic-host", hostTokenSource: "cli",
    configPath: join(root, "server.json"), workspaces: [a, b], authorizedRoots: [],
    approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], readOnly: true,
    startedAt: 0, tokenSource: "cli", logFormat: "json", logRequests: false };
  try {
    await Promise.all([mkdir(a.path), mkdir(b.path)]);
    await writeLegalContext(a.path, "cn-mainland");
    await writeLegalContext(b.path, { forum: "DE", governingLaw: ["DE"], comparative: [] });
    const ocr = new OcrManager(join(root, "ocr"));
    const routes: Route[] = [];
    registerLexorderRoutes({
      config, routes, redactionOcr: ocr, preparation: new DocumentPreparation(ocr),
      jsonResponse: value => Response.json(value),
      readJsonBodyLimited: async request => z.record(z.string(), z.unknown()).parse(await request.json()),
      requireClientScope: (_ctx, scope) => { if (scope !== "viewer") throw new ApiError(403, "scope", "Synthetic viewer"); },
      ensureWritable: () => { throw new ApiError(403, "read_only", "Synthetic read only"); },
      resolveWorkspace: async (_config, id) => {
        const workspace = config.workspaces.find(item => item.id === id);
        if (!workspace) throw new ApiError(404, "workspace_missing", "Synthetic missing workspace");
        return workspace;
      },
      listP6Workspaces: async () => [a, b], onWorkspacesChanged() {},
      readDestinations: async () => { throw new Error("Resource reads must not activate integrations."); },
    });
    async function request(workspace: WorkspaceInfo, suffix: string, method = "GET", data?: unknown): Promise<unknown> {
      const url = new URL(`/lexorder/workspaces/${workspace.id}/${suffix}`, "http://synthetic.invalid");
      const route = matchRoute(routes, method, url.pathname);
      if (!route) throw new Error("Missing registered route.");
      const ctx: RequestContext = { config, url, params: route.params, actor: { type: "remote", scope: "viewer" },
        request: new Request(url, { method, ...(data === undefined ? {} : { body: JSON.stringify(data) }) }),
        get approvals(): never { throw new Error("No external approval."); },
        get reloadEvents(): never { throw new Error("No reload."); },
        get tokens(): never { throw new Error("Outer authentication owns token checks."); } };
      return (await route.handler(ctx)).json();
    }
    expect(await request(b, "resource-catalog?jurisdictions=cn-mainland")).toMatchObject({
      selection: { jurisdictions: ["DE"] }, statutes: [], templates: [],
      resourceScope: { workspaceId: b.id, context: { forum: "DE" } },
    });
    expect(await request(b, "document-templates?summary=1")).toMatchObject({ jurisdictions: ["DE"], templates: [], styles: [] });
    expect(await request(a, "jurisdiction-resources?purpose=procedure")).toMatchObject({ workspaceId: a.id, jurisdictions: ["cn-mainland"] });
    expect(await request(b, "statutes/get", "POST", { law: "民法典", article: 509 })).toMatchObject({ status: "unavailable" });
    expect(await request(a, "statutes/get", "POST", { law: "民法典", article: 509 })).toMatchObject({ status: "found" });
    // A matter with a forum and no governing law yet reads the forum's statutes.
    await writeLegalContext(a.path, { forum: "cn-mainland", governingLaw: [], comparative: [] });
    expect(await request(a, "statutes/get", "POST", { law: "民法典", article: 509 })).toMatchObject({ status: "found" });
    expect(await request(b, "research-sources")).toMatchObject({ resourceScope: { workspaceId: b.id, context: { forum: "DE" } } });
    await expect(request(a, "document-draft", "POST", {})).rejects.toMatchObject({ status: 403 });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
