import { afterEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { strFromU8, unzipSync } from "fflate";
import { z } from "zod";
import { EvidenceBundleMapSchema, type EvidenceItem } from "@legalwork/types/lexorder-evidence";
import type { RequestContext, Route } from "../routes/registry.js";
import { matchRoute } from "../routes/registry.js";
import type { ServerConfig, WorkspaceInfo } from "../types.js";
import { registerFileSourceRoutes } from "./file-source-routes.js";
import { renderFileSourcePage } from "./file-source-page.js";
import { writeEvidenceList } from "./evidence/store.js";
import { writeClaimEvidence } from "./evidence/claims.js";
import { renderEvidenceCatalog, evidenceCatalogRows } from "./evidence/catalog-export.js";
import { renderEvidenceCatalogXlsx } from "./evidence/catalog-xlsx.js";
import { buildEvidencePdf } from "./evidence/bundle.js";
import { listDocumentTemplates, restyleDocument } from "./drafting/service.js";
import { writeLegalContext } from "./legal-context-store.js";

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) {
  if (resolve(dirname(root)) !== resolve(tmpdir()) || !basename(root).startsWith("lexorder-file-source-")) throw new Error("Unsafe fixture cleanup");
  await rm(root, { recursive: true, force: true });
} });
const hash = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-file-source-")); roots.push(root);
  const workspace: WorkspaceInfo = { id: "synthetic-source", path: root, name: "合成来源", workspaceType: "local", preset: "default" };
  const document = await PDFDocument.create(), font = await document.embedFont(StandardFonts.Helvetica);
  document.addPage([300, 240]).drawText("SYNTHETIC FIRST PAGE", { x: 20, y: 180, size: 12, font });
  document.addPage([300, 240]).drawText("SYNTHETIC EXACT QUOTE", { x: 20, y: 180, size: 12, font });
  const bytes = await document.save(); await writeFile(join(root, "source.pdf"), bytes);
  const item: EvidenceItem = { id: "synthetic-evidence", path: "source.pdf", name: "合成材料", source: "合成数据", purpose: "合成核验", group: "", isOriginal: null };
  return { root, workspace, bytes, item };
}

test("the actual native renderer opens the saved physical PDF page and highlights its exact quote", async () => {
  const f = await fixture();
  const page = await renderFileSourcePage(f.bytes, 2, "SYNTHETIC EXACT QUOTE", new AbortController().signal);
  expect(page).toMatchObject({ page: 2, pageCount: 2, located: true });
  expect(page.image).toStartWith("data:image/png;base64,");
  expect(page.regions.length).toBeGreaterThan(0);
  await expect(renderFileSourcePage(f.bytes, 3, undefined, new AbortController().signal)).rejects.toMatchObject({ status: 422, code: "source_position" });
  const unlocated = await renderFileSourcePage(f.bytes, 1, "SYNTHETIC EXACT QUOTE", new AbortController().signal);
  expect(unlocated).toMatchObject({ page: 1, located: false, regions: [] });
});

test("source pages use viewer read access, reject changed/missing/foreign sources and never expose support metadata", async () => {
  const f = await fixture(), scopes: string[] = [], routes: Route[] = [];
  const config: ServerConfig = { host: "127.0.0.1", port: 0, token: "synthetic", hostToken: "synthetic-host", configPath: join(f.root, "server.json"),
    approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [f.workspace], authorizedRoots: [], readOnly: true,
    startedAt: Date.now(), tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false };
  registerFileSourceRoutes({ routes, config, jsonResponse: value => Response.json(value),
    readJsonBodyLimited: async request => z.record(z.string(), z.unknown()).parse(await request.json()),
    requireClientScope: (_ctx, scope) => { scopes.push(scope); }, resolveWorkspace: async () => f.workspace });
  async function request(body: unknown, foreign = false) {
    const url = new URL(`/lexorder/workspaces/${f.workspace.id}/source-page`, "http://127.0.0.1"), match = matchRoute(routes, "POST", url.pathname);
    if (!match) throw new Error("Missing source route");
    const actor = { type: "remote", scope: "viewer" } satisfies NonNullable<RequestContext["actor"]>;
    const context: RequestContext = { config, url, params: match.params, actor, request: new Request(url, { method: "POST", body: JSON.stringify(body) }),
      ...(foreign ? { agentAccess: { actor, workspace: { ...f.workspace, id: "other-case" }, directory: f.root, sessionId: "foreign", originSessionId: "foreign", generation: "synthetic" } } : {}),
      get approvals(): never { throw new Error("No write approval"); }, get reloadEvents(): never { throw new Error("No reload"); }, get tokens(): never { throw new Error("Outer authentication owns token checks"); } };
    return match.handler(context);
  }
  const body = { path: "source.pdf", locator: { expectedSha256: hash(f.bytes), page: 2, quote: "SYNTHETIC EXACT QUOTE" } };
  const response = await request(body);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.json()).toMatchObject({ page: 2, located: true, sha256: hash(f.bytes) });
  expect(scopes).toEqual(["viewer"]);
  await expect(request(body, true)).rejects.toMatchObject({ status: 403, code: "source_scope" });
  await expect(request({ ...body, path: ".legalwork/private.pdf" })).rejects.toMatchObject({ status: 403 });
  await expect(request({ ...body, path: "missing.pdf" })).rejects.toMatchObject({ status: 404 });
  await expect(request({ ...body, locator: { ...body.locator, transcript: { path: "missing.md", sha256: hash("old") } } })).rejects.toMatchObject({ status: 404 });
  await writeFile(join(f.root, "source.pdf"), "changed synthetic source");
  await expect(request(body)).rejects.toMatchObject({ status: 409, code: "source_changed" });
});

test("new claim links fix the exact file hash, preserve it after edits, and keep old hashless records unverified", async () => {
  const f = await fixture();
  await writeEvidenceList(f.workspace, { revision: 0, items: [f.item], pageNumberPosition: "center" });
  const relation = { id: "relation-a", claimId: "claim-a", evidenceId: f.item.id, purpose: "合成证明目的", locator: { pageStart: 2, pageEnd: null, paragraph: "" } };
  const claims = [{ id: "claim-a", statement: "合成主张" }];
  const first = await writeClaimEvidence(f.workspace, { revision: 0, evidenceRevision: 1, claims, relations: [relation] });
  expect(first.table.relations[0].evidenceSnapshot.sha256).toBe(hash(f.bytes));
  await writeFile(join(f.root, "source.pdf"), "new synthetic version");
  const second = await writeClaimEvidence(f.workspace, { revision: 1, evidenceRevision: 1, claims, relations: [relation, { ...relation, id: "relation-b" }] });
  expect(second.table.relations[0].evidenceSnapshot.sha256).toBe(hash(f.bytes));
  expect(second.table.relations[1].evidenceSnapshot.sha256).toBe(hash("new synthetic version"));
  const legacy = { ...second.table, relations: [{ ...second.table.relations[0], evidenceSnapshot: { name: f.item.name, path: f.item.path } }] };
  await writeFile(join(f.root, ".legalwork/lexorder/claim-evidence.json"), JSON.stringify(legacy));
  const third = await writeClaimEvidence(f.workspace, { revision: 2, evidenceRevision: 1, claims, relations: [relation] });
  expect(third.table.relations[0].evidenceSnapshot.sha256).toBeUndefined();
});

test("unknown, original and copy survive both catalogs and styling creates a copy without changing the frozen batch", async () => {
  const f = await fixture();
  const originals = [null, true, false];
  const bundle = await buildEvidencePdf(originals.map((isOriginal, index) => ({ item: { ...f.item, id: `item-${index}`, isOriginal }, kind: "pdf", bytes: f.bytes, sha256: hash(f.bytes) })), "center", "2026-12-09T00:00:00Z");
  const map = EvidenceBundleMapSchema.parse({ version: 1, exportId: "synthetic-fixed-batch", createdAt: "2026-12-09T00:00:00Z", listRevision: 1,
    pageCount: bundle.pageCount, pageNumberPosition: "center", pdfPath: "bundle.pdf", catalogPath: "catalog.docx", mapPath: "map.json", entries: bundle.entries,
    matter: { version: 1, caseNumber: "", court: "", cause: "", instance: "", judge: "", lawyer: "", parties: [] } });
  expect(evidenceCatalogRows(map).map(row => row.at(-1))).toEqual(["未核实", "是", "否"]);
  expect(map.entries.map(entry => [entry.startPage, entry.endPage])).toEqual([[1, 2], [3, 4], [5, 6]]);
  const word = renderEvidenceCatalog(map).bytes, excel = renderEvidenceCatalogXlsx(map);
  expect(strFromU8(unzipSync(word)["word/document.xml"])).toContain("未核实");
  expect(strFromU8(unzipSync(excel)["xl/worksheets/sheet1.xml"])).toContain("未核实");
  await Promise.all([writeFile(join(f.root, "catalog.docx"), word), writeFile(join(f.root, "catalog.xlsx"), excel), writeFile(join(f.root, "bundle.pdf"), bundle.bytes), writeFile(join(f.root, "map.json"), JSON.stringify(map))]);
  const before = await Promise.all(["catalog.docx", "catalog.xlsx", "bundle.pdf", "map.json"].map(async path => hash(await readFile(join(f.root, path)))));
  await writeLegalContext(f.root, "cn-mainland");
  const catalog = await listDocumentTemplates(f.workspace), style = catalog.styles.find(item => item.id === "court-common");
  if (!style) throw new Error("Missing existing document style");
  const input = { sourcePath: "catalog.docx", expectedSha256: hash(word), resourceVersion: catalog.resourceVersion, styleId: style.id, styleVersion: style.version };
  const styled = await restyleDocument(f.workspace, input);
  expect(styled.relativePath).not.toBe("catalog.docx");
  expect(hash(await readFile(join(f.root, styled.relativePath)))).toBe(styled.sha256);
  expect(await Promise.all(["catalog.docx", "catalog.xlsx", "bundle.pdf", "map.json"].map(async path => hash(await readFile(join(f.root, path)))))).toEqual(before);
  const outputs = await readdir(join(f.root, "文书"));
  await expect(restyleDocument(f.workspace, { ...input, expectedSha256: "b".repeat(64) })).rejects.toMatchObject({ status: 409, code: "source_changed" });
  expect(await readdir(join(f.root, "文书"))).toEqual(outputs);
});
