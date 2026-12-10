import { randomUUID } from "node:crypto";
import { rm, stat } from "node:fs/promises";
import { Worker } from "node:worker_threads";
import type { EvidenceExportJob, EvidenceExportProgress } from "@legalwork/types/lexorder-evidence";
import { ApiError } from "../../errors.js";
import { canonicalFilePath } from "../../file-write-lock.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import { readJson } from "../json-store.js";
import { compactLocalDate } from "../local-time.js";
import { EvidenceBundleMapSchema, EvidenceExportErrorSchema, EvidenceExportProgressSchema } from "../schema.js";
import { evidenceExportNames } from "./bundle-map.js";
import type { EvidenceWorkerInput } from "./export-worker.js";
import { evidenceListPath, readEvidenceExportList } from "./store.js";

type JobState = Exclude<EvidenceExportJob, { status: "complete" }> |
  Omit<Extract<EvidenceExportJob, { status: "complete" }>, "bundle">;
type Job = { key: string; state: JobState; folder?: string; finishedAt?: number };
const jobs = new Map<string, Job>();
const maxPending = 4;
const retentionMs = 24 * 60 * 60 * 1000;
const workerTimeoutMs = 5 * 60 * 1000;
let pending: Promise<void> = Promise.resolve();

function pruneJobs() {
  let completed = 0;
  for (const [id, job] of [...jobs].reverse()) {
    if (job.finishedAt !== undefined && (++completed > 100 || Date.now() - job.finishedAt > retentionMs)) jobs.delete(id);
  }
}

async function readJob(workspace: WorkspaceRoots, job: Job): Promise<EvidenceExportJob> {
  const result = job.state;
  if (result.status !== "complete") return result;
  try {
    const path = resolveWorkspaceFile(workspace, `${job.folder}/${evidenceExportNames.map}`).path;
    const bundle = EvidenceBundleMapSchema.parse(await readJson(path));
    if (bundle.exportId !== result.id || bundle.listRevision !== result.listRevision) throw new Error("Invalid evidence export map");
    return { ...result, bundle };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(503, "lexorder_evidence_map_unreadable", "无法读取本次导出的页码映射。请检查“证据导出”文件夹后重试。");
  }
}

const jobKey = async (workspace: WorkspaceRoots) => canonicalFilePath(await evidenceListPath(workspace));

export async function readLatestEvidenceExport(workspace: WorkspaceRoots): Promise<EvidenceExportJob | null> {
  const key = await jobKey(workspace);
  pruneJobs();
  const job = [...jobs.values()].reverse().find(entry => entry.key === key);
  return job ? readJob(workspace, job) : null;
}

export async function readEvidenceExport(workspace: WorkspaceRoots, id: string): Promise<EvidenceExportJob> {
  const key = await jobKey(workspace);
  pruneJobs();
  const job = jobs.get(id);
  if (!job || job.key !== key) throw new ApiError(404, "lexorder_evidence_job_missing", "未找到本次导出任务。请查看最近一次输出，或重新导出。");
  return readJob(workspace, job);
}

export async function startEvidenceExport(workspace: WorkspaceRoots, revision: number): Promise<EvidenceExportJob> {
  const key = await jobKey(workspace);
  await readEvidenceExportList(workspace, revision);
  pruneJobs();
  const active = [...jobs.values()].filter(job => job.finishedAt === undefined);
  const running = active.find(job => job.key === key);
  if (running) {
    if (running.state.listRevision === revision) return readJob(workspace, running);
    throw new ApiError(409, "lexorder_evidence_export_busy", "当前案件已有导出任务，请等待完成后再导出。");
  }
  if (active.length >= maxPending) {
    throw new ApiError(429, "lexorder_evidence_export_limit", "证据导出任务已排满，请等待当前任务完成后重试。");
  }
  const createdAt = new Date().toISOString();
  const id = `${createdAt.replace(/[-:.]/g, "")}-${randomUUID()}`;
  const state: JobState = { id, listRevision: revision, status: "queued" };
  const job: Job = { key, state };
  jobs.set(id, job);
  // Keep the worker count bounded regardless of which case submitted the job.
  const { path, contentPath, previousPath, previousPaths } = workspace;
  pending = pending.then(() => runExport(job, { path, contentPath, previousPath, previousPaths }, createdAt));
  return state;
}

function workerFailure() {
  return new ApiError(503, "lexorder_evidence_export_worker", "证据导出任务意外中断。请检查材料和可用内存后重试；原材料及历史导出保留。");
}

async function runExport(job: Job, workspace: WorkspaceRoots, createdAt: string) {
  const { id, listRevision } = job.state;
  const identity = { id, listRevision };
  try {
    const list = await readEvidenceExportList(workspace, listRevision);
    job.state = { ...identity, status: "running", progress: { stage: "reading", completed: 0, total: list.items.length } };
    // Exports run one at a time, so the first free "证据导出/20261210-第N次" stays free until this one is published.
    const base = `证据导出/${compactLocalDate(createdAt)}-第`;
    let number = 1;
    while (await stat(resolveWorkspaceFile(workspace, `${base}${number}次`).path).then(() => true, () => false)) number++;
    job.folder = `${base}${number}次`;
    await runWorker({ workspace, list, exportId: id, createdAt, folder: job.folder }, progress => {
      job.state = { ...identity, status: "running", progress };
    });
    job.state = { ...identity, status: "complete" };
  } catch (error) {
    const failure = error instanceof ApiError ? error : workerFailure();
    job.state = { ...identity, status: "failed", error: { code: failure.code, message: failure.message } };
  } finally {
    job.finishedAt = Date.now();
  }
}

async function runWorker(input: EvidenceWorkerInput, onProgress: (progress: EvidenceExportProgress) => void) {
  const worker = new Worker(new URL("./export-worker.js", import.meta.url), { workerData: input, execArgv: [] });
  let timer: ReturnType<typeof setTimeout> | undefined;
  let success = false;
  try {
    await new Promise<void>((resolve, reject) => {
      worker.on("message", (value: unknown) => {
        if (typeof value !== "object" || value === null) return reject(workerFailure());
        if ("progress" in value) {
          const progress = EvidenceExportProgressSchema.safeParse(value.progress);
          if (progress.success) onProgress(progress.data);
          else reject(workerFailure());
        } else if ("complete" in value && value.complete === true) {
          resolve();
        } else if ("error" in value) {
          const error = EvidenceExportErrorSchema.safeParse(value.error);
          reject(error.success ? new ApiError(503, error.data.code, error.data.message) : workerFailure());
        } else reject(workerFailure());
      });
      worker.once("error", () => reject(workerFailure()));
      worker.once("exit", () => reject(workerFailure()));
      timer = setTimeout(() => reject(new ApiError(503, "lexorder_evidence_export_timeout",
        "证据导出超过处理时限。请分卷导出后重试；原材料及历史导出保留。")), workerTimeoutMs);
    });
    success = true;
  } finally {
    clearTimeout(timer);
    await worker.terminate();
    if (!success) {
      try {
        const staging = resolveWorkspaceFile(input.workspace, `证据导出/.${input.exportId}.tmp`).path;
        await rm(staging, { recursive: true, force: true });
      } catch { /* An inaccessible staging folder can be recovered on disk. */ }
    }
  }
}
