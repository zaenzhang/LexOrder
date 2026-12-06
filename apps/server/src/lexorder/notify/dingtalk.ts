import { createHmac } from "node:crypto";
import { notificationText, parseNotificationWebhook, postNotificationJson, requirePlatformSuccess, type NotificationSendInput } from "./transport.js";

/** https://open.dingtalk.com/document/robots/customize-robot-security-settings */
export async function sendDingtalkNotification(input: NotificationSendInput): Promise<void> {
  const url = parseNotificationWebhook(input.webhookUrl);
  const text = notificationText(input.text);
  const secret = input.signingSecret?.trim();
  // Copied webhook URLs must not keep an expired signature from an earlier request.
  url.searchParams.delete("timestamp");
  url.searchParams.delete("sign");
  if (secret) {
    const timestamp = String(Date.now());
    const sign = createHmac("sha256", secret).update(`${timestamp}\n${secret}`, "utf8").digest("base64");
    url.searchParams.set("timestamp", timestamp);
    // URLSearchParams performs the one required URL encoding pass, including +, / and =.
    url.searchParams.set("sign", sign);
  }
  const reply = await postNotificationJson(url, {
    msgtype: "text", text: { content: text }, at: { isAtAll: false },
  }, input.signal);
  requirePlatformSuccess(reply, "errcode", "钉钉");
}
