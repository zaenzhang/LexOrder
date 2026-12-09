import type { LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import type { CiteWorkbenchArchive, CiteWorkbenchBlock } from "@legalwork/types/lexorder-cite-workbench";

/** Archive access is resolved from the report, never from this display path. */
export function workbenchArchiveEntry(archive: CiteWorkbenchArchive, title: string, block?: CiteWorkbenchBlock, quote?: string, sourceId?: string): LegalworkWorkspaceDirectoryEntry {
  return { kind: "file", path: archive.path, name: title, size: archive.byteLength,
    sourceLocator: { expectedSha256: archive.sha256, archive: { kind: "cite-check", sessionId: archive.sessionId, reportId: archive.reportId, sourceId },
      page: block?.page, paragraph: block?.paragraph, blockId: block?.id,
      part: block?.part === "footnotes" ? "word/footnotes.xml" : block?.part === "endnotes" ? "word/endnotes.xml" : undefined,
      quote } };
}
