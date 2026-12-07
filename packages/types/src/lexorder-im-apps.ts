import type { NotifyPlatform } from "./lexorder-notify.js";

/** P9B-IM wire contracts. Secrets occur only in write requests, never in a settings view. */
export type AppCapability = { supported: boolean; detail: string; documentationUrl: string };
export type AppCapabilities = { sendTodo: AppCapability; syncEvent: AppCapability; readGroupMessages: AppCapability };
export type AppUnsupported = { status: "unsupported"; message: string; documentationUrl: string };
export type AppResult<T> = { status: "ok"; value: T; message: string } | AppUnsupported;
export type AppConnectionResult = { connected: true; checkedAt: string; message: string };
export type AppTodoInput = {
  title: string; description?: string; assigneeIds: string[]; creatorId?: string;
  /** Explicit instant with UTC offset, not a local date string. */
  dueAt?: string; requestId: string;
  /** DingTalk work tasks require actual mobile and desktop detail pages. */
  detailUrl?: { appUrl: string; pcUrl: string };
};
export type AppEventInput = {
  title: string; description?: string; startAt: string; endAt: string; timeZone: string;
  location?: string; calendarId?: string; organizerId?: string; attendeeIds?: string[];
  externalId?: string; requestId: string;
};
export type AppGroupMessagesInput = {
  groupId: string; startAt?: string; endAt?: string; pageSize?: number; pageToken?: string;
};
export type AppRemoteMessage = {
  id: string; groupId: string; sentAt: string | null; senderId: string | null;
  messageType: string; text: string; rawContent: string;
};
export type AppMessagePage = {
  messages: AppRemoteMessage[]; nextPageToken: string | null; hasMore: boolean; notice: string;
};
export type AppTodoReceipt = { id: string; url?: string };
export type AppEventReceipt = { id: string; action: "created" | "updated" };
export type AppSyncContent = { deadlines: boolean; hearings: boolean; todos: boolean; events: boolean };
export type AppChannelOptions = {
  enabled: boolean; content: AppSyncContent;
  calendarId: string; operatorId: string; assigneeIds: string[]; groupId: string;
  detailUrl: string;
};
export type AppChannelView = AppChannelOptions & {
  platform: NotifyPlatform; appId: string; corpId: string; agentId: string;
  secretConfigured: boolean; configured: boolean; capabilities: AppCapabilities;
};
export type AppSettingsView = { revision: number; channels: AppChannelView[]; vaultNotice: string };
export type AppSettingsPatch = {
  expectedRevision: number;
  channel: Partial<AppChannelOptions> & {
    platform: NotifyPlatform; appId?: string; corpId?: string; agentId?: string;
    /** Omitted keeps the secret. An empty string explicitly removes it and disables sync. */
    appSecret?: string;
  };
};
export type AppOperationInput = { platform: NotifyPlatform; expectedRevision: number };
export type AppMatterSyncInput = AppOperationInput;
/** A read-only preview binds confirmation to one saved calendar version and destination. */
export type AppSyncTarget = {
  operation: "todo" | "event"; targetKey: string;
  calendarId: string; operatorId: string; assigneeIds: string[];
};
export type AppMatterSyncPreview = {
  platform: NotifyPlatform; workspaceId: string; expectedRevision: number; from: string; through: string;
  targets: AppSyncTarget[];
  items: { sourceId: string; sourceVersion: string; itemId: string; itemRevision: number;
    occurrenceId: string | null; title: string; startAt: string; endAt: string; dueAt: string; timeZone: string }[];
  notes: string[];
};
export type AppItemSyncInput = AppOperationInput & {
  sourceId: string; sourceVersion: string; operation: "todo" | "event"; targetKey: string;
};
export type AppSyncResolutionInput = AppOperationInput & {
  sourceId: string; operation: "todo" | "event";
  /** Existing remote record, or null after the user found no record at the destination. */
  remoteId: string | null;
};
export type AppSyncItemResult = {
  sourceId: string; title: string; operation: "todo" | "event";
  status: "created" | "updated" | "unchanged" | "unsupported" | "failed" | "uncertain";
  remoteId?: string; message: string;
};
export type AppMatterSyncResult = {
  platform: NotifyPlatform; workspaceId: string; from: string; through: string;
  items: AppSyncItemResult[]; notes: string[];
};
export type AppMessagesReadInput = AppOperationInput & AppGroupMessagesInput;
export type AppMessagesImportInput = AppOperationInput & { snapshotId: string };
export type AppMessagesPreview = AppResult<AppMessagePage & { snapshotId: string; expiresAt: string }>;
export type AppMessagesImportResult = {
  status: "draft"; folder: string; transcriptPath: string; sourcePath: string;
  manifestPath: string; messageCount: number; sourceSha256: string; reused: boolean;
};
