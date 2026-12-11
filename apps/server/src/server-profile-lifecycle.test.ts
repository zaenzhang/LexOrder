import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { backOfficeTestConfig } from "./back-office/config.test-support.js";
import { calendarStore } from "./calendar/store.js";
import { acquireServerProfile } from "./server-profile-lifecycle.js";

const turn = () => new Promise<void>(done => setImmediate(done));

test("the final profile shutdown waits for other draining instances and a new start waits for that boundary", async () => {
  const root = await mkdtemp(join(tmpdir(), "legalwork-profile-lease-"));
  const config = backOfficeTestConfig(root);
  const first = await acquireServerProfile(config), second = await acquireServerProfile({ ...config });
  const held = await calendarStore(config);
  let release = () => {}, entered = () => {};
  const draining = new Promise<void>(done => { release = done; });
  const closing = new Promise<void>(done => { entered = done; });
  expect(first.beginStop().profileActive).toBe(true);
  const stoppedFirst = first.release(async () => { entered(); await draining; });
  await closing;
  expect(second.beginStop().profileActive).toBe(false);
  let stopped = false, started = false;
  const stoppedSecond = second.release(async () => {}).then(() => { stopped = true; });
  const restarted = acquireServerProfile(config).then(value => { started = true; return value; });
  try {
    await turn();
    expect(stopped).toBe(false);
    expect(started).toBe(false);
    expect(held.list("synthetic")).toEqual([]);
  } finally { release(); }
  await Promise.all([stoppedFirst, stoppedSecond]);
  const next = await restarted;
  expect(() => held.list("synthetic")).toThrow("closed database");
  expect(await calendarStore(config)).not.toBe(held);
  next.beginStop();
  await next.release(async () => {});
  await rm(root, { recursive: true, force: true });
});

test("instances sharing the same config release its engine registry only after the last instance", async () => {
  const root = await mkdtemp(join(tmpdir(), "legalwork-profile-lease-")), config = backOfficeTestConfig(root);
  const first = await acquireServerProfile(config), second = await acquireServerProfile(config);
  const held = await calendarStore(config);
  let closed = 0;
  expect(first.beginStop()).toMatchObject({ profileActive: true, configActive: true });
  await first.release(async () => { closed++; });
  expect(closed).toBe(0);
  expect(held.list("synthetic")).toEqual([]);
  expect(second.beginStop()).toMatchObject({ profileActive: false, configActive: false });
  await second.release(async () => { closed++; });
  expect(closed).toBe(1);
  expect(() => held.list("synthetic")).toThrow("closed database");
  await rm(root, { recursive: true, force: true });
});
