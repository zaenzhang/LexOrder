import { createHmac } from "node:crypto";
import {
  notificationText, parseNotificationWebhook, postNotificationJson,
  requirePlatformSuccess, type NotificationSendInput,
} from "./transport.js";

/** https://open.feishu.cn/document/client-docs/bot-v3/add-custom-bot */
export async function sendFeishuNotification(input: NotificationSendInput): Promise<void> {
  const url = parseNotificationWebhook(input.webhookUrl);
  const text = notificationText(input.text);
  const secret = input.signingSecret?.trim();
  const timestamp = String(Math.floor(Date.now() / 1000));
  // Feishu signs an empty message with timestamp + newline + secret as the HMAC key.
  const signature = secret ? {
    timestamp,
    sign: createHmac("sha256", `${timestamp}\n${secret}`).update("").digest("base64"),
  } : {};
  const reply = await postNotificationJson(url, { msg_type: "text", content: { text }, ...signature }, input.signal);
  // V2 responses use code; the official older success envelope also contains StatusCode.
  const hasCode = typeof reply === "object" && reply !== null && "code" in reply;
  requirePlatformSuccess(reply, hasCode ? "code" : "StatusCode", "飞书");
  if (typeof reply === "object" && reply !== null && "StatusCode" in reply) {
    requirePlatformSuccess(reply, "StatusCode", "飞书");
  }
}
