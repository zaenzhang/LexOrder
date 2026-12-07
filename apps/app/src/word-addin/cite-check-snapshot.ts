import type { CiteCheckHostSource } from "@legalwork/types/lexorder-cite-check";
import { fetchDocumentPath, getDocumentUrl, readDocumentText } from "./office";

/** The Word API exposes the live body, not the server's saved DOCX bytes. */
export async function readWordCiteCheckSnapshot(): Promise<{ text: string; source: CiteCheckHostSource }> {
  const before = getDocumentUrl();
  const documentPathBefore = await fetchDocumentPath();
  const text = await readDocumentText();
  const documentPath = await fetchDocumentPath();
  if (getDocumentUrl() !== before || documentPathBefore !== documentPath) throw new Error("读取过程中 Word 文档已切换，请重新读取当前正文。");
  return { text, source: { kind: "host_body", host: "word",
    documentKey: documentPath ? "file:" + documentPath : "unverified:" + crypto.randomUUID(),
    ...(documentPath ? { documentPath } : {}),
  } };
}
