import assert from "node:assert/strict";
import test from "node:test";
import { newerLexorderRelease } from "./lexorder-release-notice.mjs";

const release = (tag, extra = {}) => ({ tag_name: tag, html_url: `https://synthetic.invalid/${tag}`, ...extra });

test("the newest published Lexorder release above the running version is offered", () => {
  const releases = [release("lexorder-v0.1.0-trial.5"), release("lexorder-v0.1.0-trial.6"), release("lexorder-v0.1.0-trial.10"),
    release("lexorder-v0.2.0", { draft: true }), release("v9.9.9"), release("lexorder-vnonsense")];
  assert.deepEqual(newerLexorderRelease(releases, "0.1.0-trial.5"), { version: "0.1.0-trial.10", url: "https://synthetic.invalid/lexorder-v0.1.0-trial.10" });
  assert.equal(newerLexorderRelease(releases, "0.1.0-trial.10"), null);
  assert.equal(newerLexorderRelease(releases, "0.1.0"), null);
  assert.equal(newerLexorderRelease({ message: "rate limited" }, "0.1.0-trial.5"), null);
  assert.equal(newerLexorderRelease(releases, "0.0.0-dev build"), null);
});
