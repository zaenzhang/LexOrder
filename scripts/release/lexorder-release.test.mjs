import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const script = fileURLToPath(new URL("./lexorder-release.mjs", import.meta.url));
const version = "0.1.0-trial.3";
const asset = `lexorder-win-x64-${version}.exe`;
const bytes = Buffer.from("synthetic installer bytes; not an executable");
const sha512 = createHash("sha512").update(bytes).digest("base64");

async function fixture(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "lexorder-release-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(path.join(directory, asset), bytes);
  return directory;
}
function prepare(directory, env = {}) {
  return spawnSync(process.execPath, [script, "--tag", `v${version}`, "--assets-dir", directory], {
    encoding: "utf8", windowsHide: true,
    env: { ...process.env, LEXORDER_RELEASE_REPOSITORY: "", LEXORDER_UPDATE_FEED_URL: "", ...env },
  });
}
function manifest(reference = asset, hash = sha512) {
  return `version: ${version}\nfiles:\n  - url: ${reference}\n    sha512: ${hash}\n    size: ${bytes.length}\npath: ${reference}\nsha512: ${hash}\n`;
}

test("local release metadata records source ownership without inventing a feed or publishing", async t => {
  const directory = await fixture(t);
  await writeFile(path.join(directory, "latest.yml"), manifest());
  await writeFile(path.join(directory, "latest-mac.yml"), "version: 0.1.0-trial.2\npath: old.zip\n");
  const result = prepare(directory);
  assert.equal(result.status, 0, result.stderr);
  const metadata = JSON.parse(await readFile(path.join(directory, "lexorder-release.json"), "utf8"));
  assert.equal(metadata.sourceRepository, "zaenzhang/LexOrder");
  assert.equal(metadata.repository, null);
  assert.equal(metadata.feedUrl, null);
  assert.equal(metadata.published, false);
  assert.deepEqual(metadata.files, [asset, "latest.yml", "SHA256SUMS"]);
  assert.match(metadata.body, /Automatic updates are unavailable/);
  assert.doesNotMatch(metadata.body, /releases\/download|eigenweltlabs\/legalwork/);
  assert.match(await readFile(path.join(directory, "SHA256SUMS"), "utf8"), new RegExp(createHash("sha256").update(bytes).digest("hex")));
});

test("explicit release destinations produce only the matching version's asset links", async t => {
  const directory = await fixture(t);
  const result = prepare(directory, { LEXORDER_RELEASE_REPOSITORY: "zaenzhang/LexOrder" });
  assert.equal(result.status, 0, result.stderr);
  const metadata = JSON.parse(await readFile(path.join(directory, "lexorder-release.json"), "utf8"));
  assert.equal(metadata.repository, "zaenzhang/LexOrder");
  assert.equal(metadata.feedUrl, null);
  assert.match(metadata.body, /github\.com\/zaenzhang\/LexOrder\/releases\/download\/v0\.1\.0-trial\.3\//);
  assert.equal(metadata.published, false);
});

test("matching manifests must reference the actual selected installer and its bytes", async t => {
  const directory = await fixture(t);
  for (const content of [manifest("lexorder-mac-arm64-0.1.0-trial.3.zip"), manifest(asset, "wrong"), manifest(`https://unrelated.invalid/${asset}`)]) {
    await writeFile(path.join(directory, "latest.yml"), content);
    const result = prepare(directory);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /does not name an installer|sha512 does not match/);
    await assert.rejects(readFile(path.join(directory, "lexorder-release.json")), { code: "ENOENT" });
  }
});
