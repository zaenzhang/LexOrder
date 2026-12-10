import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { practiceData } from "../resources.js";
import { normalizeSmsCourt, withCourtTable } from "../court-directory.js";
import { parseSingleCourtSms } from "./parser.js";

// Every message below is synthetic.
const normalized = (text: string) => normalizeSmsCourt(parseSingleCourtSms(text));

test("the case number code decides the court and the original wording is kept in a note", () => {
  const sms = normalized("【杭州余杭法院】(2026)浙0110民初9001号，你方应当到庭参加诉讼。");
  expect(sms.court).toBe("杭州市余杭区人民法院");
  expect(sms.notes).toContain("短信原文写作“杭州余杭法院”，已按法院名录显示为“杭州市余杭区人民法院”。");
});

test("a short form that names exactly one court is expanded when there is no usable code", () => {
  const sms = normalized("【杭州余杭法院】案号：（2026）民初9001号，你方应当到庭参加诉讼。");
  expect(sms.court).toBe("杭州市余杭区人民法院");
});

test("a short form that fits two courts stays as written", () => {
  const sms = normalized("【朝阳法院】案号：（2026）民初9001号，你方应当到庭参加诉讼。");
  expect(sms.court).toBe("朝阳法院");
});

test("a full official name is left alone", () => {
  const sms = normalized("【北京市朝阳区人民法院】(2026)京0105民初12345号，你方应当到庭参加诉讼。");
  expect(sms.court).toBe("北京市朝阳区人民法院");
  expect(sms.notes.some(note => note.startsWith("短信原文写作"))).toBe(false);
});

test("table courts are appended to the curated list without replacing curated entries", () => {
  const path = join(practiceData("cn-mainland"), "courts.json");
  const { courts } = withCourtTable(JSON.parse(readFileSync(path, "utf8")), path);
  const yuhang = courts.find(court => court.courtCode === "浙0110");
  expect(yuhang).toMatchObject({ name: "杭州市余杭区人民法院", regionCode: "330110", level: "basic", status: "unverified-2015" });
  expect(courts.filter(court => court.courtCode === "浙0192")).toHaveLength(1);
  expect(courts.find(court => court.courtCode === "京01")).toMatchObject({ regionCode: "110000", level: "intermediate" });
});
