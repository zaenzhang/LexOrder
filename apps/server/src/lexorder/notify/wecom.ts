import {
  NotifyDeliveryError, notificationText, parseNotificationWebhook, postNotificationJson,
  requirePlatformSuccess, type NotificationSendInput,
} from "./transport.js";

/** https://developer.work.weixin.qq.com/document/path/91770 */
export async function sendWecomNotification(input: NotificationSendInput): Promise<void> {
  if (input.signingSecret?.trim()) {
    throw new NotifyDeliveryError("invalid_configuration", "企业微信群机器人使用 Webhook 中的 key，不使用飞书或钉钉的加签密钥。");
  }
  const url = parseNotificationWebhook(input.webhookUrl);
  const reply = await postNotificationJson(url, {
    msgtype: "text", text: { content: notificationText(input.text) },
  }, input.signal);
  requirePlatformSuccess(reply, "errcode", "企业微信");
}
