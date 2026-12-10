import { expect, test } from "bun:test";
import { readDraft, writeDraft } from "../src/lexorder/drafting/draft-storage";

test("a drafting form's draft is found again after the app restarts on another port", () => {
  const saved = new Map<string, string>();
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: {
    getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => { saved.set(key, value); },
  } } });
  const draft = { values: { claim: "合成内容" }, styleId: null };
  writeDraft({ serverUrl: "http://127.0.0.1:1001", credentialScope: "first-launch", workspaceId: "ws_a" }, "template", draft);
  expect(readDraft({ serverUrl: "http://127.0.0.1:2002", credentialScope: "second-launch", workspaceId: "ws_a" }, "template")).toEqual(draft);
  expect(readDraft({ serverUrl: "http://127.0.0.1:2002", credentialScope: "second-launch", workspaceId: "ws_b" }, "template")).toBeNull();
});
