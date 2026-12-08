import "./fixtures/browser-dom";
import { expect, mock, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLegalworkServerClient } from "../src/app/lib/legalwork-server";
import { StartWorkflowDialog, type StartWorkflowSelection } from "../src/react-app/domains/tasks/start-workflow-dialog";
import { setLocale } from "../src/i18n";
import { LexorderSkillCatalogSchema, LexorderSkillCatalogEntrySchema } from "@legalwork/types/lexorder-content-catalog";
import { taskRunMessageId, taskRunPrompt } from "@legalwork/types/task-runs";
import { z } from "zod";

const binary = process.env.LEGALWORK_TEST_OPENCODE_BIN;
const childRoot = process.env.LEGALWORK_OPTIONAL_WORKFLOW_CHILD;
const originals = ["workflow-cn-chronology", "workflow-cn-cite-check"];

if (!childRoot) {
  test.skipIf(!binary)("optional chronology and citation workflows use real install, picker, task and native-session contracts", async () => {
    const root = await mkdtemp(join(tmpdir(), "legalwork-optional-workflows-"));
    try {
      const child = Bun.spawn([process.execPath, "test", "--timeout", "90000", import.meta.path], { cwd: join(import.meta.dir, ".."),
        env: { ...process.env, LEGALWORK_OPTIONAL_WORKFLOW_CHILD: root }, stdout: "pipe", stderr: "pipe" });
      const [exit, stdout, stderr] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()]);
      if (exit !== 0) throw new Error(stdout + "\n" + stderr);
      expect(exit).toBe(0);
      for (const name of originals) expect(stdout).toContain(`"original":"${name}"`);
      for (const line of stdout.split("\n").filter(line => line.startsWith("OPTIONAL_RESULT="))) console.log(line);
    } finally { await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
  }, 180000);
} else {
  const os = await import("node:os");
  mock.module("node:os", () => ({ ...os, homedir: () => join(childRoot, "home") }));
  const { nativeDomainEngine, nativeChatResponse } = await import("../../server/src/opencode-plugins/native-domain-engine.test-support");
  const { ensureBundledWorkflows } = await import("../../server/src/bundled-workflows");
  const { prepareManagedCoreLibrary } = await import("../../server/src/managed-core-library");
  const { readFile } = await import("node:fs/promises");
  for (const original of originals) test(original, async () => {
    if (!binary) throw new Error("The released engine path is required.");
    let providerCalls = 0;
    const provider = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch() { providerCalls++; return nativeChatResponse(undefined, providerCalls); } });
    const fixture = await nativeDomainEngine({ binary, plugins: [], modelURL: provider.url.origin + "/v1", evidenceDirectory: childRoot,
      setup: async (config, root) => {
        process.env.LEGALWORK_RUNTIME_DB = join(root, "runtime.sqlite"); process.env.LEGALWORK_DATA_DIR = join(root, "private-data");
        await mkdir(join(root, "project", ".git"));
        await ensureBundledWorkflows(); await prepareManagedCoreLibrary(config);
      } });
    const client = createLegalworkServerClient({ baseUrl: fixture.serverURL, token: fixture.config.token, hostToken: fixture.config.hostToken });
    const auth = { Authorization: `Bearer ${fixture.config.token}`, "X-LegalWork-Host-Token": fixture.config.hostToken };
    const catalogUrl = fixture.serverURL + "/lexorder/workspaces/matter/skill-catalog";
    const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
    const queries = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    try {
      setLocale("zh");
      const before = (await client.listSkills("matter", { includeGlobal: true })).items.filter(item => item.kind === "workflow");
      expect(before).toHaveLength(4);
      const catalog = LexorderSkillCatalogSchema.parse(await (await fetch(catalogUrl + "?scope=global", { headers: auth })).json());
      const item = catalog.items.find(entry => entry.name === original); if (!item) throw new Error("Missing optional original");
      expect(item.state).toBe("available");
      const install = await fetch(catalogUrl + "/" + original + "/install", { method: "POST", headers: { ...auth, "content-type": "application/json" },
        body: JSON.stringify({ scope: "global", expectedVersion: item.version, expectedInstalledDigest: null }) });
      expect(install.status).toBe(200);
      const installed = z.object({ item: LexorderSkillCatalogEntrySchema }).parse(await install.json()).item;
      if (!installed.installedName) throw new Error("No native workflow ID");
      const available = (await client.listSkills("matter", { includeGlobal: true })).items.filter(entry => entry.kind === "workflow");
      expect(available).toHaveLength(5); expect(available.filter(entry => entry.name === installed.installedName)).toHaveLength(1);
      const remaining = LexorderSkillCatalogSchema.parse(await (await fetch(catalogUrl + "?scope=global", { headers: auth })).json());
      expect(remaining.items.find(entry => entry.name === originals.find(name => name !== original))?.state).toBe("available");
      const workspace = { id: "matter", path: fixture.directory, name: "Isolated optional workflow", displayNameResolved: "Isolated optional workflow", preset: "starter", workspaceType: "local" };
      const selected: { value: StartWorkflowSelection | null } = { value: null };
      await act(async () => root.render(<MemoryRouter><QueryClientProvider client={queries}><StartWorkflowDialog mode="workflow" taskTitle="Synthetic optional workflow task" workspaces={[workspace]} defaultWorkspaceId="matter" linkedProjectId="matter"
        initialSelection={{ workspaceId: "matter", workflowName: installed.installedName ?? "", applicabilityFilter: "all" }} baseUrl={fixture.serverURL} token={fixture.config.token} hostToken={fixture.config.hostToken} busy={false} onClose={() => {}} onStart={value => { selected.value = value; }} /></QueryClientProvider></MemoryRouter>));
      for (let attempt = 0; attempt < 100; attempt++) {
        await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
        const start = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(button => button.textContent === "开始" && !button.disabled);
        if (start) { await act(async () => start.click()); break; }
      }
      expect(selected.value?.workflowName).toBe(installed.installedName); expect(selected.value?.workspace.id).toBe("matter");
      const created = await client.createTask("matter", { title: "Synthetic optional workflow task", description: "Verify selected instructions; no domain deliverable is claimed.", projectId: "matter" });
      const prepared = (await client.createTaskRun("matter", created.task.id, { id: crypto.randomUUID(), workspaceId: "matter", workflowName: selected.value?.workflowName ?? null, model: { providerID: "fixture", modelID: "fixture" } })).run;
      await client.materializeTaskRun("matter", prepared.id);
      const frozen = prepared.inputs.find(file => file.path?.includes("/packages/") && file.filename === "SKILL.md");
      if (!frozen) throw new Error("The selected workflow instructions were not captured");
      expect(new TextDecoder().decode((await client.downloadTaskRunFile("matter", prepared.id, frozen.id)).data)).toContain(`name: ${installed.installedName}`);
      expect(await readFile(join(fixture.directory, frozen.path ?? ""), "utf8")).toContain(original === "workflow-cn-chronology" ? "lexorder_chronology" : "lexorder_cite_check");
      const session = await fixture.appClient.session.create({ location: fixture.location, title: "Isolated optional workflow run", metadata: { legalworkTaskRunId: prepared.id } });
      await client.updateTaskRun("matter", prepared.id, { sessionId: session.id });
      await client.dispatchSession("matter", session.id, { kind: "prompt", id: taskRunMessageId(prepared.id), text: taskRunPrompt(prepared), agent: "build", model: { providerID: "fixture", id: "fixture" }, waitForCompletion: true });
      const saved = (await client.getTaskRun("matter", prepared.id)).run;
      expect(saved).toMatchObject({ workflowName: installed.installedName, workspaceId: "matter", sessionId: session.id, dispatchStatus: "sent" });
      expect(saved.outputs).toHaveLength(0); expect(providerCalls).toBeGreaterThan(0);
      console.log("OPTIONAL_RESULT=" + JSON.stringify({ original, installedName: installed.installedName, runId: saved.id, project: saved.workspaceId, sessionId: saved.sessionId, workflowVersion: saved.workflowSnapshot?.sha256, outputCount: saved.outputs.length, model: "local-controlled-fixture" }));
    } finally {
      await act(async () => root.unmount()); queries.clear(); host.remove(); provider.stop(true); await fixture.close();
    }
  }, 90000);
}
