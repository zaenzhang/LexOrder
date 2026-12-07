import { afterEach, expect, mock, test } from "bun:test";
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import type { LexorderEngineBinding } from "@legalwork/types/lexorder-engine";
import { ApiError } from "../../errors.js";
import { readJson, writeJson } from "../json-store.js";
import { ensureEngineBinding, inspectEngineBinding, verifyEngineBinding } from "./binding.js";
import { enginePaths, type EngineConfiguration, type EngineWorkspace } from "./host-config.js";
import type { EngineConnection } from "./stdio.js";
import { writeLegalContext } from "../legal-context-store.js";

const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

const firstCaseId = "c" + "1".repeat(32);
const secondCaseId = "c" + "2".repeat(32);
const pendingSchema = z.object({
  version: z.literal(1), workspaceId: z.string(), workspaceRoot: z.string(), engineCaseDir: z.string(),
  createdAt: z.string(), actor: z.string(), profileVersion: z.string().nullable(), replacesCaseId: z.string().nullable(),
  request: z.object({
    selectionId: z.string(), requestId: z.string(), notAfter: z.string(), title: z.string(),
    internalCode: z.string(), causeOfAction: z.string(), primaryJurisdiction: z.string(),
    relatedJurisdictions: z.array(z.string()),
  }),
});

async function fixture() {
  const root = await realpath(await mkdtemp(join(tmpdir(), "lexorder-tests-b-binding-")));
  roots.push(root);
  const workspace: EngineWorkspace = { id: "synthetic-case-a", name: "Synthetic matter A", path: join(root, "case-a") };
  const configuration: EngineConfiguration = {
    roots: {
      appDataDir: join(root, "app-data"), appRoot: join(root, "plugin"),
      toolsRoot: join(root, "tools"), jurisdictionsRoot: join(root, "jurisdictions"), libraryRoot: join(root, "library"),
    },
    executable: join(root, "plugin", "lexorder"), packageIdentity: "synthetic-package-v1",
  };
  await Promise.all([workspace.path, ...Object.values(configuration.roots)].map(path => mkdir(path, { recursive: true })));
  await writeFile(configuration.executable, "synthetic executable; never spawned");
  await writeFile(join(workspace.path, "material.txt"), "Synthetic case materials remain intact.");
  await writeLegalContext(workspace.path, "cn-mainland");
  const paths = enginePaths(configuration.roots.appDataDir, workspace.id);
  const bindingPath = join(workspace.path, ".legalwork", "lexorder", "engine-binding.json");
  const binding: LexorderEngineBinding = {
    version: 1, workspaceId: workspace.id, engineCaseId: firstCaseId, engineCaseDir: paths.caseDir,
    createdAt: "2026-12-01T00:00:00.000Z", profileVersion: "synthetic-cn-v1",
  };
  return { root, workspace, configuration, paths, bindingPath, binding };
}

function connection(handler: EngineConnection["callTool"]) {
  let alive = true;
  return {
    connectionId: "synthetic-connection", connectedAt: "2026-12-01T00:00:00.000Z", serverVersion: "synthetic-v1",
    isAlive: () => alive,
    callTool: mock(handler), listTools: async () => [],
    close: mock(async () => { alive = false; }),
  } satisfies EngineConnection;
}

async function makeVault(path: string, id = firstCaseId) {
  await mkdir(join(path, ".lexorder"), { recursive: true });
  await writeJson(join(path, ".lexorder", "case.json"), { caseId: id, primaryJurisdiction: "cn-mainland", relatedJurisdictions: [] });
}

function creationConnection(path: string, id = firstCaseId) {
  return connection(async name => {
    if (name === "request.status") return { status: "unknown" };
    if (name === "jurisdiction.get") return { version: "synthetic-cn-v1" };
    if (name === "case.create") { await makeVault(path, id); return { caseId: id }; }
    throw new Error("Unexpected synthetic tool: " + name);
  });
}

test("reading an unbound case is side-effect free even with existing case materials", async () => {
  const f = await fixture();
  expect(await inspectEngineBinding(f.workspace, f.configuration.roots.appDataDir)).toEqual({ state: "unbound", binding: null });
  expect(await readdir(f.workspace.path)).toEqual([".legalwork", "material.txt"]);
  expect(await readJson(f.paths.requestPath)).toBeUndefined();
  expect(await readdir(f.configuration.roots.appDataDir)).toEqual([]);
});

test("creation journals the complete request before dispatch and same-case calls create only once", async () => {
  const f = await fixture();
  let dispatched: Record<string, unknown> | undefined;
  const engine = connection(async (name, args) => {
    const saved = pendingSchema.parse(await readJson(f.paths.requestPath));
    expect(saved.workspaceId).toBe(f.workspace.id);
    expect(saved.engineCaseDir).toBe(f.paths.caseDir);
    expect(saved.actor).toBe("lexorder:workspace:" + f.workspace.id);
    if (name === "request.status") return { status: "unknown" };
    if (name === "jurisdiction.get") return { version: "synthetic-cn-v1" };
    if (name === "case.create") {
      expect<unknown>(saved.request).toEqual(args);
      expect(saved.profileVersion).toBe("synthetic-cn-v1");
      expect(await readdir(f.paths.caseDir)).toEqual([]);
      dispatched = args;
      await makeVault(f.paths.caseDir);
      return { caseId: firstCaseId };
    }
    throw new Error("Unexpected tool " + name);
  });
  const openConnection = mock(async () => engine);
  const [first, repeated] = await Promise.all([
    ensureEngineBinding({ ...f, openConnection }), ensureEngineBinding({ ...f, openConnection }),
  ]);
  expect(repeated).toEqual(first);
  expect(first).toMatchObject({ workspaceId: f.workspace.id, engineCaseId: firstCaseId, profileVersion: "synthetic-cn-v1" });
  expect(dispatched).toMatchObject({ title: "Synthetic matter A", primaryJurisdiction: "cn-mainland" });
  expect(openConnection).toHaveBeenCalledTimes(1);
  expect(engine.close).toHaveBeenCalledTimes(1);
  expect((await inspectEngineBinding(f.workspace, f.configuration.roots.appDataDir)).state).toBe("ready");
  expect(await readFile(join(f.workspace.path, "material.txt"), "utf8")).toContain("remain intact");
});

test("a lost creation reply is recovered through the same request status before retrying create", async () => {
  const f = await fixture();
  let statuses = 0;
  let requestIdentity: Record<string, unknown> | undefined;
  const engine = connection(async (name, args) => {
    if (name === "request.status") {
      if (++statuses === 1) { requestIdentity = args; return { status: "unknown" }; }
      expect<unknown>(args).toEqual(requestIdentity);
      return { status: "committed", result: { caseId: firstCaseId } };
    }
    if (name === "jurisdiction.get") return { version: "synthetic-cn-v1" };
    if (name === "case.create") {
      await makeVault(f.paths.caseDir);
      throw new ApiError(504, "lexorder_engine_timeout", "Synthetic lost reply");
    }
    throw new Error("Unexpected tool " + name);
  });
  const result = await ensureEngineBinding({ ...f, openConnection: async () => engine });
  expect(result.engineCaseId).toBe(firstCaseId);
  expect(engine.callTool.mock.calls.map(call => call[0])).toEqual(["request.status", "jurisdiction.get", "case.create", "request.status"]);
  expect(engine.close).toHaveBeenCalledTimes(1);
});

test("a disconnected create preserves its journal and the next connection recovers without a second create", async () => {
  const f = await fixture();
  const first = creationConnection(f.paths.caseDir);
  first.callTool.mockImplementation(async name => {
    if (name === "request.status") return { status: "unknown" };
    if (name === "jurisdiction.get") return { version: "synthetic-cn-v1" };
    if (name === "case.create") {
      await makeVault(f.paths.caseDir);
      await first.close();
      throw new ApiError(504, "lexorder_engine_timeout", "Synthetic timeout");
    }
    throw new Error("Unexpected tool " + name);
  });
  await expect(ensureEngineBinding({ ...f, openConnection: async () => first }))
    .rejects.toMatchObject({ code: "lexorder_engine_timeout" });
  const original = pendingSchema.parse(await readJson(f.paths.requestPath));
  expect(await readJson(f.bindingPath)).toBeUndefined();
  const recovered = connection(async (name, args) => {
    expect(name).toBe("request.status");
    expect(args).toEqual({ selectionId: original.request.selectionId, requestId: original.request.requestId });
    return { status: "committed", result: { caseId: firstCaseId } };
  });
  const binding = await ensureEngineBinding({ ...f, openConnection: async () => recovered });
  expect(binding.engineCaseId).toBe(firstCaseId);
  expect(pendingSchema.parse(await readJson(f.paths.requestPath))).toEqual(original);
  expect(recovered.callTool).toHaveBeenCalledTimes(1);
  expect(recovered.close).toHaveBeenCalledTimes(1);
});

async function interruptedRequest(f: Awaited<ReturnType<typeof fixture>>) {
  const engine = connection(async name => {
    if (name === "request.status") return { status: "unknown" };
    if (name === "jurisdiction.get") return { version: "synthetic-cn-v1" };
    throw new Error("Synthetic creation interruption");
  });
  await expect(ensureEngineBinding({ ...f, openConnection: async () => engine }))
    .rejects.toThrow("Synthetic creation interruption");
  const pending = pendingSchema.parse(await readJson(f.paths.requestPath));
  pending.request.notAfter = "2000-01-01T00:00:00.000Z";
  await writeJson(f.paths.requestPath, pending);
  return pending;
}

test("expired unknown requests renew only the request ID and deadline when the target is empty", async () => {
  const f = await fixture();
  const previous = await interruptedRequest(f);
  const engine = creationConnection(f.paths.caseDir);
  await ensureEngineBinding({ ...f, openConnection: async () => engine });
  const next = pendingSchema.parse(await readJson(f.paths.requestPath));
  expect(next.request.requestId).not.toBe(previous.request.requestId);
  expect(Date.parse(next.request.notAfter)).toBeGreaterThan(Date.parse(previous.request.notAfter));
  expect({ ...next.request, requestId: previous.request.requestId, notAfter: previous.request.notAfter }).toEqual(previous.request);
  expect(next.actor).toBe(previous.actor);
});

test("an accepted in-flight request preserves its original identity, deadline and payload", async () => {
  const f = await fixture();
  const previous = await interruptedRequest(f);
  const engine = connection(async (name, args) => {
    if (name === "request.status") return { status: "in-flight" };
    expect(name).toBe("case.create");
    expect(args).toEqual(previous.request);
    await makeVault(f.paths.caseDir);
    return { caseId: firstCaseId };
  });
  await ensureEngineBinding({ ...f, openConnection: async () => engine });
  expect(pendingSchema.parse(await readJson(f.paths.requestPath))).toEqual(previous);
  expect(engine.callTool.mock.calls.map(call => call[0])).toEqual(["request.status", "case.create"]);
});

test("an expired unknown request with partial vault data is preserved without a new dispatch", async () => {
  const f = await fixture();
  const previous = await interruptedRequest(f);
  await writeFile(join(f.paths.caseDir, "partial.txt"), "Synthetic partial result");
  const engine = connection(async () => ({ status: "unknown" }));
  await expect(ensureEngineBinding({ ...f, openConnection: async () => engine }))
    .rejects.toMatchObject({ code: "lexorder_engine_creation_uncertain" });
  expect(pendingSchema.parse(await readJson(f.paths.requestPath))).toEqual(previous);
  expect(await readFile(join(f.paths.caseDir, "partial.txt"), "utf8")).toBe("Synthetic partial result");
  expect(engine.callTool).toHaveBeenCalledTimes(1);
  expect(engine.close).toHaveBeenCalledTimes(1);
});

test("rejected and malformed engine replies do not write a binding and always close the creation connection", async () => {
  const f = await fixture();
  const rejected = connection(async () => ({ status: "rejected", error: { code: "SYNTHETIC_REJECTION" } }));
  await expect(ensureEngineBinding({ ...f, openConnection: async () => rejected }))
    .rejects.toMatchObject({ code: "lexorder_engine_creation_rejected" });
  expect(rejected.close).toHaveBeenCalledTimes(1);
  expect(await readJson(f.bindingPath)).toBeUndefined();
  const malformed = connection(async name => {
    if (name === "request.status") return { status: "unknown" };
    if (name === "jurisdiction.get") return { version: "synthetic-cn-v1" };
    return { caseId: "not-an-engine-case-id" };
  });
  await expect(ensureEngineBinding({ ...f, openConnection: async () => malformed }))
    .rejects.toMatchObject({ code: "lexorder_engine_case_response" });
  expect(malformed.close).toHaveBeenCalledTimes(1);
  expect(await readJson(f.bindingPath)).toBeUndefined();
});

test("corrupt bindings and an unclaimed non-empty vault are never overwritten", async () => {
  const f = await fixture();
  await writeJson(f.bindingPath, { ...f.binding, version: 9 });
  const original = await readFile(f.bindingPath, "utf8");
  const openConnection = mock(async () => creationConnection(f.paths.caseDir));
  expect((await inspectEngineBinding(f.workspace, f.configuration.roots.appDataDir)).state).toBe("invalid-binding");
  await expect(ensureEngineBinding({ ...f, openConnection })).rejects.toMatchObject({ code: "lexorder_engine_binding_invalid" });
  expect(await readFile(f.bindingPath, "utf8")).toBe(original);
  await rm(f.bindingPath);
  await mkdir(f.paths.caseDir, { recursive: true });
  await writeFile(join(f.paths.caseDir, "keep.txt"), "Synthetic unclaimed vault");
  await expect(ensureEngineBinding({ ...f, openConnection })).rejects.toMatchObject({ code: "lexorder_engine_unclaimed_case" });
  expect(await readFile(join(f.paths.caseDir, "keep.txt"), "utf8")).toBe("Synthetic unclaimed vault");
  expect(openConnection).toHaveBeenCalledTimes(0);
});

test("a copied binding is recognized as nonlocal and cannot open another case's vault", async () => {
  const f = await fixture();
  await writeJson(f.bindingPath, { ...f.binding, workspaceId: "synthetic-case-b" });
  const saved = await readFile(f.bindingPath, "utf8");
  const openConnection = mock(async () => creationConnection(f.paths.caseDir));
  expect((await inspectEngineBinding(f.workspace, f.configuration.roots.appDataDir)).state).toBe("missing-local-case");
  await expect(ensureEngineBinding({ ...f, openConnection })).rejects.toMatchObject({ code: "lexorder_engine_case_not_local" });
  expect(openConnection).toHaveBeenCalledTimes(0);
  expect(await readFile(f.bindingPath, "utf8")).toBe(saved);
});

test("a journal belonging to another case is rejected before connecting", async () => {
  const f = await fixture();
  const pending = await interruptedRequest(f);
  await writeJson(f.paths.requestPath, { ...pending, workspaceId: "synthetic-case-b" });
  const openConnection = mock(async () => creationConnection(f.paths.caseDir));
  await expect(ensureEngineBinding({ ...f, openConnection })).rejects.toMatchObject({ code: "lexorder_engine_request_mismatch" });
  expect(openConnection).toHaveBeenCalledTimes(0);
  expect(pendingSchema.parse(await readJson(f.paths.requestPath)).workspaceId).toBe("synthetic-case-b");
});

test("explicit rebuilding archives incomplete local data and preserves the previous binding history", async () => {
  const f = await fixture();
  await writeJson(f.bindingPath, f.binding);
  await mkdir(f.paths.caseDir, { recursive: true });
  await writeFile(join(f.paths.caseDir, "partial.txt"), "Synthetic previous vault");
  const engine = creationConnection(f.paths.caseDir, secondCaseId);
  const rebuilt = await ensureEngineBinding({ ...f, rebuild: true, openConnection: async () => engine });
  expect(rebuilt.engineCaseId).toBe(secondCaseId);
  expect(await readJson(join(f.workspace.path, ".legalwork", "lexorder", "engine-binding-history", firstCaseId + ".json"))).toEqual(f.binding);
  const recovered = await readdir(join(f.paths.engineRoot, "recovery"));
  expect(recovered).toHaveLength(1);
  const archived = recovered[0];
  if (!archived) throw new Error("Missing synthetic recovery archive");
  expect(await readFile(join(f.paths.engineRoot, "recovery", archived, "partial.txt"), "utf8")).toBe("Synthetic previous vault");
  expect(await readFile(join(f.workspace.path, "material.txt"), "utf8")).toContain("remain intact");
});

test("every reopened connection verifies the binding and rejects a different or malformed case ID", async () => {
  const f = await fixture();
  const matching = connection(async () => ({ caseId: firstCaseId }));
  await verifyEngineBinding(f.binding, matching);
  expect(matching.callTool).toHaveBeenCalledWith("case.info", { caseId: firstCaseId });
  await expect(verifyEngineBinding(f.binding, connection(async () => ({ caseId: secondCaseId }))))
    .rejects.toMatchObject({ code: "lexorder_engine_case_mismatch", details: { expected: firstCaseId, actual: secondCaseId } });
  await expect(verifyEngineBinding(f.binding, connection(async () => ({ caseId: 7 }))))
    .rejects.toMatchObject({ code: "lexorder_engine_case_response" });
});

test("a missing or unsupported forum never falls back to mainland or dispatches creation", async () => {
  const f = await fixture();
  const openConnection = mock(async () => creationConnection(f.paths.caseDir));
  await writeLegalContext(f.workspace.path, null);
  await expect(ensureEngineBinding({ ...f, openConnection })).rejects.toMatchObject({ code: "lexorder_engine_forum_missing" });
  await writeLegalContext(f.workspace.path, "GB");
  await expect(ensureEngineBinding({ ...f, openConnection })).rejects.toMatchObject({ code: "lexorder_engine_jurisdiction_unsupported" });
  expect(openConnection).toHaveBeenCalledTimes(0);
  expect(await readJson(f.paths.requestPath)).toBeUndefined();
  expect(await readJson(f.bindingPath)).toBeUndefined();
});

test("the German forum is mapped to the actual engine profile ID before creation", async () => {
  const f = await fixture();
  await writeLegalContext(f.workspace.path, { forum: "DE", governingLaw: ["DE"], comparative: [] });
  const engine = connection(async (name, args) => {
    if (name === "request.status") return { status: "unknown" };
    if (name === "jurisdiction.get") { expect(args).toEqual({ id: "de" }); return { version: "synthetic-de-v1" }; }
    if (name === "case.create") {
      expect(args.primaryJurisdiction).toBe("de");
      await makeVault(f.paths.caseDir);
      await writeJson(join(f.paths.caseDir, ".lexorder", "case.json"), { caseId: firstCaseId, primaryJurisdiction: "de", relatedJurisdictions: [] });
      return { caseId: firstCaseId };
    }
    throw new Error("Unexpected engine tool");
  });
  expect(await ensureEngineBinding({ ...f, openConnection: async () => engine })).toMatchObject({ profileVersion: "synthetic-de-v1" });
  expect((await inspectEngineBinding(f.workspace, f.configuration.roots.appDataDir)).state).toBe("ready");
});

test("missing engine profiles produce a specific refusal and retain the creation journal", async () => {
  const f = await fixture();
  const engine = connection(async name => {
    if (name === "request.status") return { status: "unknown" };
    throw new Error("Synthetic missing profile");
  });
  await expect(ensureEngineBinding({ ...f, openConnection: async () => engine })).rejects.toMatchObject({ status: 422, code: "lexorder_engine_profile_unavailable" });
  expect(engine.callTool.mock.calls.map(call => call[0])).toEqual(["request.status", "jurisdiction.get"]);
  expect(await readJson(f.paths.requestPath)).toBeDefined();
  expect(await readJson(f.bindingPath)).toBeUndefined();
});

test("a changed matter cannot silently reuse or rebuild the old jurisdiction's vault", async () => {
  const f = await fixture();
  await ensureEngineBinding({ ...f, openConnection: async () => creationConnection(f.paths.caseDir) });
  const originalBinding = await readFile(f.bindingPath, "utf8");
  const originalManifest = await readFile(join(f.paths.caseDir, ".lexorder", "case.json"), "utf8");
  await writeLegalContext(f.workspace.path, { forum: "DE", governingLaw: ["DE"], comparative: [] });
  expect(await inspectEngineBinding(f.workspace, f.configuration.roots.appDataDir)).toMatchObject({ state: "case-mismatch" });
  const openConnection = mock(async () => creationConnection(f.paths.caseDir));
  await expect(ensureEngineBinding({ ...f, rebuild: true, openConnection })).rejects.toMatchObject({ code: "lexorder_engine_binding_invalid" });
  expect(openConnection).toHaveBeenCalledTimes(0);
  expect(await readFile(f.bindingPath, "utf8")).toBe(originalBinding);
  expect(await readFile(join(f.paths.caseDir, ".lexorder", "case.json"), "utf8")).toBe(originalManifest);
});
