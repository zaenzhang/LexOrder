import type { LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { chronologySourceLabel, type ChronologySource } from "@legalwork/types/lexorder-chronology";
import { chronologyLocale } from "./copy";

export function chronologySourceEntry(source: ChronologySource): LegalworkWorkspaceDirectoryEntry {
  const identity = { expectedSha256: source.sha256, quote: source.quote, page: source.page };
  return { kind: "file", path: source.path, name: source.path.split("/").at(-1) ?? source.path,
    sourceLocator: "kind" in source
      ? { ...identity, entryIndex: source.entryIndex, lineStart: source.lineStart, lineEnd: source.lineEnd, locationNote: chronologySourceLabel(source, chronologyLocale()), transcript: source.transcript }
      : { ...identity, section: source.section, paragraph: source.paragraph, start: source.start, end: source.end } };
}

/** The label shown to people: import folders are named by a 64-character hash, which is not meaningful to read. */
export function chronologySourceDisplay(source: ChronologySource): string {
  return chronologySourceLabel(source, chronologyLocale())
    .replace(/(微信导入|邮件导入)\/(?:wechat|mail)-[a-f0-9]{64}\//u, (_, folder: string) => (folder === "微信导入" ? "聊天记录导入" : "邮件导入") + "/");
}
