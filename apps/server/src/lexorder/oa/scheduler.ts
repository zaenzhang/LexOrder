import type { TaskSchedule } from "@legalwork/types/scheduled-tasks";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { nextOccurrence } from "../../scheduled-tasks/schedule.js";
import type { ServerConfig } from "../../types.js";
import { readJson, writeJson } from "../json-store.js";
import { lexorderSettingsPath } from "../settings-path.js";

export type OaScheduleConfiguration = {
  revision: number;
  enabled: boolean;
  pullEnabled: boolean;
  intervalMinutes: number;
};

export type OaMinuteCheckerOptions = {
  /** Read the currently saved configuration, not a startup snapshot. */
  readSchedule: () => Promise<OaScheduleConfiguration>;
  /** The adapter owns mapping, retries, sync records and cancellation checks. */
  pull: (signal: AbortSignal) => Promise<unknown>;
  /** Check current matter fingerprints and drain due retries; no-op when push is disabled. */
  pushChanges: (signal: AbortSignal) => Promise<unknown>;
};

const scheduleConfigurationSchema = z.strictObject({
  revision: z.number().int().nonnegative(),
  enabled: z.boolean(),
  pullEnabled: z.boolean(),
  intervalMinutes: z.number().int().min(1).max(525600),
});

const scheduleStateSchema = z.strictObject({
  version: z.literal(1),
  revision: z.number().int().nonnegative(),
  intervalMinutes: z.number().int().min(1).max(525600),
  anchorAt: z.iso.datetime(),
  nextPullAt: z.iso.datetime().nullable(),
  lastClaimedAt: z.iso.datetime().nullable(),
});
type OaScheduleState = z.infer<typeof scheduleStateSchema>;
type SchedulerConfig = Pick<ServerConfig, "configPath" | "readOnly" | "projectStorageMigrating">;

export const oaScheduleStatePath = (config: Pick<ServerConfig, "configPath">) =>
  lexorderSettingsPath(config, "oa-schedule-state.json");

async function readScheduleState(path: string): Promise<OaScheduleState | null> {
  const saved = await readJson(path).catch(() => {
    throw new ApiError(500, "lexorder_oa_schedule_state", "OA 定时同步进度无法读取，请检查服务器配置文件。");
  });
  if (saved === undefined) return null;
  const parsed = scheduleStateSchema.safeParse(saved);
  if (!parsed.success) {
    throw new ApiError(500, "lexorder_oa_schedule_state", "OA 定时同步进度格式不正确，请检查服务器配置文件。");
  }
  return parsed.data;
}

async function readSchedule(options: OaMinuteCheckerOptions): Promise<OaScheduleConfiguration> {
  const parsed = scheduleConfigurationSchema.safeParse(await options.readSchedule());
  if (!parsed.success) {
    throw new ApiError(500, "lexorder_oa_schedule_config", "OA 拉取间隔或设置版本不正确，请重新保存 OA 设置。");
  }
  return parsed.data;
}

/** Reserve the next occurrence before HTTP, without holding the file lock during the request. */
async function claimPull(config: SchedulerConfig, options: OaMinuteCheckerOptions, signal: AbortSignal): Promise<boolean> {
  const path = oaScheduleStatePath(config);
  return withFileWriteLock(path, async () => {
    signal.throwIfAborted();
    if (config.readOnly || config.projectStorageMigrating) return false;
    const settings = await readSchedule(options);
    const current = await readScheduleState(path);
    const now = Date.now();
    const timestamp = new Date(now).toISOString();
    if (!settings.enabled || !settings.pullEnabled) {
      // Do not create files for an unconfigured integration. Persist a pause once configured.
      if (current && (current.nextPullAt !== null || current.revision !== settings.revision
        || current.intervalMinutes !== settings.intervalMinutes)) {
        signal.throwIfAborted();
        await writeJson(path, {
          ...current, revision: settings.revision, intervalMinutes: settings.intervalMinutes, nextPullAt: null,
        } satisfies OaScheduleState);
      }
      return false;
    }
    const changed = !current || current.revision !== settings.revision
      || current.intervalMinutes !== settings.intervalMinutes || current.nextPullAt === null;
    if (current && !changed && current.nextPullAt !== null && Date.parse(current.nextPullAt) > now) return false;
    const anchorAt = current && !changed ? current.anchorAt : timestamp;
    const schedule: TaskSchedule = {
      kind: "interval", startAt: anchorAt, timeZone: "UTC", minutes: settings.intervalMinutes,
    };
    // The upstream interval calculation coalesces missed occurrences into one current run.
    const nextPullAt = nextOccurrence(schedule, now);
    signal.throwIfAborted();
    await writeJson(path, {
      version: 1, revision: settings.revision, intervalMinutes: settings.intervalMinutes,
      anchorAt, nextPullAt, lastClaimedAt: timestamp,
    } satisfies OaScheduleState);
    return true;
  });
}

/**
 * Register this callback with the existing ScheduledTaskRunner.start(onMinute).
 * No additional timer or model/chat task is created. A failed/interrupted pull
 * remains eligible at the next interval; the adapter handles its own HTTP retries.
 * The callback returns after dispatch, so long OA requests do not occupy the
 * upstream minute hook. The runner's lifetime signal still cancels the work.
 */
export function createOaMinuteChecker(config: SchedulerConfig, options: OaMinuteCheckerOptions) {
  let running = false;
  async function run(signal: AbortSignal): Promise<void> {
    try {
      const settings = await readSchedule(options);
      if (settings.enabled) {
        try {
          await options.pushChanges(signal);
        } catch {
          // A push failure must not suppress pulls or disclose an endpoint/credential in logs.
          if (!signal.aborted) console.warn("[lexorder/oa] OA 自动推送未完成，请查看同步记录。");
        }
      }
      if (signal.aborted || config.readOnly || config.projectStorageMigrating) return;
      if (await claimPull(config, options, signal)) {
        signal.throwIfAborted();
        await options.pull(signal);
      }
    } catch {
      if (!signal.aborted) console.warn("[lexorder/oa] OA 定时同步未完成，将在后续调度继续检查。");
    } finally {
      running = false;
    }
  }
  return async (signal: AbortSignal): Promise<void> => {
    if (signal.aborted || config.readOnly || config.projectStorageMigrating || running) return;
    running = true;
    // run owns every rejection and always releases running in finally. Do not
    // await it here: ScheduledTaskRunner shares this callback with other jobs.
    void run(signal);
  };
}
