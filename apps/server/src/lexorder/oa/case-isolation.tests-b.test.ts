import { afterEach, expect, spyOn, test } from "bun:test";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { WorkspaceInfo } from "../../types.js";
import { readMatterFacts, writeMatterFacts } from "../matter/store.js";
import { createOaAdapter } from "./adapter.js";
import { readOaMapping } from "./mapping.js";
import { OaSettingsInputSchema } from "./schema.js";
import { readOaSettings } from "./settings.js";
import { oaConnectionKey, readOaState } from "./store.js";

const cleanups: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

function overrideEnvironment(name: string, value: string) {
  const previous = process.env[name];
  process.env[name] = value;
  cleanups.push(() => { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; });
}

function deferred() {
  let release = () => {};
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}

type RemoteRecord = { id: string; fields: Record<string, string> };
const numberA = "(2026)合成民初101号";
const numberB = "(2026)合成民初102号";
const remote = (id: string, number: string, court: string): RemoteRecord => ({ id, fields: { case_number: number, court } });

function input(baseUrl = "https://oa.synthetic.invalid", expectedRevision = 0) {
  return OaSettingsInputSchema.parse({
    expectedRevision, enabled: true, baseUrl, pushPath: "/cases/{id}", pullPath: "/cases", pushMethod: "PUT",
    pushEnabled: true, pullEnabled: true, intervalMinutes: 30, mappingId: "generic-rest", timeoutSeconds: 30,
    maxAttempts: 3, auth: { kind: "bearer", secret: "synthetic-only-secret" },
  });
}

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-tests-b-oa-isolation-"));
  cleanups.push(() => rm(root, { recursive: true, force: true }));
  overrideEnvironment("LEGALWORK_STORAGE_STORE", join(root, "file-storage.json"));
  overrideEnvironment("LEGALWORK_ENCRYPTION_KEY", "synthetic-tests-b-oa-key");
  const config = { configPath: join(root, "server.json"), readOnly: false };
  const a: WorkspaceInfo = { id: "case-a", name: "Synthetic case A", path: join(root, "case-a"), workspaceType: "local", preset: "default" };
  const b: WorkspaceInfo = { id: "case-b", name: "Synthetic case B", path: join(root, "case-b"), workspaceType: "local", preset: "default" };
  await Promise.all([mkdir(a.path), mkdir(b.path)]);
  await writeMatterFacts(a.path, { caseNumber: numberA, court: "" });
  await writeMatterFacts(b.path, { caseNumber: numberB, court: "" });
  const state: {
    visible: WorkspaceInfo[]; records: RemoteRecord[];
    respond?: (url: URL, init: RequestInit) => Response | Promise<Response>;
  } = { visible: [a, b], records: [remote("REMOTE-A", numberA, "合成甲法院"), remote("REMOTE-B", numberB, "合成乙法院")] };
  const requests: { method: string; url: string; body: unknown }[] = [];
  const nativeFetch = globalThis.fetch;
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(
    async (raw: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(String(raw));
      if (!url.hostname.endsWith(".synthetic.invalid")) throw new Error("Unexpected nonsynthetic endpoint");
      requests.push({ method: init.method ?? "GET", url: url.href,
        body: typeof init.body === "string" && init.body ? JSON.parse(init.body) : undefined });
      if (state.respond) return state.respond(url, init);
      return Response.json(init.method === "GET" ? { data: { cases: state.records } } : {});
    },
    { preconnect: nativeFetch.preconnect },
  ));
  cleanups.push(() => fetch.mockRestore());
  const adapter = createOaAdapter({ config, listWorkspaces: () => state.visible });
  await adapter.saveSettings(input());
  async function persisted() {
    const saved = await readOaSettings(config);
    const mapping = await readOaMapping(config, saved.mappingId);
    const key = oaConnectionKey(saved, mapping);
    return { key, state: await readOaState(config, key) };
  }
  return { config, a, b, adapter, state, requests, persisted };
}

test("OA keeps two case bindings and push payloads separate", async () => {
  const local = await fixture();
  expect((await local.adapter.pull()).record.status).toBe("success");
  expect((await readMatterFacts(local.a.path)).court).toBe("合成甲法院");
  expect((await readMatterFacts(local.b.path)).court).toBe("合成乙法院");
  expect((await local.persisted()).state.bindings.map(binding => [binding.workspaceId, binding.remoteId]))
    .toEqual([["case-a", "REMOTE-A"], ["case-b", "REMOTE-B"]]);
  await writeMatterFacts(local.a.path, { lawyer: "合成甲案律师" });
  expect((await local.adapter.push(local.a.id)).record).toMatchObject({ status: "success", workspaceId: "case-a" });
  const writes = local.requests.filter(request => request.method !== "GET");
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ url: "https://oa.synthetic.invalid/cases/REMOTE-A", body: {
    data: { case: { id: "REMOTE-A", fields: { case_number: numberA, court: "合成甲法院", lawyer: "合成甲案律师" } } },
  } });
  expect((await readMatterFacts(local.b.path)).lawyer).toBe("");
});

test("an unresolved conflict in case A does not block or overwrite case B's merge", async () => {
  const local = await fixture();
  await local.adapter.pull();
  await writeMatterFacts(local.a.path, { court: "合成甲案本地修改" });
  local.state.records = [remote("REMOTE-A", numberA, "合成甲案远端修改"), remote("REMOTE-B", numberB, "合成乙案远端修改")];
  expect((await local.adapter.pull()).record).toMatchObject({ status: "partial", conflictCount: 1 });
  expect((await readMatterFacts(local.a.path)).court).toBe("合成甲案本地修改");
  expect((await readMatterFacts(local.b.path)).court).toBe("合成乙案远端修改");
  const conflicts = (await local.adapter.conflicts()).conflicts;
  expect(conflicts).toHaveLength(1);
  expect(conflicts[0]).toMatchObject({ workspaceId: "case-a", remoteId: "REMOTE-A", field: "court",
    local: "合成甲案本地修改", remote: "合成甲案远端修改", base: "合成甲法院", state: "open" });
});

test("duplicate local case numbers stay unmatched and do not silently export an arbitrary case", async () => {
  const local = await fixture();
  await writeMatterFacts(local.b.path, { caseNumber: numberA });
  local.state.records = [remote("REMOTE-AMBIGUOUS", numberA, "不应写入的合成法院")];
  expect((await local.adapter.pull()).record.status).toBe("partial");
  expect((await readMatterFacts(local.a.path)).court).toBe("");
  expect((await readMatterFacts(local.b.path)).court).toBe("");
  expect((await local.adapter.unmatched()).records).toMatchObject([{ remoteId: "REMOTE-AMBIGUOUS" }]);
  expect((await local.adapter.push(local.a.id)).record.status).toBe("skipped");
  expect(local.requests.every(request => request.method === "GET")).toBe(true);
  expect((await local.persisted()).state.bindings.every(binding => binding.remoteId === undefined)).toBe(true);
});

test("duplicate remote IDs across pages invalidate the full pull before either case is changed", async () => {
  const local = await fixture();
  local.state.respond = url => Response.json(url.searchParams.has("cursor")
    ? { data: { cases: [remote("REMOTE-A", numberB, "跨页重复编号")] } }
    : { data: { cases: [remote("REMOTE-A", numberA, "第一页合成值")], nextCursor: "synthetic-page-2" } });
  const result = await local.adapter.pull();
  expect(result.record.status).toBe("failed");
  expect(result.record.message).toContain("跨页出现重复记录编号");
  expect(local.requests).toHaveLength(2);
  expect(local.requests[1]?.url).toBe("https://oa.synthetic.invalid/cases?cursor=synthetic-page-2");
  expect((await readMatterFacts(local.a.path)).court).toBe("");
  expect((await readMatterFacts(local.b.path)).court).toBe("");
  expect((await local.persisted()).state.bindings.every(binding => binding.remoteId === undefined)).toBe(true);
});

test("switching OA servers gives a new binding namespace while retaining the previous one", async () => {
  const local = await fixture();
  await local.adapter.pull();
  const previous = await local.persisted();
  await local.adapter.saveSettings(input("https://other.synthetic.invalid", 1));
  const current = await local.persisted();
  expect(current.key).not.toBe(previous.key);
  expect(current.state.bindings.every(binding => binding.remoteId === undefined)).toBe(true);
  expect(current.state.jobs).toEqual([]);
  expect(current.state.conflicts).toEqual([]);
  expect(current.state.unmatched).toEqual([]);
  expect(await readOaState(local.config, previous.key)).toEqual(previous.state);
});

test("a previously bound inaccessible case is not rematched to another visible case", async () => {
  const local = await fixture();
  await local.adapter.pull();
  local.state.visible = [local.b];
  local.state.records = [remote("REMOTE-A", numberB, "错误目标值"), remote("REMOTE-B", numberB, "合成乙法院更新")];
  expect((await local.adapter.pull()).record.status).toBe("partial");
  expect((await readMatterFacts(local.a.path)).court).toBe("合成甲法院");
  expect((await readMatterFacts(local.b.path)).court).toBe("合成乙法院更新");
  expect((await local.adapter.unmatched()).records).toMatchObject([{ remoteId: "REMOTE-A", reason: "原关联案件目前不可访问，请恢复案件或核对关联。" }]);
  await expect(local.adapter.push(local.a.id)).rejects.toMatchObject({ status: 404, code: "lexorder_oa_workspace" });
  expect(local.requests.every(request => request.method === "GET")).toBe(true);
});

test("a late response after user cancellation does not merge either case", async () => {
  const local = await fixture();
  const entered = deferred();
  const finish = deferred();
  cleanups.push(() => finish.release());
  local.state.respond = async () => {
    entered.release();
    await finish.promise;
    return Response.json({ data: { cases: local.state.records } });
  };
  const controller = new AbortController();
  const pending = local.adapter.pull(controller.signal);
  await entered.promise;
  controller.abort(new Error("Synthetic user cancellation"));
  finish.release();
  const result = await pending;
  expect(result.record.status).toBe("failed");
  expect(result.record.message).toContain("OA 拉取已中断");
  expect((await readMatterFacts(local.a.path)).court).toBe("");
  expect((await readMatterFacts(local.b.path)).court).toBe("");
  expect((await local.persisted()).state.bindings.every(binding => binding.remoteId === undefined)).toBe(true);
});
