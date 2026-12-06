import type { WorkspaceLike } from "@/word-addin/workspace-match";

function normalizeLocalPath(value: string): string {
  let path = value.trim();
  if (/^file:\/\//i.test(path)) {
    const url = new URL(path);
    path = (url.hostname ? "//" + url.hostname : "") + decodeURIComponent(url.pathname);
    if (/^\/[a-z]:\//i.test(path)) path = path.slice(1);
  }
  path = path.replace(/\\/g, "/");
  if (path.startsWith("//?/UNC/")) path = "//" + path.slice(8);
  else if (path.startsWith("//?/")) path = path.slice(4);
  if ((!path.startsWith("/") && !/^[a-z]:\//i.test(path)) || /[\u0000-\u001f]/u.test(path)
    || path.split("/").some(part => part === "." || part === "..")) {
    throw new Error("案件目录或文档路径不是有效的本机绝对路径。");
  }
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

function workspaceRoot(workspace: WorkspaceLike): string {
  const root = workspace.contentPath || workspace.path;
  if (!root) throw new Error("所选案件没有本机内容目录，请在律迹中打开本机案件。");
  return normalizeLocalPath(root);
}

function comparison(path: string): string {
  return /^[a-z]:\//i.test(path) || path.startsWith("//") ? path.toLowerCase() : path;
}

/** P4 reads and writes the content root; workspace.path may instead be its metadata root. */
export function documentRelativePath(workspace: WorkspaceLike, fileName: string): string {
  const root = workspaceRoot(workspace);
  const file = normalizeLocalPath(fileName);
  const prefix = root.endsWith("/") ? root : root + "/";
  if (!comparison(file).startsWith(comparison(prefix))) {
    throw new Error("当前文档不在所选案件的内容目录中。请选择对应案件，或先将文档另存到该案件目录。");
  }
  return file.slice(prefix.length);
}

export function workspaceDocumentPath(workspace: WorkspaceLike, relativePath: string): string {
  const parts = relativePath.replace(/\\/g, "/").split("/");
  if (parts.some(part => !part || part === "." || part === ".." || /[:\u0000-\u001f]/u.test(part))) {
    throw new Error("服务返回的文档路径无效，请在律迹案件文件中查找生成的文书。");
  }
  const root = workspaceRoot(workspace);
  return (root.endsWith("/") ? root : root + "/") + parts.join("/");
}
