/** What the matter home's intake does with something pasted or dropped. The lawyer never picks a type. */
export type IntakeTextKind = "sms" | "chat" | "text";

// Court SMS are short; a long pasted document that mentions 开庭 or a case number is material, not an SMS.
const SMS_MAX_LENGTH = 1500;
const COURT_SIGNATURE = /【[^】\n]{0,30}(?:法院|法庭)[^】\n]{0,10}】/u;
const CASE_NUMBER = /[（(]\d{4}[）)][\p{Script=Han}\d]{1,20}号/u;
const SMS_WORDS = /开庭|送达|传票|举证期限|应诉通知/u;
// A chat export line: an optional short speaker, then a full date and time (the WeChat import reads these headers).
const CHAT_HEADER = /^(?:[^\s。！？，,：:]{1,40}\s+)?[[【(（]?\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}日?[ T]\d{1,2}[:：]\d{2}/u;

export function classifyIntakeText(text: string): IntakeTextKind {
  const value = text.trim();
  if (value.split(/\r?\n/).filter(line => CHAT_HEADER.test(line.trim())).length >= 2) return "chat";
  if (value.length <= SMS_MAX_LENGTH && (COURT_SIGNATURE.test(value) || CASE_NUMBER.test(value) || SMS_WORDS.test(value))) return "sms";
  return "text";
}

/** Dropped mail files go through the mail import; everything else is copied into the matter. */
export const isMailFile = (name: string) => /\.eml$/i.test(name);

/** A file name for pasted text, by local time and safe on Windows: 粘贴的文字（2026年12月10日14时30分05秒）.txt */
export function pastedTextFileName(now: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `粘贴的文字（${now.getFullYear()}年${pad(now.getMonth() + 1)}月${pad(now.getDate())}日${pad(now.getHours())}时${pad(now.getMinutes())}分${pad(now.getSeconds())}秒）.txt`;
}
