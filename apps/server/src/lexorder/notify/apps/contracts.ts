import type { NotifyPlatform } from "@legalwork/types/lexorder-notify";
import type {
  AppCapabilities, AppConnectionResult, AppEventInput, AppEventReceipt, AppGroupMessagesInput,
  AppMessagePage, AppResult, AppTodoInput, AppTodoReceipt,
} from "@legalwork/types/lexorder-im-apps";

export type FeishuAppCredentials = { platform: "feishu"; appId: string; appSecret: string };
export type DingtalkAppCredentials = { platform: "dingtalk"; appId: string; appSecret: string };
export type WecomAppCredentials = { platform: "wecom"; corpId: string; appSecret: string; agentId: string };
export type AppCredentials = FeishuAppCredentials | DingtalkAppCredentials | WecomAppCredentials;
export interface AppConnector {
  readonly platform: NotifyPlatform;
  readonly capabilities: AppCapabilities;
  testConnection(signal?: AbortSignal): Promise<AppConnectionResult>;
  sendTodo(input: AppTodoInput, signal?: AbortSignal): Promise<AppResult<AppTodoReceipt>>;
  syncEvent(input: AppEventInput, signal?: AbortSignal): Promise<AppResult<AppEventReceipt>>;
  readGroupMessages(input: AppGroupMessagesInput, signal?: AbortSignal): Promise<AppResult<AppMessagePage>>;
}
export type {
  AppCapabilities, AppConnectionResult, AppEventInput, AppEventReceipt, AppGroupMessagesInput,
  AppMessagePage, AppRemoteMessage, AppResult, AppTodoInput, AppTodoReceipt,
} from "@legalwork/types/lexorder-im-apps";
