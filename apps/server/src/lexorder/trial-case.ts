import { constants } from "node:fs";
import { copyFile, mkdir, readdir, stat } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { z } from "zod";
import { ApiError } from "../errors.js";
import { withFileWriteLock } from "../file-write-lock.js";
import { projectHome } from "../project-storage.js";
import { resolveWorkspaceFile, workspaceContentPath } from "../project-storage-paths.js";
import { createLocalProjectFolder, registerLocalProject } from "../routes/workspaces.js";
import type { ServerConfig, WorkspaceInfo } from "../types.js";
import { isMissingFile, readJson, writeJson } from "./json-store.js";
import { lexorderResources } from "./resources.js";
import { lexorderSettingsPath } from "./settings-path.js";

const trialName = "设备买卖合同纠纷（合成演练）";
const allocationSchema = z.strictObject({ folderPath: z.string().min(1), id: z.string().min(1).optional() });
const receiptSchema = z.discriminatedUnion("stage", [
  z.strictObject({ version: z.literal(1), stage: z.literal("allocated"), allocation: allocationSchema }),
  z.strictObject({ version: z.literal(1), stage: z.literal("ready"), allocation: allocationSchema, workspaceId: z.string().min(1) }),
]);
export type TrialCaseResult = { workspaceId: string; reused: boolean; synthetic: true };

export function trialCaseReceiptPath(config: Pick<ServerConfig, "configPath">) {
  const profile = config.configPath?.trim();
  if (!profile) throw new ApiError(422, "lexorder_trial_profile", "请先保存当前服务器配置，再打开演练案件。");
  return join(lexorderSettingsPath(config, "trial-case"), basename(profile) + ".json");
}

async function readTrialReceipt(path: string) {
  try {
    const raw = await readJson(path);
    return raw === undefined ? undefined : receiptSchema.parse(raw);
  } catch { throw new ApiError(503, "lexorder_trial_state", "无法读取原演练案件登记，请检查服务器存储后重试；未建立第二份样例。"); }
}

export async function assertTrialWorkspace(config: ServerConfig, workspace: WorkspaceInfo) {
  const receipt = await readTrialReceipt(trialCaseReceiptPath(config));
  if (receipt?.stage !== "ready" || receipt.workspaceId !== workspace.id || workspace.workspaceType !== "local"
    || resolve(workspaceContentPath(workspace)) !== resolve(receipt.allocation.folderPath))
    throw new ApiError(404, "lexorder_trial_not_registered", "请从帮助中的五步演练打开本机的演练案件。");
}

async function copyOriginals(source: string, roots: { path: string; contentPath: string }, relative = "") {
  for (const entry of await readdir(join(source, relative), { withFileTypes: true })) {
    const file = relative ? relative + "/" + entry.name : entry.name;
    if (entry.isSymbolicLink()) throw new ApiError(422, "lexorder_trial_link", "随包样例含链接，无法建立演练副本。");
    const destination = resolveWorkspaceFile(roots, file).path;
    if (entry.isDirectory()) {
      await mkdir(destination, { recursive: true });
      await copyOriginals(source, roots, file);
    } else if (entry.isFile()) {
      await mkdir(dirname(destination), { recursive: true });
      try { await copyFile(join(source, file), destination, constants.COPYFILE_EXCL); }
      catch (error) {
        // A retry never overwrites an original or a user's edits.
        if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
      }
    }
  }
}

/** Explicit first-use/help action. Never called by opening an ordinary case. */
export async function openTrialCase(config: ServerConfig): Promise<TrialCaseResult> {
  if (config.readOnly) throw new ApiError(403, "read_only", "服务器为只读，无法创建可写演练副本。");
  const receiptPath = trialCaseReceiptPath(config);
  return withFileWriteLock(receiptPath, async () => {
    const previous = await readTrialReceipt(receiptPath);
    if (previous?.stage === "ready") {
      const workspace = config.workspaces.find(item => item.id === previous.workspaceId);
      if (workspace && (workspace.workspaceType !== "local" || resolve(workspaceContentPath(workspace)) !== resolve(previous.allocation.folderPath)))
        throw new ApiError(409, "lexorder_trial_identity", "演练案件登记已变化，请检查原登记；未建立第二份样例。");
      const directory = workspace ? workspaceContentPath(workspace) : previous.allocation.folderPath;
      const info = await stat(directory).catch((error: unknown) => { if (!isMissingFile(error)) throw error; return undefined; });
      if (!info?.isDirectory()) throw new ApiError(404, "lexorder_trial_missing", "演练案件的文件夹已移除，请恢复原文件夹后重开；已有登记和改动未被重建。");
      if (workspace) return { workspaceId: workspace.id, reused: true, synthetic: true };
      const restored = await registerLocalProject(config, { ...previous.allocation, name: trialName, preset: "starter", position: "last" });
      if (restored.workspace.id !== previous.workspaceId) throw new ApiError(409, "lexorder_trial_identity", "演练案件登记已变化，请检查原登记；未建立第二份样例。");
      return { workspaceId: restored.workspace.id, reused: true, synthetic: true };
    }

    const allocation = previous?.allocation ?? await createLocalProjectFolder(config, trialName);
    if (!previous) await writeJson(receiptPath, { version: 1, stage: "allocated", allocation });
    const roots = { path: allocation.id ? projectHome(config, allocation.id) : allocation.folderPath, contentPath: allocation.folderPath };
    await mkdir(roots.path, { recursive: true });
    await copyOriginals(join(lexorderResources(), "samples", "trial-case"), roots);
    const { workspace, persisted } = await registerLocalProject(config, { ...allocation, name: trialName, preset: "starter", position: "last" });
    if (!persisted) throw new ApiError(503, "lexorder_trial_unsaved", "演练案件配置尚未保存，请重试原操作；不会另建案件。");
    await writeJson(receiptPath, { version: 1, stage: "ready", allocation, workspaceId: workspace.id });
    return { workspaceId: workspace.id, reused: Boolean(previous), synthetic: true };
  });
}
