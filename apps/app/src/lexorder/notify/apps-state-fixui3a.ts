import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { NotifyPlatform } from "@legalwork/types/lexorder-notify";
import type {
  AppMatterSyncResult, AppMessagesImportResult, AppMessagesPreview, AppRemoteMessage,
} from "@legalwork/types/lexorder-im-apps";

export type MatterAppState = {
  groupId: string;
  startTime: string;
  endTime: string;
  preview: { revision: number; pageNumber: number; value: AppMessagesPreview } | null;
  syncResult: { revision: number; value: AppMatterSyncResult } | null;
  imported: {
    revision: number; snapshotId: string; groupId: string; pageNumber: number; value: AppMessagesImportResult;
  } | null;
  operation: { id: string; name: string; revision: number } | null;
  feedback: { name: string; revision: number } | null;
  error: string;
  message: string;
};

/** Memory-only UI state: no credentials, browser storage, or automatic remote work. */
export function useMatterAppState(client: LegalworkServerClient, workspaceId: string, platform: NotifyPlatform, groupId: string) {
  const cache = useQueryClient();
  const queryKey = ["lexorder-im-ui-fixui3a", client.baseUrl, client.credentialScope, workspaceId, platform];
  const initial = (): MatterAppState => ({
    groupId, startTime: "", endTime: "", preview: null, syncResult: null, imported: null,
    operation: null, feedback: null, error: "", message: "",
  });
  const { data: state } = useQuery({
    queryKey, queryFn: initial, initialData: initial, enabled: false, staleTime: Infinity, gcTime: Infinity,
  });
  const read = () => cache.getQueryData<MatterAppState>(queryKey) ?? state;
  const update = (change: (current: MatterAppState) => MatterAppState) => {
    cache.setQueryData<MatterAppState>(queryKey, current => change(current ?? initial()));
  };
  return { state, read, update };
}

export function appMessageTypeName(messageType: string): string {
  switch (messageType) {
    case "text": return "文字";
    case "image": return "图片";
    case "post": return "富文本";
    case "audio": return "语音";
    case "media": return "视频";
    case "file": return "文件";
    case "sticker": return "表情";
    case "interactive": return "交互卡片";
    case "share_chat": return "群名片";
    case "share_user": return "个人名片";
    case "merge_forward": return "合并转发";
    case "system": return "系统消息";
    default: return `其他类型（${messageType}）`;
  }
}

/** Translate only Feishu's generated non-text placeholder; source text/JSON are never rewritten. */
export function appMessageDisplayText(platform: NotifyPlatform, message: AppRemoteMessage): string {
  if (platform === "feishu" && message.messageType !== "text"
    && message.text === `[${message.messageType} 消息；原始内容见来源文件]`) {
    return `[${appMessageTypeName(message.messageType)}消息；原始内容见来源文件]`;
  }
  return message.text;
}
