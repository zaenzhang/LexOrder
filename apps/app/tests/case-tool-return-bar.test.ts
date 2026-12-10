import { expect, test } from "bun:test";
import { caseToolBarBelongs } from "../src/lexorder/case-tools-controller";

test("the return bar stays with its case and its origin page", () => {
  expect(caseToolBarBelongs("/workspace/case-a/files", "case-a", "/home?project=case-a")).toBe(true);
  expect(caseToolBarBelongs("/home", "case-a", "/home?project=case-a")).toBe(true);
  for (const path of ["/projects", "/wikis", "/calendar", "/workspace/case-b/files"])
    expect(caseToolBarBelongs(path, "case-a", "/workspace/case-a/tools")).toBe(false);
});
