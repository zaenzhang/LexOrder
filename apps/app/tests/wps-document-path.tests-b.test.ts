import { expect, test } from "bun:test";
import { documentRelativePath, workspaceDocumentPath } from "../src/lexorder/wps-addin/document-path";

test("WPS document paths use a case's content root instead of its metadata root", () => {
  const workspace = { id: "case-a", path: "/synthetic/metadata/case-a", contentPath: "/synthetic/materials/case-a" };
  expect(documentRelativePath(workspace, "/synthetic/materials/case-a/文书/合成.docx")).toBe("文书/合成.docx");
  expect(workspaceDocumentPath(workspace, "生成/合成.docx")).toBe("/synthetic/materials/case-a/生成/合成.docx");
  expect(() => documentRelativePath(workspace, "/synthetic/metadata/case-a/private.docx")).toThrow("不在所选案件的内容目录");
});

test("Windows file URLs, extended paths and UNC shares map back to the same case", () => {
  const windows = { id: "case-a", path: "C:\\Synthetic\\Case-A\\" };
  expect(documentRelativePath(windows, "file:///c:/synthetic/case-a/%E5%90%88%E6%88%90%20draft.docx")).toBe("合成 draft.docx");
  expect(documentRelativePath(windows, "\\\\?\\C:\\Synthetic\\Case-A\\brief.docx")).toBe("brief.docx");
  const unc = { id: "case-a", contentPath: "\\\\server\\synthetic\\case-a", path: "/metadata/case-a" };
  expect(documentRelativePath(unc, "file://SERVER/synthetic/CASE-A/brief.docx")).toBe("brief.docx");
  expect(documentRelativePath(unc, "\\\\?\\UNC\\server\\synthetic\\case-a\\brief.docx")).toBe("brief.docx");
  expect(workspaceDocumentPath(windows, "generated\\brief.docx")).toBe("C:/Synthetic/Case-A/generated/brief.docx");
});

test("a sibling case, a common-prefix directory and the directory itself are not case documents", () => {
  const workspace = { id: "case-a", path: "/synthetic/case-a" };
  for (const file of ["/synthetic/case-b/brief.docx", "/synthetic/case-a-copy/brief.docx", "/synthetic/case-a"]) {
    expect(() => documentRelativePath(workspace, file)).toThrow("不在所选案件的内容目录");
  }
  expect(() => documentRelativePath(workspace, "/synthetic/CASE-A/brief.docx")).toThrow("不在所选案件的内容目录");
});

test("relative, traversal and control-character local paths fail before the case containment check", () => {
  const workspace = { id: "case-a", path: "/synthetic/case-a" };
  for (const file of ["brief.docx", "/synthetic/case-a/../case-b/brief.docx", "/synthetic/case-a/./brief.docx", "/synthetic/case-a/bad\u0000.docx"]) {
    expect(() => documentRelativePath(workspace, file)).toThrow("不是有效的本机绝对路径");
  }
  expect(() => documentRelativePath({ id: "remote", path: null }, "/synthetic/brief.docx")).toThrow("没有本机内容目录");
});

test("generated output paths cannot escape a case or carry absolute paths and empty segments", () => {
  const workspace = { id: "case-a", path: "/synthetic/case-a/" };
  for (const relative of ["", "/outside.docx", "../case-b/brief.docx", "./brief.docx", "generated//brief.docx", "C:\\brief.docx", "generated/bad\n.docx", "generated/"]) {
    expect(() => workspaceDocumentPath(workspace, relative)).toThrow("服务返回的文档路径无效");
  }
  expect(workspaceDocumentPath(workspace, "generated/brief.docx")).toBe("/synthetic/case-a/generated/brief.docx");
  expect(workspaceDocumentPath({ id: "root", path: "/" }, "synthetic/brief.docx")).toBe("/synthetic/brief.docx");
});
