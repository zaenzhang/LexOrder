import { createHash } from "node:crypto";
import { lstat, mkdir, readdir, realpath } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, win32 } from "node:path";
import { z } from "zod";
import type { LexorderEngineBinding } from "@legalwork/types/lexorder-engine";
import { ApiError } from "../../errors.js";
import { canonicalFilePath } from "../../file-write-lock.js";
import { writeJson } from "../json-store.js";

export type EngineWorkspace = { id: string; path: string; name: string };

// Rust passes provider to GOOSE_PROVIDER; vendor is separate audit metadata. No credentials.
export const EngineModelTargetSchema = z.object({
  provider: z.string().trim().min(1), model: z.string().trim().min(1),
  local: z.boolean(), crossesBorder: z.boolean(), vendor: z.string().min(1).optional(),
  location: z.object({ regions: z.array(z.string()), declaredAt: z.string().datetime() }).strict().optional(),
  configurationHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  jurisdictionTransfers: z.array(z.object({
    jurisdiction: z.object({ id: z.string(), version: z.string() }).strict(), crossesBorder: z.boolean(),
  }).strict()).optional(),
}).strict();
export type EngineModelTarget = z.infer<typeof EngineModelTargetSchema>;

export const EngineGooseSettingsSchema = z.object({
  executable: z.string().min(1),
  expectedVersionOutput: z.string().refine(value => value.trim().length > 0 && !value.includes("${")),
  workingDirectory: z.string().min(1),
  timeoutSeconds: z.number().int().min(1).max(600),
  extractionConcurrency: z.number().int().min(1).max(8).default(4),
}).strict();

export const EngineExecutionSchema = z.object({
  target: EngineModelTargetSchema,
  goose: EngineGooseSettingsSchema,
}).strict();
export type EngineExecution = z.infer<typeof EngineExecutionSchema>;

/** Values come from the installed connector's host settings, never tool input. */
export function readEngineExecution(environment: Readonly<Record<string, string>>): EngineExecution | undefined {
  const targetJson = environment.LEXORDER_ENGINE_TARGET_JSON;
  const gooseJson = environment.LEXORDER_ENGINE_GOOSE_JSON;
  if (targetJson === undefined && gooseJson === undefined) return undefined;
  if (!targetJson?.trim() || !gooseJson?.trim()) {
    throw new ApiError(400, "lexorder_engine_execution_configuration",
      "模型运行需要同时配置 LEXORDER_ENGINE_TARGET_JSON 和 LEXORDER_ENGINE_GOOSE_JSON；无需模型时可移除这两项。");
  }
  let value: unknown;
  try { value = { target: JSON.parse(targetJson), goose: JSON.parse(gooseJson) }; }
  catch { throw new ApiError(400, "lexorder_engine_execution_configuration", "引擎模型目标或 Goose 执行配置不是有效的 JSON。"); }
  const parsed = EngineExecutionSchema.safeParse(value);
  if (!parsed.success || parsed.data.target.provider.includes("${") || parsed.data.target.model.includes("${")
    || parsed.data.goose.executable.includes("${") || parsed.data.goose.workingDirectory.includes("${")) {
    throw new ApiError(400, "lexorder_engine_execution_configuration",
      "请填写真实模型目标及 Goose 的程序绝对路径、固定版本输出、空工作目录和 1–600 秒超时。");
  }
  return parsed.data;
}

export type EngineHostRoots = {
  /** Application data, supplied by the host; never inferred from cwd. */
  appDataDir: string;
  appRoot: string;
  toolsRoot: string;
  jurisdictionsRoot: string;
  /** The Rust authority-library format; this is not the TS statutes directory. */
  libraryRoot: string;
};

export type EngineConfiguration = {
  roots: EngineHostRoots;
  executable: string;
  environment?: Record<string, string>;
  /** Omit the whole group for extraction, manual decisions and existing exports. */
  execution?: EngineExecution;
  /** Installed package identity/version/digest, used for connection invalidation only. */
  packageIdentity: string;
};

export type EngineLaunch = {
  command: string[];
  environment: Record<string, string>;
  cwd: string;
  configPath: string;
  fingerprint: string;
};

function absolute(path: string, label: string): string {
  if (!isAbsolute(path) || (process.platform === "win32" && win32.parse(path).root.length <= 1)) {
    throw new ApiError(400, "lexorder_engine_absolute_path", `${label}必须为明确的绝对路径。`);
  }
  return resolve(path);
}

export function enginePaths(appDataDir: string, workspaceId: string) {
  // Workspace IDs are a single directory component on both Windows and POSIX.
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(workspaceId)
    || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(workspaceId)) {
    throw new ApiError(400, "lexorder_engine_workspace_id", "案件编号不能用作本机引擎目录名。");
  }
  const engineRoot = join(absolute(appDataDir, "应用数据目录"), "lexorder-engine");
  const configDir = join(engineRoot, "configs", workspaceId);
  return {
    engineRoot,
    caseDir: join(engineRoot, "cases", workspaceId),
    configDir,
    importRoot: join(engineRoot, "imports", workspaceId),
    requestPath: join(configDir, "creation-request.json"),
    hostConfigPath: join(configDir, "host.json"),
    metadataPath: join(configDir, "binding.json"),
  };
}

function within(parent: string, child: string): boolean {
  const suffix = relative(parent, child);
  return suffix === "" || (!suffix.startsWith(".." + (process.platform === "win32" ? "\\" : "/"))
    && suffix !== ".." && !isAbsolute(suffix));
}

/** Validate generated destinations before any mkdir, journal or rebuild rename. */
export async function validateEngineStoragePaths(workspace: EngineWorkspace, appDataDir: string): Promise<void> {
  const paths = enginePaths(appDataDir, workspace.id);
  const workspaceRoot = await canonicalFilePath(absolute(workspace.path, "案件目录"));
  for (const destination of [paths.caseDir, paths.configDir, paths.importRoot]) {
    const canonical = await canonicalFilePath(destination);
    if (within(workspaceRoot, canonical) || within(canonical, workspaceRoot)) {
      throw new ApiError(400, "lexorder_engine_roots_overlap", "引擎案卷、配置和可写目录须放在案件材料目录之外。");
    }
    for (let cursor = destination; ; cursor = dirname(cursor)) {
      const info = await lstat(cursor).catch((error: unknown) => {
        if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
        throw error;
      });
      if (info?.isSymbolicLink()) throw new ApiError(400, "lexorder_engine_linked_root", "引擎数据目录不能使用链接目录。");
      if (dirname(cursor) === cursor) break;
    }
  }
}

/** Match the existing Rust HostConfig boundary; this is not an approval policy. */
async function rootDirectory(path: string, label: string, create = false): Promise<string> {
  const full = absolute(path, label);
  // Check ancestors before mkdir so an imported/moved path cannot redirect writes.
  for (let cursor = full; ; cursor = dirname(cursor)) {
    const info = await lstat(cursor).catch((error: unknown) => {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
      throw error;
    });
    if (info?.isSymbolicLink()) throw new ApiError(400, "lexorder_engine_linked_root", `${label}不能使用链接目录。`);
    if (dirname(cursor) === cursor) break;
  }
  if (create) await mkdir(full, { recursive: true, mode: 0o700 });
  const info = await lstat(full);
  if (!info.isDirectory()) throw new ApiError(400, "lexorder_engine_root", `${label}必须为现有目录。`);
  return realpath(full);
}

type ConfigurationMode =
  | { kind: "case"; binding: LexorderEngineBinding }
  | { kind: "create"; selectionId: string; actor: string };

export async function prepareEngineHostConfig(input: {
  workspace: EngineWorkspace;
  configuration: EngineConfiguration;
  mode: ConfigurationMode;
}): Promise<EngineLaunch> {
  const { workspace, configuration, mode } = input;
  const parsedExecution = EngineExecutionSchema.optional().safeParse(mode.kind === "case" ? configuration.execution : undefined);
  if (!parsedExecution.success) {
    throw new ApiError(400, "lexorder_engine_execution_configuration", "引擎模型目标与 Goose 执行配置须成组提供，且内容完整。");
  }
  let execution = parsedExecution.data;
  await validateEngineStoragePaths(workspace, configuration.roots.appDataDir);
  const paths = enginePaths(configuration.roots.appDataDir, workspace.id);
  const workspaceRoot = await canonicalFilePath(absolute(workspace.path, "案件目录"));
  const futureCaseRoot = await canonicalFilePath(paths.caseDir);
  const futureConfigRoot = await canonicalFilePath(paths.configDir);
  const futureImportRoot = await canonicalFilePath(paths.importRoot);
  if (within(workspaceRoot, futureCaseRoot) || within(futureCaseRoot, workspaceRoot)
    || within(workspaceRoot, futureConfigRoot) || within(workspaceRoot, futureImportRoot)) {
    throw new ApiError(400, "lexorder_engine_roots_overlap", "引擎案卷、配置和可写目录须放在案件材料目录之外。");
  }
  const executable = absolute(configuration.executable, "引擎程序");
  const executableInfo = await lstat(executable);
  if (!executableInfo.isFile()) throw new ApiError(400, "lexorder_engine_executable", "未找到引擎程序文件。");
  const roots = configuration.roots;
  const [appRoot, toolsRoot, jurisdictionsRoot, libraryRoot] = await Promise.all([
    rootDirectory(roots.appRoot, "应用资源目录"), rootDirectory(roots.toolsRoot, "工具目录"),
    rootDirectory(roots.jurisdictionsRoot, "法域档案目录"), rootDirectory(roots.libraryRoot, "引擎资料库目录"),
  ]);
  // Validate all existing inputs before writing any generated configuration.
  for (const root of [appRoot, toolsRoot, jurisdictionsRoot, libraryRoot, futureImportRoot]) {
    if (within(root, futureCaseRoot) || within(futureCaseRoot, root)) {
      throw new ApiError(400, "lexorder_engine_roots_overlap", "引擎外部资源目录不能与引擎案卷目录相互包含。");
    }
  }
  if (execution) {
    const gooseExecutable = absolute(execution.goose.executable, "Goose 程序");
    const gooseDirectory = await rootDirectory(dirname(gooseExecutable), "Goose 程序目录");
    const gooseInfo = await lstat(gooseExecutable);
    if (!gooseInfo.isFile() || gooseInfo.isSymbolicLink()) {
      throw new ApiError(400, "lexorder_engine_goose_executable", "Goose 程序必须为现有的普通文件，不能使用链接。");
    }
    const workingDirectory = await rootDirectory(execution.goose.workingDirectory, "Goose 工作目录");
    for (const root of [gooseDirectory, workingDirectory]) {
      for (const caseRoot of [workspaceRoot, futureCaseRoot]) {
        if (within(root, caseRoot) || within(caseRoot, root)) {
          throw new ApiError(400, "lexorder_engine_roots_overlap", "Goose 程序和工作目录不能与案件材料或引擎案卷目录相互包含。");
        }
      }
    }
    for (const writableRoot of [futureConfigRoot, futureImportRoot]) {
      if (within(workingDirectory, writableRoot) || within(writableRoot, workingDirectory)) {
        throw new ApiError(400, "lexorder_engine_roots_overlap", "Goose 空工作目录须与宿主配置及引擎导入目录分开。");
      }
    }
    if ((await readdir(workingDirectory)).length !== 0) {
      throw new ApiError(400, "lexorder_engine_goose_working_directory", "Goose 工作目录必须为空目录。");
    }
    execution = { ...execution, goose: { ...execution.goose, executable: await realpath(gooseExecutable), workingDirectory } };
  }
  if (mode.kind === "case" && (mode.binding.workspaceId !== workspace.id
    || await canonicalFilePath(absolute(mode.binding.engineCaseDir, "引擎案卷目录")) !== futureCaseRoot)) {
    throw new ApiError(409, "lexorder_engine_case_mismatch", "引擎绑定不属于本机当前案件。");
  }
  if (mode.kind === "create" && (!mode.selectionId.trim() || !mode.actor.trim())) {
    throw new ApiError(400, "lexorder_engine_creation_identity", "建案请求缺少稳定的宿主标识。");
  }
  // Only the binding layer creates caseDir. No metadata is placed in its empty target.
  const casePath = await rootDirectory(paths.caseDir, "引擎案卷目录");
  const importRoot = await rootDirectory(paths.importRoot, "引擎可写导入目录", true);
  const configDir = await rootDirectory(paths.configDir, "引擎配置目录", true);
  const actor = mode.kind === "create" ? mode.actor : `lexorder:workspace:${workspace.id}`;
  const config = {
    ...(mode.kind === "create"
      ? { creationTarget: { selectionId: mode.selectionId, root: casePath } }
      : { casePath, roles: ["lexorder_host"], ...execution }),
    appRoot, toolsRoot, jurisdictionsRoot, libraryRoot, importRoot, actor,
    browserOrigin: "lexorder://workbench",
  };
  const configPath = mode.kind === "create" ? join(configDir, "creation-host.json") : join(configDir, "host.json");
  if (Buffer.byteLength(JSON.stringify(config, null, 2) + "\n") > 64 * 1024) {
    throw new ApiError(400, "lexorder_engine_config_size", "引擎配置超过 64 KiB。");
  }
  const environment = { ...configuration.environment };
  const fingerprint = createHash("sha256").update(JSON.stringify({
    workspaceId: workspace.id, workspaceRoot, executable, packageIdentity: configuration.packageIdentity,
    environment: Object.entries(environment).sort(([a], [b]) => a.localeCompare(b)), config,
    binding: mode.kind === "case" ? mode.binding : null,
  })).digest("hex");
  await writeJson(configPath, config);
  // Rust rejects unknown fields. Keep case identity and writable-root metadata in a sidecar.
  if (mode.kind === "case") await writeJson(paths.metadataPath, {
    version: 1, workspaceId: workspace.id, engineCaseId: mode.binding.engineCaseId,
    profileVersion: mode.binding.profileVersion, engineCaseDir: casePath, configPath, fingerprint,
    writableDirectories: [casePath, importRoot],
  });
  return { command: [executable, "mcp", "--config", configPath], environment, cwd: appRoot, configPath, fingerprint };
}

