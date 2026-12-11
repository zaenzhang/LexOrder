import { expect, spyOn, test } from "bun:test";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { backOfficeTestConfig } from "./back-office/config.test-support.js";
import { startServer, type StartedServer } from "./server.js";
import { calendarStore } from "./calendar/store.js";
import { onSyncChange } from "./app-sync-events.js";
import { writeEigenweltConnection } from "./eigenwelt-connection-store.js";
import { scheduleTaskSync } from "./task-sync.js";
import { scheduleProjectSync } from "./project-sync.js";
import { taskStore } from "./task-store.js";
import type { IntakeTask } from "./eigenwelt-intake.js";
import { AssistantSessionAccess } from "./assistant-session-access.js";
import { revokeWikiAgentSession } from "./wiki/agent-access.js";
import { assistantProactivityStore } from "./assistant-proactivity-store.js";

async function until(check: () => boolean | Promise<boolean>, timeout = 4000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await check()) return;
    await new Promise<void>(done => setTimeout(done, 20));
  }
  throw new Error("The surviving server did not finish its automatic work.");
}

function remoteTask(): IntakeTask {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(), origin: "desktop", projectId: null, endpointId: null, endpointName: null, submissionId: null,
    title: "Synthetic shared-profile task", description: "Synthetic task from another desktop", status: "open", priority: 2,
    dueDate: null, assigneeUserId: null, assigneeName: null, createdByUserId: "synthetic-user", assignmentNote: null,
    workflowHubItemId: null, workflowVersion: null, cloudRunId: null, lastLocalRunAt: null, attachments: [], tags: [],
    createdAt: now, updatedAt: now, deletedAt: null,
  };
}

for (const sharedConfig of [false, true]) for (const stopFirst of [0, 1]) {
  test(`shared profile keeps server ${stopFirst ? "A" : "B"} active after ${stopFirst ? "B" : "A"} stops (${sharedConfig ? "same config" : "different configs"})`, async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "shared-server-life-")));
    const counters = { tasks: 0, projects: 0 };
    const task = remoteTask();
    let publishTask = false;
    const platform = Bun.serve({
      hostname: "127.0.0.1", port: 0,
      fetch(request) {
        const path = new URL(request.url).pathname;
        if (path === "/api/sync/dataset") return Response.json({ datasetId: null });
        if (path === "/api/intake/tasks") { counters.tasks++; return Response.json({ tasks: publishTask ? [task] : [], nextCursor: null }); }
        if (path === "/api/projects") { counters.projects++; return Response.json({ projects: [], nextCursor: null }); }
        if (path === "/api/intake/members") return Response.json({ members: [] });
        if (path === "/api/hub") return Response.json({ items: [] });
        if (path === "/api/dms/folders") return Response.json({ path: [], folders: [], files: [] });
        return Response.json({ code: "synthetic_not_found" }, { status: 404 });
      },
    });
    const platformURL = "http://127.0.0.1:" + platform.port;
    const environment = {
      EIGENWELT_PLATFORM_URL: platformURL, LEGALWORK_RUNTIME_DB: join(root, "runtime.sqlite"), LEGALWORK_DATA_DIR: join(root, "data"),
      LEGALWORK_PROJECTS_DIR: join(root, "projects"), LEGALWORK_TOKEN_STORE: join(root, "tokens.json"), LEGALWORK_STORAGE_STORE: join(root, "storage.json"),
    };
    const previous = new Map(Object.keys(environment).map(name => [name, process.env[name]]));
    Object.assign(process.env, environment);
    const configA = backOfficeTestConfig(root, { autoDownloadOcr: false });
    const configB = sharedConfig ? configA : backOfficeTestConfig(root, { autoDownloadOcr: false });
    const configs = [configA, configB];
    const servers: StartedServer[] = [];
    let reopened: StartedServer | undefined;
    let stopListening = () => {};
    let restoreScan = () => {};
    let seed: AssistantSessionAccess | undefined;
    let probe: AssistantSessionAccess | undefined;
    try {
      await writeEigenweltConnection(configA, { platformURL, platformToken: "synthetic-token", account: {
        userId: "synthetic-user", userName: "Synthetic", userEmail: "synthetic@example.test", orgId: "synthetic-org", orgName: "Synthetic firm", orgRole: "org:admin",
      } });
      servers.push(await startServer(configA));
      servers.push(await startServer(configB));
      const activeConfig = configs[1 - stopFirst], activeServer = servers[1 - stopFirst];
      const matter = { id: "synthetic-matter", name: "Synthetic matter", path: root, preset: "starter", workspaceType: "local" } satisfies typeof activeConfig.workspaces[number];
      configA.workspaces.push(matter);
      if (configB !== configA) configB.workspaces.push(matter);
      const calendar = await calendarStore(activeConfig);
      expect(await calendarStore(configs[stopFirst])).toBe(calendar);
      const proactivity = await assistantProactivityStore(configA);
      expect(await assistantProactivityStore(configB)).toBe(proactivity);
      seed = await AssistantSessionAccess.open(join(root, "runtime.sqlite"), activeConfig);
      await seed.authorize("synthetic-worker", root, { scope: "owner" });
      seed.close(); seed = undefined;

      // These profile rounds are pending while the first instance stops. Its
      // stop must keep the surviving instance's pending work and watchers.
      const before = { ...counters };
      publishTask = true;
      scheduleTaskSync(activeConfig, 150);
      scheduleProjectSync(activeConfig, 150);
      await servers[stopFirst].stop();
      expect((await fetch("http://127.0.0.1:" + activeServer.port + "/health")).status).toBe(200);
      expect(calendar.list(matter.id)).toEqual([]);
      expect(proactivity.scratchpad().revision).toBeGreaterThanOrEqual(0);
      await until(async () => counters.tasks > before.tasks && counters.projects > before.projects
        && (await taskStore(activeConfig)).getTask(task.id)?.title === task.title);
      expect((await taskStore(activeConfig)).getSyncState("synthetic-org").lastError).toBeNull();

      // Only a live server-owned observer can persist this revocation: the
      // seeding observer was removed before the first server stopped.
      revokeWikiAgentSession(activeConfig, "synthetic-worker");
      probe = await AssistantSessionAccess.open(join(root, "runtime.sqlite"), { ...activeConfig });
      await expect(probe.prepare("synthetic-worker", root, { scope: "owner" })).rejects.toMatchObject({ code: "assistant_session_reauthorization" });
      probe.close(); probe = undefined;

      let reminders = 0;
      stopListening = onSyncChange(activeConfig, change => { if (change === "reminders") reminders++; });
      const scans = spyOn(calendar, "list");
      restoreScan = () => scans.mockRestore();
      const scannedBefore = scans.mock.calls.length;
      const item = calendar.create(matter.id, { title: "Synthetic reminder", start: new Date(Date.now() + 1500).toISOString(), timeZone: "UTC", reminders: [0] });
      await until(() => reminders > 0);
      expect(scans.mock.calls.length).toBeGreaterThan(scannedBefore);
      expect(calendar.get(matter.id, item.id).title).toBe("Synthetic reminder");
      restoreScan(); restoreScan = () => {};
      stopListening(); stopListening = () => {};

      await Promise.all([activeServer.stop(), activeServer.stop()]);
      expect(() => calendar.list(matter.id)).toThrow();
      expect(() => proactivity.scratchpad()).toThrow();
      const restartConfig = backOfficeTestConfig(root, { autoDownloadOcr: false });
      reopened = await startServer(restartConfig);
      expect((await calendarStore(restartConfig)).get(matter.id, item.id).title).toBe("Synthetic reminder");
      expect((await taskStore(restartConfig)).getTask(task.id)?.title).toBe(task.title);
      await reopened.stop(); reopened = undefined;
    } finally {
      stopListening(); restoreScan(); seed?.close(); probe?.close();
      await Promise.all(servers.map(server => server.stop()));
      await reopened?.stop();
      await platform.stop(true);
      for (const [name, value] of previous) {
        if (value === undefined) delete process.env[name]; else process.env[name] = value;
      }
      if (resolve(dirname(root)) !== resolve(tmpdir()) || !basename(root).startsWith("shared-server-life-")) throw new Error("Unexpected lifecycle fixture path.");
      await rm(root, { recursive: true, force: true });
    }
  }, 15_000);
}
