/** P9A-N: wire types only. Webhook URLs and secrets are never returned by the settings API. */
export type NotifyPlatform = "feishu" | "dingtalk" | "wecom";

export type NotifyTopics = {
  deadlines: boolean;
  hearings: boolean;
  matterUpdates: boolean;
};

export type NotifyDeliveryView = {
  kind: "test" | "daily";
  status: "sent" | "failed" | "pending" | "skipped";
  attemptedAt: string;
  message: string;
};

export type NotifyChannelView = {
  platform: NotifyPlatform;
  enabled: boolean;
  topics: NotifyTopics;
  includeMatterName: boolean;
  webhookConfigured: boolean;
  webhookHost: string | null;
  signingSecretConfigured: boolean;
  lastDelivery: NotifyDeliveryView | null;
};

export type NotifySettingsView = {
  revision: number;
  timeZone: "Asia/Shanghai";
  dailyTime: "09:00";
  upcomingDays: number;
  channels: NotifyChannelView[];
};

export type NotifyChannelPatch = {
  platform: NotifyPlatform;
  enabled?: boolean;
  topics?: NotifyTopics;
  includeMatterName?: boolean;
  /** Omitted: keep the saved credential. Empty: remove it. */
  webhookUrl?: string;
  /** Omitted: keep the saved secret. Empty: remove it. WeCom has no signing secret. */
  signingSecret?: string;
};

export type NotifySettingsPatch = {
  expectedRevision: number;
  channel: NotifyChannelPatch;
};

export type NotifyTestInput = { platform: NotifyPlatform; expectedRevision: number };
