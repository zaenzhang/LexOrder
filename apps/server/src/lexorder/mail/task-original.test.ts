import { afterEach, beforeEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ApiError } from "../../errors.js";
import { taskStore, type RemoteTask } from "../../task-store.js";
import type { ServerConfig } from "../../types.js";
import { closeRuntimeProfileStorage } from "../../runtime-storage-lifecycle.js";
import { originalOfSubmission, taskOriginalMail } from "./task-original.js";

const ORG = "org_synthetic";
const EML = new TextEncoder().encode("From: a@example.test\r\nTo: intake@firm.example\r\nSubject: Synthetic\r\n\r\nBody\r\n");
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

let root = "";
let config: ServerConfig;
const previousDb = process.env.LEGALWORK_RUNTIME_DB;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "lexorder-task-original-"));
  process.env.LEGALWORK_RUNTIME_DB = join(root, "runtime.sqlite");
  config = {
    host: "127.0.0.1", port: 0, token: "synthetic", hostToken: "synthetic-host", configPath: join(root, "server.json"),
    approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: ["*"], readOnly: false, startedAt: Date.now(), tokenSource: "cli",
    hostTokenSource: "cli", logFormat: "pretty", logRequests: false, authorizedRoots: [root], workspaces: [],
  };
});

afterEach(async () => {
  await closeRuntimeProfileStorage(config);
  if (previousDb === undefined) delete process.env.LEGALWORK_RUNTIME_DB;
  else process.env.LEGALWORK_RUNTIME_DB = previousDb;
  await rm(root, { recursive: true, force: true });
});

const TASK_ID = "11111111-1111-4111-8111-111111111111";

function intakeTask(overrides: Partial<RemoteTask> & { id?: string } = {}): RemoteTask {
  const id = overrides.id ?? TASK_ID;
  return {
    id, origin: "intake", projectId: null, title: "Synthetic mail", description: "",
    status: "open", priority: 2, tags: [], dueDate: null, assigneeUserId: null, assigneeName: null, createdByUserId: null,
    endpointId: null, endpointName: null, submissionId: null, assignmentNote: null, workflowHubItemId: null, workflowVersion: null,
    cloudRunId: null, lastLocalRunAt: null, notes: [],
    attachments: [
      { id: `${id}-original`, filename: "原始邮件.eml", contentType: "message/rfc822", size: EML.byteLength },
      { id: `${id}-forwarded`, filename: "转发.eml", contentType: "message/rfc822", size: 12 },
    ],
    submission: { rawPayload: { subject: "Synthetic", original: { filename: "原始邮件.eml", size: EML.byteLength, sha256: sha(EML) } } },
    createdAt: "2026-12-10T08:00:00.000Z", updatedAt: "2026-12-10T08:00:01.000Z", deletedAt: null,
    ...overrides,
  };
}

async function failure(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(() => null, (reason: unknown) => reason);
  if (!(error instanceof ApiError)) throw new Error("expected an ApiError");
  return error;
}

test("the original is the attachment the submission names, not any .eml", async () => {
  expect(originalOfSubmission(intakeTask().submission)).toEqual({ filename: "原始邮件.eml", size: EML.byteLength, sha256: sha(EML) });
  expect(originalOfSubmission({ rawPayload: { subject: "No original" } })).toBeNull();
  expect(originalOfSubmission({ rawPayload: { original: null } })).toBeNull();
  expect(originalOfSubmission("not a submission")).toBeNull();
});

test("returns the cached original, and the task's project for the route to check", async () => {
  const store = await taskStore(config);
  const task = store.applyRemoteTask(intakeTask(), ORG);
  await store.cacheAttachment(task.id, `${TASK_ID}-original`, EML);

  const original = await taskOriginalMail(config, task.id);
  expect(original.projectId).toBeNull();
  expect(sha(original.bytes)).toBe(sha(EML));
});

test("refuses bytes that do not match the digest the platform recorded", async () => {
  const store = await taskStore(config);
  const task = store.applyRemoteTask(intakeTask(), ORG);
  const altered = new Uint8Array(EML);
  altered[0] = 0x66;
  await store.cacheAttachment(task.id, `${TASK_ID}-original`, altered);
  expect((await failure(taskOriginalMail(config, task.id))).code).toBe("lexorder_task_mail_changed");
});

test("a task without the original, an unknown task, and an original still on the platform", async () => {
  const store = await taskStore(config);
  const noOriginal = store.applyRemoteTask(intakeTask({ id: "44444444-4444-4444-8444-444444444444", submission: { rawPayload: { subject: "x" } } }), ORG);
  expect((await failure(taskOriginalMail(config, noOriginal.id))).code).toBe("lexorder_task_mail_original");

  const wrongSize = store.applyRemoteTask(intakeTask({
    id: "55555555-5555-4555-8555-555555555555",
    submission: { rawPayload: { original: { filename: "原始邮件.eml", size: EML.byteLength + 1, sha256: sha(EML) } } },
  }), ORG);
  expect((await failure(taskOriginalMail(config, wrongSize.id))).code).toBe("lexorder_task_mail_original");

  expect((await failure(taskOriginalMail(config, "66666666-6666-4666-8666-666666666666"))).status).toBe(404);

  const remote = store.applyRemoteTask(intakeTask(), ORG);
  expect((await failure(taskOriginalMail(config, remote.id))).code).toBe("task_attachment_offline");
});
