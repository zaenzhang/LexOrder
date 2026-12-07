import { z } from "zod";

export const appPlatformSchema = z.enum(["feishu", "dingtalk", "wecom"]);
const id = z.string().trim().max(512);
const ids = z.array(id.min(1)).max(50).transform(value => [...new Set(value)]);
const content = z.strictObject({ deadlines: z.boolean(), hearings: z.boolean(), todos: z.boolean(), events: z.boolean() });
const detailUrl = z.string().trim().max(2048).refine(value => {
  if (!value) return true;
  try { const url = new URL(value); return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password; }
  catch { return false; }
}, "请填写可打开的 HTTP(S) 详情页地址。");
export const appChannelSchema = z.strictObject({
  enabled: z.boolean(), appId: id, corpId: id, agentId: z.string().trim().max(32),
  appSecret: z.string().trim().max(4096), content,
  calendarId: id, operatorId: id, assigneeIds: ids, groupId: id, detailUrl,
});
export type StoredAppChannel = z.infer<typeof appChannelSchema>;
export const appSettingsSchema = z.strictObject({
  version: z.literal(1), revision: z.number().int().nonnegative(),
  channels: z.strictObject({ feishu: appChannelSchema, dingtalk: appChannelSchema, wecom: appChannelSchema }),
});
export type StoredAppSettings = z.infer<typeof appSettingsSchema>;
export const appSettingsPatchSchema = z.strictObject({
  expectedRevision: z.number().int().nonnegative(),
  channel: appChannelSchema.partial().extend({ platform: appPlatformSchema }),
});
export const appOperationSchema = z.strictObject({ platform: appPlatformSchema, expectedRevision: z.number().int().nonnegative() });
export const appItemSyncSchema = appOperationSchema.extend({
  sourceId: z.string().regex(/^[a-f0-9]{64}$/), sourceVersion: z.string().regex(/^[a-f0-9]{64}$/),
  operation: z.enum(["todo", "event"]), targetKey: z.string().regex(/^[a-f0-9]{64}$/),
});
export const appMessagesReadSchema = appOperationSchema.extend({
  groupId: id.min(1), startAt: z.iso.datetime({ offset: true }).optional(),
  endAt: z.iso.datetime({ offset: true }).optional(), pageSize: z.number().int().min(1).max(50).optional(),
  pageToken: z.string().max(4096).optional(),
}).refine(value => !value.startAt || !value.endAt || Date.parse(value.endAt) > Date.parse(value.startAt), "结束时间须晚于开始时间。");
export const appMessagesImportSchema = appOperationSchema.extend({ snapshotId: z.uuid() });
export const appSyncResolutionSchema = appOperationSchema.extend({
  sourceId: z.string().regex(/^[a-f0-9]{64}$/), operation: z.enum(["todo", "event"]), remoteId: id.min(1).nullable(),
});
export const appSyncRecordSchema = z.strictObject({
  sourceId: z.string(), operation: z.enum(["todo", "event"]), targetKey: z.string(), payloadHash: z.string(),
  requestId: z.uuid(), remoteId: z.string().optional(),
  remoteMissing: z.boolean().optional(),
  status: z.enum(["pending", "sent", "failed", "uncertain"]), message: z.string(),
  attemptedAt: z.iso.datetime(), resolvedAt: z.iso.datetime().optional(),
});
export type AppSyncRecord = z.infer<typeof appSyncRecordSchema>;
export const appSyncStateSchema = z.strictObject({ version: z.literal(1), records: z.array(appSyncRecordSchema).max(10000) });
