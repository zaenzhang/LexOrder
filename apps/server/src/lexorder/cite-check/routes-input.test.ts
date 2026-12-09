import { expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { DocumentPreparation } from "../../document-preparation/service.js";
import { OcrManager } from "../../ocr/manager.js";
import { registerLexorderRoutes } from "../../routes/lexorder.js";
import { matchRoute, type RequestContext, type Route } from "../../routes/registry.js";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import { writeLegalContext } from "../legal-context-store.js";
import { MultiJurisdictionCiteCheckReportSchema } from "../multi-jurisdiction-schema.js";
import { CiteCheckHistorySchema } from "../schema.js";
import { CiteWorkbenchViewSchema } from "./workbench-schema.js";

test("ordinary HTTP handlers retain native session ownership, report IDs, safe file input and write permissions", async () => {
  const root = await mkdtemp(join(tmpdir(), "lexorder-cite-routes-"));
  const a: WorkspaceInfo = { id: "case-a", name: "Synthetic case", path: join(root, "a"), workspaceType: "local", preset: "default" };
  const b: WorkspaceInfo = { ...a, id: "case-b", path: join(root, "b") };
  await Promise.all([mkdir(a.path), mkdir(b.path)]);
  await writeLegalContext(a.path, "cn-mainland");
  await writeFile(join(a.path, "synthetic.md"), "合成文书引用《中华人民共和国民法典》第五百零九条。");
  const engine = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch(request) {
    const id = new URL(request.url).pathname.split("/").at(-1);
    return Response.json({ data: { id, title: "Synthetic chat", projectID: "synthetic-project", location: { directory: id === "a-chat" ? a.path : b.path },
      cost: 0, tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } }, time: { created: 1, updated: 1 } } });
  } });
  const config: ServerConfig = { host: "127.0.0.1", port: 0, token: "synthetic-client", hostToken: "synthetic-host",
    configPath: join(root, "server.json"), approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [],
    opencodeBaseUrl: engine.url.origin, workspaces: [a, b], authorizedRoots: [], readOnly: false,
    startedAt: Date.now(), tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false };
  const routes: Route[] = [];
  const ocr = new OcrManager(join(root, "ocr"));
  registerLexorderRoutes({ routes, config, redactionOcr: ocr, preparation: new DocumentPreparation(ocr),
    jsonResponse: value => Response.json(value), readJsonBodyLimited: async request => z.record(z.string(), z.unknown()).parse(await request.json()),
    ensureWritable: current => { if (current.readOnly) throw new ApiError(403, "read_only", "Synthetic read only"); },
    requireClientScope: (ctx, required) => { if (required !== "viewer" && ctx.actor?.scope === "viewer") throw new ApiError(403, "scope", "Synthetic viewer"); },
    resolveWorkspace: async (_current, id) => { const workspace = [a, b].find(item => item.id === id); if (!workspace) throw new ApiError(404, "workspace_missing", "Synthetic workspace missing"); return workspace; },
    listP6Workspaces: async () => [a, b], onWorkspacesChanged() {},
    readDestinations: async () => { throw new Error("Cite-check routes must not read model destinations"); },
  });
  async function request(method: "GET" | "POST" | "PUT", workspaceId: string, sessionId: string, suffix = "", body?: unknown, scope: "viewer" | "collaborator" = "collaborator") {
    const url = new URL(`/lexorder/workspaces/${workspaceId}/sessions/${sessionId}/cite-check${suffix}`, "http://127.0.0.1");
    const route = matchRoute(routes, method, url.pathname);
    if (!route) throw new Error("Missing registered cite-check route");
    const ctx: RequestContext = { config, url, params: route.params, actor: { type: "remote", scope },
      request: new Request(url, { method, ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) }),
      get approvals(): never { throw new Error("No external approval is needed"); },
      get reloadEvents(): never { throw new Error("No reload needed"); }, get tokens(): never { throw new Error("Outer authentication owns token checks"); } };
    const response = await route.handler(ctx);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    return response.json();
  }
  try {
    await expect(request("POST", a.id, "b-chat", "", { kind: "project_file", path: "synthetic.md" })).rejects.toMatchObject({ status: 404, code: "session_not_found" });
    const first = MultiJurisdictionCiteCheckReportSchema.parse(await request("POST", a.id, "a-chat", "", { kind: "project_file", path: "synthetic.md" }));
    if (first.status !== "checked") throw new Error("Actual citation extraction required");
    expect(first.inputSnapshot?.workspaceId).toBe(a.id);
    expect(first.inputSnapshot?.sessionId).toBe("a-chat");
    const latest = MultiJurisdictionCiteCheckReportSchema.parse(await request("POST", a.id, "a-chat", "", { kind: "text", text: "第二份合成无引用文书" }));
    expect(await request("GET", a.id, "a-chat", `?reportId=${first.id}`)).toEqual(first);
    expect(await request("GET", a.id, "a-chat", `/input?reportId=${first.id}`, undefined, "viewer")).toMatchObject({ status: "available", source: "archive", path: first.inputSnapshot?.archivePath });
    expect(await request("GET", a.id, "a-chat")).toEqual(latest);
    const workbench = CiteWorkbenchViewSchema.parse(await request("POST", a.id, "a-chat", "/workbench", { kind: "text", title: "Synthetic retained draft", text: "合成文书引用《中华人民共和国民法典》第五百零九条。", expectedReportId: null }));
    if (!workbench.result) throw new Error("Missing retained workbench report");
    const reportId = workbench.result.report.id;
    expect(await request("GET", a.id, "a-chat", `/workbench/tauri?reportId=${reportId}`, undefined, "viewer")).toMatchObject({ canWrite: false, canConfirm: false });
    expect(await request("GET", a.id, "a-chat", "/workbench/tauri/history", undefined, "viewer")).toMatchObject({ canWrite: false });
    expect(await request("GET", a.id, "a-chat", `/workbench/archive?reportId=${reportId}`, undefined, "viewer")).toMatchObject({ sha256: workbench.result.inputArchive?.sha256, mimeType: "text/plain;charset=utf-8" });
    await expect(request("GET", b.id, "b-chat", `/workbench/tauri?reportId=${reportId}`)).rejects.toMatchObject({ status: 404 });
    await expect(request("GET", a.id, "a-chat", `/workbench/archive?reportId=${reportId}&path=.legalwork/private.txt`)).rejects.toMatchObject({ status: 400 });
    await expect(request("POST", a.id, "a-chat", "/workbench/tauri/save", { reportId, value: {} })).rejects.toMatchObject({ status: 400 });
    await expect(request("POST", a.id, "a-chat", "/workbench/tauri/save", { reportId, value: {} }, "viewer")).rejects.toMatchObject({ status: 403 });
    await request("PUT", a.id, "a-chat", "/rows/1", { reportId: first.id, misidentified: true });
    const marked = MultiJurisdictionCiteCheckReportSchema.parse(await request("GET", a.id, "a-chat", `?reportId=${first.id}`));
    expect(marked.rows[0].misidentified).toBe(true);
    expect(await request("GET", a.id, "a-chat")).toEqual(latest);
    const history = CiteCheckHistorySchema.parse(await request("GET", a.id, "a-chat", "/history"));
    expect(history.length).toBe(2);
    expect(history[0]).not.toHaveProperty("rows");
    await expect(request("GET", b.id, "b-chat", `?reportId=${first.id}`)).rejects.toMatchObject({ status: 404 });
    await expect(request("GET", b.id, "b-chat", `/input?reportId=${first.id}`)).rejects.toMatchObject({ status: 404 });
    await expect(request("POST", a.id, "a-chat", "", { kind: "text", text: "viewer" }, "viewer")).rejects.toMatchObject({ status: 403 });
    config.readOnly = true;
    await expect(request("PUT", a.id, "a-chat", "/rows/1", { reportId: first.id, misidentified: false })).rejects.toMatchObject({ status: 403 });
    expect(MultiJurisdictionCiteCheckReportSchema.parse(await request("GET", a.id, "a-chat", `?reportId=${first.id}`, undefined, "viewer"))).toEqual(marked);
  } finally { await engine.stop(true); await rm(root, { recursive: true, force: true }); }
});
