/** Known manager states; the original call sites supply the remaining label text. */
import { managerText } from "./language"
export const toMessageLocale = (language: "en" | "zh-CN") => language
const states: Record<string, [string, string]> = {
  "chronology.readState.read": ["Read", "已读入"],
  "chronology.readState.unread": ["Not read", "未读入"],
  "chronology.readState.partial": ["Partly read", "部分读入"],
  "chronology.readState.processed_unproposed": ["Extracted; drafts to review", "已提取，草稿待复核"],
}
export function engineMessageText(key: string, _language: "en" | "zh-CN") {
  const text = states[key]
  return text ? managerText(text[0], text[1]) : undefined
}
