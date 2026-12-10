import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { prepareLexorderVaultKey } from "./lexorder-vault-key.mjs";

/** A safeStorage stand-in sealed to one "device"; another device id cannot open it. */
function fakeSafeStorage(device, { available = true, works = true } = {}) {
  return {
    isEncryptionAvailable: () => available,
    getSelectedStorageBackend: () => "gnome_libsecret",
    encryptString: value => {
      if (!works) throw new Error("keychain refused");
      return Buffer.from(JSON.stringify({ device, value }));
    },
    decryptString: buffer => {
      if (!works) throw new Error("keychain refused");
      const sealed = JSON.parse(buffer.toString());
      if (sealed.device !== device) throw new Error("foreign key");
      return sealed.value;
    },
  };
}

async function profile(t) {
  const root = await mkdtemp(join(tmpdir(), "lexorder-vault-key-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return { root, configPath: join(root, "server.json") };
}

const prepare = (configPath, safeStorage, environment = {}) =>
  prepareLexorderVaultKey({ configPath, safeStorage, environment, platform: "linux" });

/** Files of the tree, relative, sorted. */
async function tree(root) {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries.filter(entry => entry.isFile())
    .map(entry => join(entry.parentPath ?? entry.path, entry.name).slice(root.length + 1).replaceAll("\\", "/")).sort();
}

test("first launch seals a new key and later launches reuse it", async t => {
  const { configPath } = await profile(t);
  const first = {};
  const status = await prepare(configPath, fakeSafeStorage("pc"), first);
  assert.equal(status.source, "system-keychain");
  assert.equal(status.reset, null);
  const again = {};
  await prepare(configPath, fakeSafeStorage("pc"), again);
  assert.equal(again.LEGALWORK_ENCRYPTION_KEY, first.LEGALWORK_ENCRYPTION_KEY);
});

test("a key sealed by another profile is set aside once and the stores stay startable", async t => {
  const { root, configPath } = await profile(t);
  const old = {};
  await prepare(configPath, fakeSafeStorage("dev-build"), old);
  await writeFile(join(root, "storage-oauth.vault"), "old sign-ins");
  await writeFile(join(root, "storage-oauth.vault.state.json"), JSON.stringify({ version: 1, expected: true }));
  await writeFile(join(root, "connector-storage-state.json"), JSON.stringify({
    version: 1, phase: "complete", connections: ["a".repeat(64)], settingsExpected: true,
    pending: { key: "b".repeat(64), present: true },
  }));
  await mkdir(join(root, "ocr"));
  await writeFile(join(root, "ocr", "keys.vault"), "old ocr keys");
  await mkdir(join(root, "extensions", "google-workspace"), { recursive: true });
  await writeFile(join(root, "extensions", "google-workspace", "oauth.vault"), "old google");

  const fresh = {};
  const status = await prepare(configPath, fakeSafeStorage("installed"), fresh);
  assert.equal(status.source, "system-keychain");
  assert.equal(status.reset?.reason, "envelope-undecryptable");
  assert.notEqual(fresh.LEGALWORK_ENCRYPTION_KEY, old.LEGALWORK_ENCRYPTION_KEY);
  assert.match(fresh.LEGALWORK_ENCRYPTION_KEY, /^lexorder-vault-v1:[a-f0-9]{64}$/);

  const suffix = status.reset.suffix;
  assert.match(suffix, /^\.reset-\d{4}-\d\d-\d\dT[\d-]+Z$/);
  assert.deepEqual(await tree(root), [
    `connector-storage-state.json`, `connector-storage-state.json${suffix}`,
    `extensions/google-workspace/oauth.vault${suffix}`,
    `lexorder/vault-key.safe-storage.json`, `lexorder/vault-key.safe-storage.json${suffix}`,
    `ocr/keys.vault${suffix}`,
    `storage-oauth.vault.state.json`, `storage-oauth.vault.state.json${suffix}`, `storage-oauth.vault${suffix}`,
  ].sort());
  // The exact shapes the server's strict schemas accept for an empty, prepared store.
  assert.deepEqual(JSON.parse(await readFile(join(root, "storage-oauth.vault.state.json"), "utf8")), { version: 1, expected: false });
  assert.deepEqual(JSON.parse(await readFile(join(root, "connector-storage-state.json"), "utf8")),
    { version: 1, phase: "complete", connections: [], settingsExpected: true });
  assert.equal(await readFile(join(root, `ocr/keys.vault${suffix}`), "utf8"), "old ocr keys");

  // The kept files are not mistaken for live vaults on the next launch.
  const next = {};
  const later = await prepare(configPath, fakeSafeStorage("installed"), next);
  assert.equal(later.reset, null);
  assert.equal(next.LEGALWORK_ENCRYPTION_KEY, fresh.LEGALWORK_ENCRYPTION_KEY);
});

test("vaults whose key is gone are reset", async t => {
  const { root, configPath } = await profile(t);
  await writeFile(join(root, "storage-oauth.vault"), "sealed with a lost key");
  const status = await prepare(configPath, fakeSafeStorage("pc"));
  assert.equal(status.reset?.reason, "key-missing");
  assert.deepEqual(await tree(root), [`lexorder/vault-key.safe-storage.json`, `storage-oauth.vault${status.reset.suffix}`]);
});

test("a damaged vault marker is rewritten instead of stopping startup", async t => {
  const { root, configPath } = await profile(t);
  await writeFile(join(root, "storage-oauth.vault.state.json"), "{not json");
  const status = await prepare(configPath, fakeSafeStorage("pc"));
  assert.equal(status.reset?.reason, "key-missing");
  assert.deepEqual(JSON.parse(await readFile(join(root, "storage-oauth.vault.state.json"), "utf8")), { version: 1, expected: false });
});

test("a damaged envelope is reset", async t => {
  const { root, configPath } = await profile(t);
  await mkdir(join(root, "lexorder"));
  await writeFile(join(root, "lexorder", "vault-key.safe-storage.json"), "{broken");
  const status = await prepare(configPath, fakeSafeStorage("pc"));
  assert.equal(status.reset?.reason, "envelope-invalid");
});

test("a keychain that refuses right now changes nothing", async t => {
  const { root, configPath } = await profile(t);
  await prepare(configPath, fakeSafeStorage("pc"));
  await writeFile(join(root, "storage-oauth.vault"), "sign-ins");
  const before = await tree(root);
  await assert.rejects(prepare(configPath, fakeSafeStorage("pc", { works: false })), /无法解开系统密钥/);
  await assert.rejects(prepare(configPath, fakeSafeStorage("pc", { available: false })), /系统密钥链暂不可用/);
  assert.deepEqual(await tree(root), before);
});

test(".key-file setups and a set key are never reset", async t => {
  const { root, configPath } = await profile(t);
  await writeFile(join(root, "storage-oauth.vault"), "sign-ins");
  await mkdir(join(root, "ocr"));
  await writeFile(join(root, "ocr", "keys.vault"), "ocr");
  await writeFile(join(root, "ocr", "keys.vault.key"), "key");
  await assert.rejects(prepare(configPath, fakeSafeStorage("pc")), /缺少配套 \.key/);
  const environment = { LEGALWORK_ENCRYPTION_KEY: "deployment-key" };
  assert.equal((await prepare(configPath, fakeSafeStorage("pc"), environment)).source, "environment");
  assert.equal(environment.LEGALWORK_ENCRYPTION_KEY, "deployment-key");
  assert.deepEqual(await tree(root), ["ocr/keys.vault", "ocr/keys.vault.key", "storage-oauth.vault"]);
});
