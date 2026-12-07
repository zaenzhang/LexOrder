import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeLegalForum } from "./arbitration/forum.js";
import { initializeLegalContext, readLegalContext, writeLegalContext } from "./legal-context-store.js";
import type { LegalContextUpdate } from "./multi-jurisdiction-schema.js";
import type { LegalContext } from "./schema.js";

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "lexorder-context-tests-a-"));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function emptyContext(): LegalContext {
  return { version: 1, forum: null, governingLaw: [], comparative: [], asOf: null, history: [] };
}

function arbitration(): NonNullable<LegalContext["forumDetails"]> {
  return {
    kind: "arbitration-institution", institutionId: "synthetic-institution-a",
    institutionName: "合成仲裁机构甲", rulesId: "synthetic-rules-a", rulesVersion: "synthetic-v1",
  };
}

function defaults(): Parameters<typeof initializeLegalContext>[1] {
  return { forum: "cn-mainland", governingLaw: ["DE"], comparative: ["SG"], asOf: "2026-12-01" };
}

const savedFile = () => join(root, ".legalwork", "legal-context.json");

test("reading an absent context returns fresh empty values without creating metadata", async () => {
  const first = await readLegalContext(root);
  expect(first).toEqual(emptyContext());
  first.governingLaw.push("DE");
  expect(await readLegalContext(root)).toEqual(emptyContext());
  expect(await readdir(root)).toEqual([]);
});

test("a first legacy forum save supplies its single-law default and persists one history entry", async () => {
  const saved = await writeLegalContext(root, "cn-mainland");
  expect(saved).toMatchObject({
    version: 1, forum: "cn-mainland", forumDetails: null,
    governingLaw: ["cn-mainland"], comparative: [], asOf: null,
  });
  expect(saved.history).toHaveLength(1);
  expect(saved.history[0]).toMatchObject({ from: null, to: "cn-mainland", fromForumDetails: null, toForumDetails: null });
  expect(await readLegalContext(root)).toEqual(saved);
});

test("multi-jurisdiction and compatibility writes preserve each other's fields for B2-06", async () => {
  const first = await writeLegalContext(root, {
    forum: "cn-mainland", governingLaw: ["GB-EW", "DE"], comparative: ["SG"], asOf: "2026-12-01",
  });
  const selected = await writeLegalForum(root, {
    forum: "cn-mainland", forumDetails: arbitration(), expectedContext: first,
  });
  expect(selected).toMatchObject({
    governingLaw: ["GB-EW", "DE"], comparative: ["SG"], asOf: "2026-12-01", forumDetails: arbitration(),
  });
  const updated = await writeLegalContext(root, {
    forum: "cn-mainland", governingLaw: ["FR"], expectedContext: selected,
  });
  expect(updated).toMatchObject({
    governingLaw: ["FR"], comparative: ["SG"], asOf: "2026-12-01", forumDetails: arbitration(),
  });
  expect(updated.history).toHaveLength(3);
  expect(await readLegalContext(root)).toEqual(updated);
});

test("a same-forum legacy call preserves arbitration details and is a no-op", async () => {
  const initial = await writeLegalForum(root, { ...defaults(), forumDetails: arbitration() });
  const before = await readFile(savedFile(), "utf8");
  expect(await writeLegalContext(root, "cn-mainland")).toEqual(initial);
  expect(await readFile(savedFile(), "utf8")).toBe(before);
});

test("changing the forum clears omitted institution details while retaining chosen laws and dates", async () => {
  const initial = await writeLegalForum(root, { ...defaults(), forumDetails: arbitration() });
  const saved = await writeLegalContext(root, "cn-hk");
  expect(saved).toMatchObject({
    forum: "cn-hk", forumDetails: null, governingLaw: ["DE"], comparative: ["SG"], asOf: "2026-12-01",
  });
  expect(saved.history.at(-1)).toMatchObject({
    from: "cn-mainland", to: "cn-hk", fromForumDetails: arbitration(), toForumDetails: null,
  });
  expect(saved.history).toHaveLength(initial.history.length + 1);
});

test("explicit empty lists and null clear values rather than restoring defaults", async () => {
  const initial = await writeLegalForum(root, { ...defaults(), forumDetails: arbitration() });
  const saved = await writeLegalContext(root, {
    forum: "cn-mainland", governingLaw: [], comparative: [], asOf: null,
    forumDetails: null, expectedContext: initial,
  });
  expect(saved).toMatchObject({ forum: "cn-mainland", governingLaw: [], comparative: [], asOf: null, forumDetails: null });
  expect(saved.history).toHaveLength(2);
});

test("selecting a court drops stale arbitration fields and records both forum selections", async () => {
  await writeLegalForum(root, { ...defaults(), forumDetails: arbitration() });
  const saved = await writeLegalForum(root, {
    forum: "cn-mainland", forumDetails: { ...arbitration(), kind: "court" },
  });
  expect(saved.forumDetails).toEqual({ kind: "court" });
  expect(saved.history.at(-1)).toMatchObject({ fromForumDetails: arbitration(), toForumDetails: { kind: "court" } });
  expect(saved.governingLaw).toEqual(["DE"]);
});

test("aliases are normalized and deduplicated without choosing a foreign forum", async () => {
  const saved = await writeLegalContext(root, {
    forum: null, governingLaw: [" uk-ew ", "GB-EAW", "de", "DE"],
    comparative: [" HK ", "cn-hk", " SYNTHETIC-JURISDICTION "], asOf: "2024-02-29",
  });
  expect(saved).toMatchObject({
    forum: null, governingLaw: ["GB-EW", "DE"], comparative: ["cn-hk", "SYNTHETIC-JURISDICTION"], asOf: "2024-02-29",
  });
});

test("the 32-entry jurisdiction-list boundary is accepted", async () => {
  const jurisdictions = Array.from({ length: 32 }, (_, index) => `SYNTHETIC-${index}`);
  const saved = await writeLegalContext(root, { forum: null, governingLaw: jurisdictions });
  expect(saved.governingLaw).toEqual(jurisdictions);
  expect(await readLegalContext(root)).toEqual(saved);
});

test("law-only changes advance history monotonically and no-ops do not append it", async () => {
  const first = await writeLegalContext(root, defaults());
  const second = await writeLegalContext(root, { forum: "cn-mainland", governingLaw: ["FR"] });
  const firstChange = first.history.at(-1);
  const secondChange = second.history.at(-1);
  if (!firstChange || !secondChange) throw new Error("Expected saved context history");
  expect(Date.parse(secondChange.at)).toBeGreaterThan(Date.parse(firstChange.at));
  expect(secondChange).toMatchObject({ from: "cn-mainland", to: "cn-mainland" });
  const bytes = await readFile(savedFile(), "utf8");
  expect(await writeLegalContext(root, {
    forum: second.forum, governingLaw: second.governingLaw, comparative: second.comparative,
    asOf: second.asOf, expectedContext: second,
  })).toEqual(second);
  expect(await readFile(savedFile(), "utf8")).toBe(bytes);
});

test("the two writer entry points serialize independent patches without losing fields", async () => {
  await writeLegalContext(root, defaults());
  await Promise.all([
    writeLegalContext(root, { forum: "cn-mainland", governingLaw: ["FR"], comparative: ["JP"] }),
    writeLegalForum(root, { forum: "cn-mainland", forumDetails: arbitration() }),
  ]);
  const saved = await readLegalContext(root);
  expect(saved).toMatchObject({
    forum: "cn-mainland", governingLaw: ["FR"], comparative: ["JP"],
    asOf: "2026-12-01", forumDetails: arbitration(),
  });
  expect(saved.history).toHaveLength(3);
});

test("the two writer entry points allow exactly one concurrent save for one expected context", async () => {
  const initial = await writeLegalContext(root, defaults());
  const outcomes = await Promise.allSettled([
    writeLegalContext(root, { forum: "cn-mainland", governingLaw: ["FR"], expectedContext: initial }),
    writeLegalForum(root, { forum: "cn-mainland", forumDetails: arbitration(), expectedContext: initial }),
  ]);
  const successes: LegalContext[] = [];
  const failures: unknown[] = [];
  for (const outcome of outcomes) {
    if (outcome.status === "fulfilled") successes.push(outcome.value);
    else failures.push(outcome.reason);
  }
  expect(successes).toHaveLength(1);
  expect(failures).toHaveLength(1);
  expect(failures[0]).toMatchObject({ status: 409, code: "lexorder_legal_context_changed" });
  expect(await readLegalContext(root)).toEqual(successes[0]);
  expect(successes[0]?.history).toHaveLength(2);
});

test("a stale context rejects even a no-op without writing and releases the lock for a retry", async () => {
  const stale = await writeLegalContext(root, defaults());
  const current = await writeLegalContext(root, { forum: "cn-mainland", governingLaw: ["FR"] });
  const bytes = await readFile(savedFile(), "utf8");
  await expect(writeLegalForum(root, {
    forum: "cn-mainland", governingLaw: ["FR"], expectedContext: stale,
  })).rejects.toMatchObject({ status: 409, code: "lexorder_legal_context_changed" });
  expect(await readFile(savedFile(), "utf8")).toBe(bytes);
  const retry = await writeLegalForum(root, { forum: "cn-mainland", forumDetails: arbitration(), expectedContext: current });
  expect(retry).toMatchObject({ governingLaw: ["FR"], forumDetails: arbitration() });
  expect(retry.history).toHaveLength(3);
});

test("concurrent initialization chooses one complete default set and writes only once", async () => {
  const alternatives: Parameters<typeof initializeLegalContext>[1][] = [
    defaults(), { forum: "cn-hk", governingLaw: ["FR"], comparative: ["JP"], asOf: "2026-11-01" },
  ];
  const results = await Promise.all(alternatives.map(input => initializeLegalContext(root, input)));
  const saved = await readLegalContext(root);
  expect(results[0]).toEqual(saved);
  expect(results[1]).toEqual(saved);
  expect(alternatives).toContainEqual({
    forum: saved.forum, governingLaw: saved.governingLaw, comparative: saved.comparative, asOf: saved.asOf,
  });
  expect(saved.history).toHaveLength(1);
});

test("initialization cannot replace an explicit edit racing through the compatibility writer", async () => {
  const explicit: LegalContextUpdate = {
    forum: "cn-hk", forumDetails: arbitration(), governingLaw: ["FR"], comparative: ["JP"], asOf: null,
  };
  await Promise.all([initializeLegalContext(root, defaults()), writeLegalForum(root, explicit)]);
  const saved = await readLegalContext(root);
  expect(saved).toMatchObject(explicit);
  expect(saved.history.length).toBeGreaterThanOrEqual(1);
  expect(saved.history.length).toBeLessThanOrEqual(2);
});

test("initialization of an existing edited matter leaves all bytes and history unchanged", async () => {
  const initial = await writeLegalForum(root, { forum: null, governingLaw: [], comparative: [], forumDetails: arbitration() });
  const bytes = await readFile(savedFile(), "utf8");
  expect(await initializeLegalContext(root, defaults())).toEqual(initial);
  expect(await readFile(savedFile(), "utf8")).toBe(bytes);
});

test("separate matter roots have independent contexts, revisions and arbitration choices", async () => {
  const otherRoot = join(root, "synthetic-matter-b");
  await mkdir(otherRoot);
  const [first, second] = await Promise.all([
    writeLegalForum(root, { ...defaults(), forumDetails: arbitration(), expectedContext: emptyContext() }),
    writeLegalContext(otherRoot, { forum: "cn-hk", governingLaw: ["JP"], expectedContext: emptyContext() }),
  ]);
  const changed = await writeLegalContext(root, { forum: "cn-mainland", governingLaw: ["FR"], expectedContext: first });
  expect(changed.forumDetails).toEqual(arbitration());
  expect(await readLegalContext(otherRoot)).toEqual(second);
  expect(second).toMatchObject({ forum: "cn-hk", governingLaw: ["JP"], forumDetails: null });
  expect(second.history).toHaveLength(1);
});

const invalidUpdates: { name: string; input: LegalContextUpdate }[] = [
  { name: "33 jurisdiction entries", input: { forum: null, governingLaw: Array.from({ length: 33 }, (_, index) => `SYNTHETIC-${index}`) } },
  { name: "an empty jurisdiction", input: { forum: null, governingLaw: ["   "] } },
  { name: "an internal control character", input: { forum: null, comparative: ["SYNTHETIC\nLAW"] } },
  { name: "an overlong jurisdiction", input: { forum: null, governingLaw: ["X".repeat(121)] } },
  { name: "an impossible as-of date", input: { forum: null, asOf: "2026-02-30" } },
];

for (const { name, input } of invalidUpdates) {
  test(`invalid input with ${name} creates no context file`, async () => {
    await expect(writeLegalContext(root, input)).rejects.toThrow();
    expect(await readdir(root)).toEqual([]);
  });
}

for (const { name, bytes } of [
  { name: "invalid JSON", bytes: "{synthetic-corruption" },
  { name: "an invalid persisted schema", bytes: JSON.stringify({ ...emptyContext(), version: 2 }) },
]) {
  test(`saved ${name} is reported and never overwritten by either writer or initialization`, async () => {
    await mkdir(join(root, ".legalwork"));
    await writeFile(savedFile(), bytes);
    await expect(readLegalContext(root)).rejects.toThrow();
    await expect(writeLegalContext(root, defaults())).rejects.toThrow();
    await expect(writeLegalForum(root, { forum: "cn-mainland", forumDetails: arbitration() })).rejects.toThrow();
    await expect(initializeLegalContext(root, defaults())).rejects.toThrow();
    expect(await readFile(savedFile(), "utf8")).toBe(bytes);
  });
}
