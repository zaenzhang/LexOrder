import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { NotifySettingsPatch } from "@legalwork/types/lexorder-notify";
import { oauthVaultPath } from "../../file-storage/oauth/vault.js";
import type { ServerConfig } from "../../types.js";
import {
  getNotifySettings, notifySettingsPath, notifyStatePath, patchNotifySettings,
  readNotifySettings, readNotifyState, writeNotifyState,
} from "./store.js";

let root: string;
let config: Pick<ServerConfig, "configPath">;
let previousStore: string | undefined;
let previousKey: string | undefined;
const webhook = "https://notify.example.test/synthetic-bot?key=synthetic-webhook-token";
const secret = "synthetic-signing-secret-tests-a";

beforeEach(async () => {
  previousStore = process.env.LEGALWORK_STORAGE_STORE;
  previousKey = process.env.LEGALWORK_ENCRYPTION_KEY;
  delete process.env.LEGALWORK_STORAGE_STORE;
  process.env.LEGALWORK_ENCRYPTION_KEY = "synthetic-notify-vault-key-tests-a";
  root = await mkdtemp(join(tmpdir(), "lexorder-notify-store-tests-a-"));
  config = { configPath: join(root, "server.json") };
});

afterEach(async () => {
  if (previousStore === undefined) delete process.env.LEGALWORK_STORAGE_STORE;
  else process.env.LEGALWORK_STORAGE_STORE = previousStore;
  if (previousKey === undefined) delete process.env.LEGALWORK_ENCRYPTION_KEY;
  else process.env.LEGALWORK_ENCRYPTION_KEY = previousKey;
  await rm(root, { recursive: true, force: true });
});

async function saveLegacy(bytes: string) {
  await mkdir(dirname(notifySettingsPath(config)), { recursive: true });
  await writeFile(notifySettingsPath(config), bytes);
}

test("credentials are encrypted at rest and public settings expose only destination and configured flags", async () => {
  const view = await patchNotifySettings(config, {
    expectedRevision: 0, channel: { platform: "feishu", enabled: true, webhookUrl: webhook, signingSecret: secret },
  });
  expect(view).toMatchObject({ revision: 1, timeZone: "Asia/Shanghai", dailyTime: "09:00" });
  expect(view.channels.find(channel => channel.platform === "feishu")).toMatchObject({
    enabled: true, webhookConfigured: true, webhookHost: "notify.example.test", signingSecretConfigured: true,
  });
  const serialized = JSON.stringify(await getNotifySettings(config));
  expect(serialized).not.toContain(webhook);
  expect(serialized).not.toContain("synthetic-webhook-token");
  expect(serialized).not.toContain(secret);
  const encrypted = await readFile(oauthVaultPath(config));
  expect(encrypted.includes(Buffer.from(webhook))).toBe(false);
  expect(encrypted.includes(Buffer.from(secret))).toBe(false);
  expect((await readNotifySettings(config)).channels.feishu).toMatchObject({ webhookUrl: webhook, signingSecret: secret });
  await expect(readFile(notifySettingsPath(config))).rejects.toMatchObject({ code: "ENOENT" });
});

test("concurrent settings saves from one revision have exactly one winner", async () => {
  const results = await Promise.allSettled([
    patchNotifySettings(config, { expectedRevision: 0, channel: { platform: "feishu", enabled: true, webhookUrl: webhook } }),
    patchNotifySettings(config, { expectedRevision: 0, channel: { platform: "dingtalk", enabled: true, webhookUrl: "https://notify.example.test/synthetic-dingtalk" } }),
  ]);
  expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
  const errors: unknown[] = [];
  for (const result of results) if (result.status === "rejected") errors.push(result.reason);
  expect(errors).toHaveLength(1);
  expect(errors[0]).toMatchObject({ status: 409, code: "lexorder_notify_revision" });
  const saved = await readNotifySettings(config);
  expect(saved.revision).toBe(1);
  expect(Object.values(saved.channels).filter(channel => channel.enabled)).toHaveLength(1);
  await expect(patchNotifySettings(config, { expectedRevision: 0, channel: { platform: "wecom", includeMatterName: true } }))
    .rejects.toMatchObject({ status: 409, code: "lexorder_notify_revision" });
  await patchNotifySettings(config, { expectedRevision: 1, channel: { platform: "wecom", includeMatterName: true } });
  const retried = await readNotifySettings(config);
  expect(retried.revision).toBe(2);
  expect(retried.channels.feishu).toEqual(saved.channels.feishu);
  expect(retried.channels.dingtalk).toEqual(saved.channels.dingtalk);
});

test("clearing an endpoint disables automatic sending in the same revision and preserves omitted credentials", async () => {
  await patchNotifySettings(config, {
    expectedRevision: 0, channel: { platform: "feishu", enabled: true, webhookUrl: webhook, signingSecret: secret },
  });
  const cleared = await patchNotifySettings(config, { expectedRevision: 1, channel: { platform: "feishu", webhookUrl: "" } });
  expect(cleared.revision).toBe(2);
  expect(cleared.channels.find(channel => channel.platform === "feishu")).toMatchObject({ enabled: false, webhookConfigured: false, webhookHost: null });
  expect((await readNotifySettings(config)).channels.feishu).toMatchObject({ enabled: false, webhookUrl: "", signingSecret: secret });
  await expect(patchNotifySettings(config, { expectedRevision: 2, channel: { platform: "feishu", enabled: true } }))
    .rejects.toMatchObject({ status: 400, code: "lexorder_notify_webhook" });
  expect((await readNotifySettings(config)).revision).toBe(2);
});

test("legacy plaintext is retired only after encrypted round-trip verification, including an identical crash leftover", async () => {
  const legacy = await readNotifySettings(config);
  legacy.revision = 7;
  legacy.channels.feishu = { ...legacy.channels.feishu, enabled: true, webhookUrl: webhook, signingSecret: secret };
  await saveLegacy(JSON.stringify(legacy));
  expect(await readNotifySettings(config)).toEqual(legacy);
  await expect(readFile(notifySettingsPath(config))).rejects.toMatchObject({ code: "ENOENT" });
  expect((await readFile(oauthVaultPath(config))).includes(Buffer.from(secret))).toBe(false);
  await saveLegacy(JSON.stringify(legacy));
  expect(await readNotifySettings(config)).toEqual(legacy);
  await expect(readFile(notifySettingsPath(config))).rejects.toMatchObject({ code: "ENOENT" });
  expect((await readNotifySettings(config)).revision).toBe(7);
});

test("a different valid plaintext copy is preserved alongside the vault and cannot overwrite it", async () => {
  await patchNotifySettings(config, { expectedRevision: 0, channel: { platform: "feishu", webhookUrl: webhook, signingSecret: secret } });
  const current = await readNotifySettings(config);
  const encrypted = await readFile(oauthVaultPath(config));
  const conflicting = JSON.stringify({ ...current, revision: current.revision + 1 });
  await saveLegacy(conflicting);
  await expect(readNotifySettings(config)).rejects.toMatchObject({ status: 500, code: "lexorder_notify_settings" });
  await expect(patchNotifySettings(config, { expectedRevision: current.revision, channel: { platform: "feishu", includeMatterName: true } }))
    .rejects.toMatchObject({ status: 500, code: "lexorder_notify_settings" });
  expect(await readFile(notifySettingsPath(config), "utf8")).toBe(conflicting);
  expect(await readFile(oauthVaultPath(config))).toEqual(encrypted);
});

test("malformed and unsupported-version legacy settings are never reset or removed", async () => {
  await patchNotifySettings(config, { expectedRevision: 0, channel: { platform: "feishu", webhookUrl: webhook } });
  const current = await readNotifySettings(config);
  const encrypted = await readFile(oauthVaultPath(config));
  for (const bytes of ["{synthetic-corruption", JSON.stringify({ ...current, version: 2 })]) {
    await saveLegacy(bytes);
    await expect(readNotifySettings(config)).rejects.toMatchObject({ status: 500, code: "lexorder_notify_settings" });
    expect(await readFile(notifySettingsPath(config), "utf8")).toBe(bytes);
    expect(await readFile(oauthVaultPath(config))).toEqual(encrypted);
  }
});

test("an unavailable original encryption key cannot replace established settings", async () => {
  await patchNotifySettings(config, { expectedRevision: 0, channel: { platform: "feishu", webhookUrl: webhook } });
  const encrypted = await readFile(oauthVaultPath(config));
  process.env.LEGALWORK_ENCRYPTION_KEY = "different-synthetic-key-tests-a";
  await expect(readNotifySettings(config)).rejects.toMatchObject({ status: 500, code: "lexorder_notify_settings" });
  await expect(patchNotifySettings(config, { expectedRevision: 0, channel: { platform: "wecom", includeMatterName: true } }))
    .rejects.toMatchObject({ status: 500, code: "lexorder_notify_settings" });
  expect(await readFile(oauthVaultPath(config))).toEqual(encrypted);
});

test("delivery records remain isolated by channel and server profile and reject corrupt state", async () => {
  const other: Pick<ServerConfig, "configPath"> = { configPath: join(root, "other-synthetic-profile", "server.json") };
  const state = await readNotifyState(config);
  state.channels.feishu = {
    dailyDay: "2026-12-07", dailyCutoffAt: "2026-12-07T02:00:00.000Z",
    attemptId: "00000000-0000-4000-8000-000000000001",
    lastDelivery: { kind: "daily", status: "sent", attemptedAt: "2026-12-07T02:00:00.000Z", message: "Synthetic delivery" },
  };
  await writeNotifyState(config, state);
  expect(await readNotifyState(config)).toEqual(state);
  expect(state.channels.dingtalk.lastDelivery).toBeNull();
  expect(state.channels.wecom.lastDelivery).toBeNull();
  const otherState = await readNotifyState(other);
  expect(Object.values(otherState.channels).every(channel => channel.dailyDay === null && channel.lastDelivery === null)).toBe(true);
  await writeFile(notifyStatePath(config), "{synthetic-corruption");
  await expect(readNotifyState(config)).rejects.toMatchObject({ status: 500, code: "lexorder_notify_state" });
  expect(await readNotifyState(other)).toEqual(otherState);
});

test("invalid channels fail before incrementing the revision or storing credentials", async () => {
  const inputs: { channel: NotifySettingsPatch["channel"]; code: string }[] = [
    { channel: { platform: "feishu", webhookUrl: "http://notify.example.test/synthetic" }, code: "lexorder_notify_webhook" },
    { channel: { platform: "feishu", webhookUrl: "https://synthetic:password@notify.example.test/bot" }, code: "lexorder_notify_webhook" },
    { channel: { platform: "feishu", webhookUrl: "https://notify.example.test/bot#synthetic" }, code: "lexorder_notify_webhook" },
    { channel: { platform: "wecom", signingSecret: secret }, code: "lexorder_notify_wecom_secret" },
  ];
  for (const { channel, code } of inputs) {
    await expect(patchNotifySettings(config, { expectedRevision: 0, channel })).rejects.toMatchObject({ status: 400, code });
    expect((await readNotifySettings(config)).revision).toBe(0);
  }
});
