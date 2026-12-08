import { createHash } from "node:crypto";
import { open } from "node:fs/promises";
import { extname } from "node:path";
import { ApiError } from "../../errors.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import { isMissingFile } from "../json-store.js";
import {
  CITE_CHECK_MAX_DOCX_BYTES, CITE_CHECK_MAX_TEXT,
  type CiteCheckInput, type CiteCheckInputSnapshot,
} from "../schema.js";

export type CiteCheckWorkspace = WorkspaceRoots & { id: string };
export type PreparedCiteCheckInput = {
  bytes: Uint8Array;
  kind: "text" | "docx";
  extraction: { text: string } | { docx: Uint8Array };
  snapshot: CiteCheckInputSnapshot;
};

/** Hash the exact bytes used for extraction once. Host paths are declarations,
 * never evidence that the submitted buffer matches a server-side saved file. */
export async function prepareCiteCheckInput(
  workspace: CiteCheckWorkspace, sessionId: string, input: CiteCheckInput, signal?: AbortSignal,
): Promise<PreparedCiteCheckInput> {
  signal?.throwIfAborted();
  let bytes: Buffer;
  let kind: "text" | "docx";
  let source: CiteCheckInputSnapshot["source"];
  let text: string | undefined;
  if (input.kind === "text") {
    text = input.text;
    bytes = Buffer.from(text, "utf8");
    kind = "text";
    source = input.source ?? { kind: "submitted_text" };
  } else if (input.kind === "docx") {
    bytes = Buffer.from(input.base64, "base64");
    kind = "docx";
    source = { kind: "uploaded_docx", ...(input.fileName ? { fileName: input.fileName } : {}) };
  } else {
    const file = resolveWorkspaceFile(workspace, input.path);
    const extension = extname(file.path).toLowerCase();
    if (![".docx", ".txt", ".md", ".markdown"].includes(extension)) {
      throw new ApiError(400, "lexorder_cite_check_file_type", "请选择本案的 DOCX、TXT 或 Markdown 文书。");
    }
    kind = extension === ".docx" ? "docx" : "text";
    const limit = kind === "docx" ? CITE_CHECK_MAX_DOCX_BYTES : CITE_CHECK_MAX_TEXT * 4;
    try {
      const handle = await open(file.path, "r");
      try {
        const info = await handle.stat();
        if (!info.isFile()) throw new ApiError(400, "lexorder_cite_check_file", "请选择本案的一份文书文件。");
        if (info.size > limit) throw new ApiError(413, "lexorder_cite_check_file_size", "文书超过核对限额，请拆分后核对。");
        bytes = await handle.readFile({ signal });
      } finally { await handle.close(); }
    } catch (error) {
      if (isMissingFile(error)) throw new ApiError(404, "lexorder_cite_check_file", "这份本案文书已不存在，请重新选择。");
      throw error;
    }
    if (bytes.byteLength > limit) throw new ApiError(413, "lexorder_cite_check_file_size", "文书超过核对限额，请拆分后核对。");
    if (kind === "text") {
      try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
      catch { throw new ApiError(400, "lexorder_cite_check_text_encoding", "文字文书须使用 UTF-8 编码，请另存后重试。"); }
    }
    source = { kind: "project_file", path: file.reference };
  }
  if (kind === "docx" && bytes.byteLength > CITE_CHECK_MAX_DOCX_BYTES) {
    throw new ApiError(413, "lexorder_cite_check_docx_size", "Word 文件须在 8 MiB 以内。");
  }
  if (text !== undefined && (!text.trim() || text.length > CITE_CHECK_MAX_TEXT)) {
    throw new ApiError(400, "lexorder_cite_check_text_size", "请输入有内容且不超过 20 万个字符的文书。");
  }
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (input.kind === "project_file" && input.expectedSha256 !== undefined && input.expectedSha256 !== sha256) {
    throw new ApiError(409, "lexorder_cite_check_input_changed", "这份文书的保存版本已变化，本次未核对。请打开当前文书后重新选择版本。");
  }
  const snapshot: CiteCheckInputSnapshot = {
    schemaVersion: 1, workspaceId: workspace.id, sessionId, kind, sha256, byteLength: bytes.byteLength, source,
  };
  return { kind, bytes, extraction: text === undefined ? { docx: bytes } : { text }, snapshot };
}
