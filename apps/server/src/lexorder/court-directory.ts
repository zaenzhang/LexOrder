import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";
import { MAINLAND_JURISDICTION } from "./mainland.js";
import { practiceData } from "./resources.js";
import { onLawDataChange } from "./law-data/changes.js";
import type { ParsedCourtSms } from "./sms/parser.js";

const curatedSchema = z.looseObject({
  courts: z.array(z.looseObject({ name: z.string(), courtCode: z.string().optional() })),
});
const tableSchema = z.object({
  courts: z.array(z.object({
    name: z.string(), courtCode: z.string(), regionCode: z.string().nullable(), type: z.number().nullable(),
  })),
});
type Court = z.infer<typeof curatedSchema>["courts"][number];

const tableFile = "court-code-table-2015.json";
const tableCourts = new Map<string, Court[]>();
onLawDataChange(() => tableCourts.clear());

function level(code: string, type: number | null) {
  if (type !== null && type >= 3) return "specialized";
  if (!/\d/u.test(code)) return "high";
  return code.replace(/\D/gu, "").length === 2 ? "intermediate" : "basic";
}

/** The 2015 court code table as directory entries, read once per resource folder. */
function courtsFromTable(folder: string): Court[] {
  const cached = tableCourts.get(folder);
  if (cached) return cached;
  const table = tableSchema.parse(JSON.parse(readFileSync(join(folder, tableFile), "utf8"))).courts;
  const provinces = new Map(table.flatMap(({ courtCode, regionCode }) => regionCode && !/\d/u.test(courtCode) ? [[courtCode, regionCode] as const] : []));
  const courts = table.map(({ name, courtCode, regionCode, type }) => ({
    id: courtCode, name, courtCode, regionCode: regionCode ?? provinces.get(courtCode.charAt(0)) ?? null,
    level: level(courtCode, type), status: "unverified-2015",
  }));
  tableCourts.set(folder, courts);
  return courts;
}

/** The curated courts stay as they are; table courts with a code not yet curated are appended. */
export function withCourtTable(data: unknown, curatedPath: string) {
  const curated = curatedSchema.parse(data);
  const known = new Set(curated.courts.map(court => court.courtCode));
  return { ...curated, courts: [...curated.courts, ...courtsFromTable(dirname(curatedPath)).filter(court => !known.has(court.courtCode))] };
}

function mainlandCourts(): Court[] {
  const path = join(practiceData(MAINLAND_JURISDICTION), "courts.json");
  return withCourtTable(JSON.parse(readFileSync(path, "utf8")), path).courts;
}

const codeAfterYear = /^[(（〔[]\d{4}[)）〕\]]\s*(最高法|\p{Script=Han}(?:\d{4}|\d{2})?)/u;
const shortenable = /[省市区县]|人民/gu;
const plain = (name: string) => name.replace(shortenable, "");
// A short form must keep enough characters to name one place, and fit exactly one court.

/** Use the official name for the court an SMS names, from its case number code or an unambiguous short form. */
export function normalizeSmsCourt(sms: ParsedCourtSms): ParsedCourtSms {
  const courts = mainlandCourts();
  const code = sms.caseNumber && codeAfterYear.exec(sms.caseNumber)?.[1];
  const byCode = code ? courts.find(court => court.courtCode === code) : undefined;
  const shortMatches = new Set(sms.court && plain(sms.court).length >= 4 ? courts.filter(court => plain(court.name).includes(plain(sms.court ?? ""))).map(court => court.name) : []);
  const name = byCode?.name ?? (shortMatches.size === 1 ? [...shortMatches][0] : undefined);
  if (!name || name === sms.court) return sms;
  const notes = sms.notes.filter(note => !(sms.court === undefined && note === "未识别到完整法院名称。"));
  if (sms.court) notes.push(`短信原文写作“${sms.court}”，已按法院名录显示为“${name}”。`);
  const basis = sms.basis.map(line => line.startsWith("短信法院 ") ? `短信法院 ${name}` : line);
  return { ...sms, court: name, notes, basis: sms.court ? basis : [...basis, `短信法院 ${name}`], needsAssistant: notes.length > 0 };
}
