import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { JurisdictionProvider, jurisdictionProvider } from "./jurisdiction-provider.js";
import { writeLegalContext } from "./legal-context-store.js";
import { lookupStatute } from "./statute-library.js";
import { snapshotTaskWorkflow } from "../task-run-workflow.js";
import type { ServerConfig, WorkspaceInfo } from "../types.js";

const temporary: string[] = [];
async function directory() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-jurisdiction-provider-"));
  temporary.push(root);
  return root;
}
afterEach(async () => {
  await Promise.all(temporary.splice(0).map(path => rm(path, { recursive: true, force: true })));
});

test("concurrent matters resolve separate procedure, governing-law and reference scopes", async () => {
  const root = await directory();
  const mainland = { id: "cn-case", path: join(root, "mainland") };
  const german = { id: "de-case", path: join(root, "german") };
  await Promise.all([
    writeLegalContext(mainland.path, "cn-mainland"),
    writeLegalContext(german.path, { forum: "DE", governingLaw: ["cn-mainland"], comparative: ["FR"] }),
  ]);
  const [a, b, law, reference] = await Promise.all([
    jurisdictionProvider.forWorkspace(mainland, "procedure"),
    jurisdictionProvider.forWorkspace(german, "procedure"),
    jurisdictionProvider.forWorkspace(german, "governing-law"),
    jurisdictionProvider.forWorkspace(german, "reference"),
  ]);
  expect(a.jurisdictions).toEqual(["cn-mainland"]);
  expect(b.jurisdictions).toEqual(["DE"]);
  expect(law.jurisdictions).toEqual(["cn-mainland"]);
  expect(reference.jurisdictions).toEqual(["cn-mainland", "DE", "FR"]);
  expect(jurisdictionProvider.resources(b, "templates")).toEqual([]);
  expect(jurisdictionProvider.resources(a, "templates")).toHaveLength(1);
  const saved = jurisdictionProvider.snapshot(a);
  await writeLegalContext(mainland.path, "DE");
  expect(saved.jurisdictions).toEqual(["cn-mainland"]);
  expect((await jurisdictionProvider.forWorkspace(mainland, "procedure")).revision).not.toBe(a.revision);
  expect((await jurisdictionProvider.forWorkspace(german, "procedure")).revision).toBe(b.revision);
  expect(JSON.stringify(saved)).not.toContain(root);
  expect(JSON.stringify(saved)).not.toContain(a.root);
});

test("an explicitly unset case has no procedure resources and no personal default is written", async () => {
  const root = await directory();
  const scope = await jurisdictionProvider.forWorkspace({ path: root }, "procedure");
  expect(scope.context.forum).toBeNull();
  expect(scope.jurisdictions).toEqual([]);
  expect(jurisdictionProvider.resources(scope, "templates")).toEqual([]);
  await expect(readFile(join(root, ".legalwork/legal-context.json"))).rejects.toMatchObject({ code: "ENOENT" });
});

test("the registry rejects traversal and alias duplicates, and a declared new resource needs no domain path change", async () => {
  const root = await directory();
  await mkdir(join(root, "jurisdictions"));
  const registry = join(root, "jurisdictions/index.json");
  const provider = new JurisdictionProvider(root);
  await writeFile(registry, JSON.stringify({ schemaVersion: 1, version: "synthetic-1", profiles: [
    { jurisdiction: "DE", resources: { templates: "../outside" } },
  ] }));
  await expect(provider.forSelection(["DE"])).rejects.toMatchObject({ code: "lexorder_jurisdiction_registry" });
  await writeFile(registry, JSON.stringify({ schemaVersion: 1, version: "synthetic-1", profiles: [
    { jurisdiction: "CN", resources: {} }, { jurisdiction: "cn-mainland", resources: {} },
  ] }));
  await expect(provider.forSelection(["DE"])).rejects.toMatchObject({ code: "lexorder_jurisdiction_registry" });
  await writeFile(registry, JSON.stringify({ schemaVersion: 1, version: "synthetic-2", profiles: [
    { jurisdiction: "DE", resources: { templates: "german/forms" } },
  ] }));
  const scope = await provider.forSelection(["DE"]);
  expect(provider.resourcePath(scope, "templates")).toBe(join(root, "german/forms"));
  expect(provider.snapshot(scope).registryVersion).toBe("synthetic-2");
});

test("a case statute query uses governing law and keeps comparison-only material out of execution", async () => {
  const root = await directory();
  const config: ServerConfig = { host: "127.0.0.1", port: 0, token: "synthetic", hostToken: "synthetic-host", hostTokenSource: "cli", configPath: join(root, "server.json"),
    approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [], authorizedRoots: [],
    readOnly: true, startedAt: 0, tokenSource: "cli", logFormat: "json", logRequests: false };
  const workspace = { id: "case", path: root };
  await writeLegalContext(root, { forum: "DE", governingLaw: ["DE"], comparative: ["cn-mainland"] });
  const outside = await jurisdictionProvider.forWorkspace(workspace, "governing-law");
  expect(await lookupStatute(config, { law: "民法典", article: 509 }, outside)).toMatchObject({ status: "unavailable" });
  await writeLegalContext(root, { forum: "DE", governingLaw: ["cn-mainland"], comparative: [] });
  const inside = await jurisdictionProvider.forWorkspace(workspace, "governing-law");
  expect(await lookupStatute(config, { law: "民法典", article: 509 }, inside)).toMatchObject({ status: "found" });
});

test("task packages preserve their original matter context alongside the exact workflow attachments", async () => {
  const root = await directory();
  const source = fileURLToPath(new URL("../../resources/core-opencode/skills/workflow-assistant-due-diligence/SKILL.md", import.meta.url));
  const workspace: WorkspaceInfo = { id: "synthetic-case", name: "Synthetic matter", path: root, preset: "starter", workspaceType: "local" };
  await writeLegalContext(root, "DE");
  const packageSnapshot = await snapshotTaskWorkflow(workspace, {
    name: "workflow-assistant-due-diligence", path: source, description: "Synthetic run",
    scope: "global", kind: "workflow", firm: "optional",
  });
  const saved = packageSnapshot.contents.find(file => file.path === packageSnapshot.contextPath);
  if (!saved) throw new Error("Missing saved matter context.");
  const original = JSON.parse(new TextDecoder().decode(saved.bytes));
  expect(original.context.forum).toBe("DE");
  await writeLegalContext(root, "cn-mainland");
  expect(JSON.parse(new TextDecoder().decode(saved.bytes)).context.forum).toBe("DE");
  expect(packageSnapshot.contents.some(file => file.path.endsWith("DD-Report-Template.docx"))).toBe(true);
});
