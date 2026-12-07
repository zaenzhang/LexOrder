import { afterEach, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LegalJurisdiction } from "../lexorder/schema.js";
import { writeLegalContext } from "../lexorder/legal-context-store.js";
import { calendarDefaultTimeZone, calendarImportDefaultTimeZone } from "./time-zone.js";
import { DEFAULT_CALENDAR_TIME_ZONE } from "./schema.js";

const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});
async function matter(forum: LegalJurisdiction | null) {
  const path = await mkdtemp(join(tmpdir(), "calendar-time-zone-"));
  roots.push(path);
  await writeLegalContext(path, forum);
  return { path };
}
function calendar(component: string) {
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Synthetic timezone fixture//EN", component, "END:VCALENDAR", ""].join("\r\n");
}

test("known procedural defaults come from the case and the supported calculation catalogue", async () => {
  expect(await calendarDefaultTimeZone(await matter("DE"), "deadline")).toBe("Europe/Berlin");
  expect(await calendarDefaultTimeZone(await matter("GB-EW"), "deadline")).toBe("Europe/London");
  expect(await calendarDefaultTimeZone(await matter("cn-mainland"), "deadline")).toBe("Asia/Shanghai");
  expect(await calendarDefaultTimeZone(await matter("cn-hk"), "deadline")).toBe("Asia/Hong_Kong");
});

test("ordinary arrangements retain their default while an unresolved court zone is never guessed for a legal deadline", async () => {
  const us = await matter("US-FED");
  expect(await calendarDefaultTimeZone(us)).toBe(DEFAULT_CALENDAR_TIME_ZONE);
  expect(await calendarDefaultTimeZone()).toBe(DEFAULT_CALENDAR_TIME_ZONE);
  for (const workspace of [us, await matter("US"), await matter("GB"), await matter(null)]) {
    await expect(calendarDefaultTimeZone(workspace, "deadline")).rejects.toMatchObject({ status: 422, code: "calendar_court_timezone_required" });
  }
});

test("new floating imported legal deadlines need a court zone, while ordinary events keep their existing contract", async () => {
  const us = await matter("US-FED");
  const todo = calendar("BEGIN:VTODO\r\nUID:synthetic-deadline\r\nDUE:20261210T090000\r\nEND:VTODO");
  await expect(calendarImportDefaultTimeZone(us, todo)).rejects.toMatchObject({ code: "calendar_court_timezone_required" });
  expect(await calendarImportDefaultTimeZone(await matter("DE"), todo)).toBe("Europe/Berlin");
  expect(await calendarImportDefaultTimeZone(us, calendar("BEGIN:VEVENT\r\nUID:synthetic-event\r\nDTSTART:20261210T090000\r\nEND:VEVENT"))).toBe(DEFAULT_CALENDAR_TIME_ZONE);
});

test("an ICS zone or UTC clock is already explicit, and existing floating series retain their saved zone", async () => {
  const us = await matter("US-FED");
  for (const due of ["DUE;TZID=America/New_York:20261210T090000", "DUE:20261210T140000Z"]) {
    await expect(calendarImportDefaultTimeZone(us, calendar(`BEGIN:VTODO\r\nUID:synthetic-explicit\r\n${due}\r\nEND:VTODO`))).resolves.toBe(DEFAULT_CALENDAR_TIME_ZONE);
  }
  const old = calendar("BEGIN:VTODO\r\nUID:synthetic-old\r\nDUE;VALUE=DATE:20261210\r\nEND:VTODO");
  await expect(calendarImportDefaultTimeZone(us, old, new Set(["synthetic-old"]))).resolves.toBe(DEFAULT_CALENDAR_TIME_ZONE);
});

test("explicit ICS clocks and existing series do not consult an unreadable case context", async () => {
  const workspace = await matter("DE");
  await writeFile(join(workspace.path, ".legalwork", "legal-context.json"), "{invalid}");
  const utc = calendar("BEGIN:VTODO\r\nUID:synthetic-explicit\r\nDUE:20261210T140000Z\r\nEND:VTODO");
  expect(await calendarImportDefaultTimeZone(workspace, utc)).toBe(DEFAULT_CALENDAR_TIME_ZONE);
  const old = calendar("BEGIN:VTODO\r\nUID:synthetic-old\r\nDUE;VALUE=DATE:20261210\r\nEND:VTODO");
  expect(await calendarImportDefaultTimeZone(workspace, old, new Set(["synthetic-old"]))).toBe(DEFAULT_CALENDAR_TIME_ZONE);
});
