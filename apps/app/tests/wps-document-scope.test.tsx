import "./fixtures/browser-dom";
import { expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createLegalworkServerClient } from "../src/app/lib/legalwork-server";
import { draftingCatalogKey, type DocumentDraftResult } from "../src/lexorder/drafting/drafting-client";
import { StylePanelUi3 } from "../src/lexorder/wps-addin/panels/style-panel-ui3";

test("the WPS style panel submits the selected scope and reopens its saved result", async () => {
  const client = createLegalworkServerClient({ baseUrl: "https://synthetic.invalid", token: "synthetic" });
  const workspaceId = "synthetic-matter";
  const cache = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  const resourceVersion = "1".repeat(64);
  const styleVersion = "3".repeat(64);
  cache.setQueryData(draftingCatalogKey(client, workspaceId), {
    templates: [], styles: [{ id: "court-common", name: "演练版式", version: styleVersion }], jurisdictions: ["cn-mainland"], resourceVersion,
  });
  const file: DocumentDraftResult = {
    relativePath: "文书/演练副本.docx", sha256: "2".repeat(64), contentId: null, labelStatus: "not-applicable", styleVersion,
    warnings: [], message: "演练完成", fonts: { source: "unverified", title: "", body: "", heading1: "", heading2: "", letterhead: "", signature: "", pageNumber: "", unverified: [] },
  };
  const submissions: { style: string; resourceVersion?: string; styleVersion?: string }[] = [], opened: string[] = [];
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<QueryClientProvider client={cache}><StylePanelUi3 client={client} workspaceId={workspaceId}
      onRestyle={async (style, revision, version) => {
        submissions.push({ style, resourceVersion: revision, styleVersion: version });
        return { result: file, sourcePath: "演练原件.docx", sourceDocumentKey: "original", resultDocumentKey: "copy" };
      }} onGetDocumentKey={() => "original"} onOpenDocument={async path => { opened.push(path); }} /></QueryClientProvider>));
    const click = async (label: string) => {
      const button = Array.from(host.querySelectorAll("button")).find(item => item.textContent === label);
      if (!button) throw new Error("Missing WPS button: " + label);
      await act(async () => button.click());
    };
    await click("保存并套版式");
    await click("在 WPS 中打开上次生成的文书");
    expect(submissions).toEqual([{ style: "court-common", resourceVersion, styleVersion }]);
    expect(opened).toEqual([file.relativePath, file.relativePath]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    cache.clear();
  }
});
