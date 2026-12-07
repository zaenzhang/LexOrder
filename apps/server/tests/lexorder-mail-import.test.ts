import { afterEach, expect, mock, test } from "bun:test";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as mailDates from "../../../packages/lexorder-mail-mcp/src/mail-date.js";
import * as mailSource from "../../../packages/lexorder-mail-mcp/src/parse-source.js";
import { MailImportHistorySchema } from "../../../packages/lexorder-mail-mcp/src/schemas.js";

// Use the real pinned parser/date/schema source at the packaged-runtime boundary.
// Mailbox connections and evidence-list mutation are unrelated to local EML derivation.
mock.module("../src/lexorder/mail/runtime.js", () => ({ ...mailDates, ...mailSource, MailImportHistorySchema }));
const unusedEvidence = () => { throw new Error("EML derivation must not mutate evidence registrations"); };
mock.module("../src/lexorder/evidence/store.js", () => ({ readEvidenceView: unusedEvidence, writeEvidenceList: unusedEvidence }));
mock.module("../src/lexorder/evidence/sources.js", () => ({ snapshotEvidenceSources: unusedEvidence }));
const { importMail, reextractMail } = await import("../src/lexorder/mail/import.js");
const { importOriginal, listMailImports, persistCorrespondenceImport, readCorrespondenceImport, sha256 } = await import("../src/lexorder/mail/materials.js");

const temporary: string[] = [];
afterEach(async () => { for (const path of temporary.splice(0)) await rm(path, { recursive: true, force: true }); });
const oldVersion = "lexorder-mail-v2-postal-mime-4.0.5";
const oldClaim = "原始邮件按完整 RFC822 字节保存；二进制附件仅还原 MIME 传输编码，不作文字、字符集或换行改写，摘要对应实际保存字节。";
const calendarBytes = Buffer.from("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nSUMMARY:Caf\u00e9\r\nEND:VCALENDAR\r\n\r\n", "latin1");
const ordinaryBytes = Buffer.from([0, 255, 233, 13, 10, 128]);

function email(includeCalendars = true) {
  const attachments = [
    ...(includeCalendars ? [
      { type: "Text/Calendar; charset=iso-8859-1", name: "text-calendar.ics", bytes: calendarBytes },
      { type: "APPLICATION/ICS; charset=iso-8859-1", name: "application-calendar.ics", bytes: calendarBytes },
    ] : []),
    { type: "application/octet-stream", name: "ordinary.ics", bytes: ordinaryBytes },
  ];
  return Buffer.from([
    "From: sender@example.invalid", "To: recipient@example.invalid", "Subject: Synthetic mail",
    "Date: Mon, 7 Dec 2026 08:00:00 +0000", "MIME-Version: 1.0", 'Content-Type: multipart/mixed; boundary="synthetic-mail"', "",
    "--synthetic-mail", "Content-Type: text/plain", "", "Synthetic body", "",
    ...attachments.flatMap(item => ["--synthetic-mail", `Content-Type: ${item.type}`,
      `Content-Disposition: attachment; filename="${item.name}"`, "Content-Transfer-Encoding: base64", "", item.bytes.toString("base64"), ""]),
    "--synthetic-mail--", "",
  ].join("\r\n"));
}

async function workspace() {
  const path = await mkdtemp(join(tmpdir(), "lexorder-mail-provenance-"));
  temporary.push(path);
  return { path };
}

async function snapshot(path: string): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  for (const entry of await readdir(path, { withFileTypes: true })) {
    const file = join(path, entry.name);
    if (entry.isDirectory()) for (const [nested, digest] of await snapshot(file)) files.set(nested, digest);
    else files.set(file, sha256(await readFile(file)));
  }
  return files;
}

async function legacyImport(current: { path: string }, raw: Buffer) {
  const { mail } = await mailSource.parseMailSource(raw);
  return persistCorrespondenceImport(current, { kind: "mail", sourceHash: sha256(raw), title: "Synthetic old mail", derivationVersion: oldVersion }, async ({ folder, importId }) => {
    const original = importOriginal(folder, 0, { name: "original.eml", bytes: raw, mediaType: "message/rfc822", role: "message" });
    const attachments = mail.attachments.map((attachment, index) => importOriginal(folder, index + 1, {
      name: attachment.filename ?? "attachment", bytes: mailSource.attachmentBytes(attachment).bytes,
      mediaType: attachment.mimeType === "text/calendar" ? " Text/Calendar ; charset=iso-8859-1" : attachment.mimeType,
      role: "attachment",
    }));
    return { originals: [original.original, ...attachments.map(item => item.original)],
      files: [original.file, ...attachments.map(item => item.file), {
        relativeName: "解析说明.json", bytes: Buffer.from(JSON.stringify({ derivationVersion: oldVersion,
          attachments: attachments.map(item => ({ path: item.original.path, sha256: item.original.sha256, byteStatus: "original" })) })),
      }],
      records: [{ id: `${importId}:message`, speaker: null, sentAt: null, sentAtText: "", text: "Synthetic old transcript",
        source: { path: original.original.path, sha256: original.original.sha256 }, extraction: "mail", needsOcr: false, notes: [] }],
      evidenceCandidates: [], imagePdfPath: null, notes: [oldClaim],
    };
  });
}

test("EML import preserves the full source and ordinary attachment while calendar copies carry conversion metadata", async () => {
  const current = await workspace();
  const raw = email();
  const result = await importMail(current, { rawBase64: raw.toString("base64"), originalName: "synthetic.eml" });
  expect(result.importId).toBe(`mail-${sha256(`mail\0${sha256(raw)}\0${mailSource.MAIL_DERIVATION_VERSION}`)}`);
  expect(result.notes).not.toContain(oldClaim);
  const original = result.originals.find(item => item.role === "message");
  if (!original) throw new Error("Expected the preserved EML");
  expect(await readFile(join(current.path, original.path))).toEqual(raw);
  const explanation = JSON.parse(await readFile(join(current.path, result.folder, "解析说明.json"), "utf8"));
  expect(explanation.derivationVersion).toBe(mailSource.MAIL_DERIVATION_VERSION);
  expect(explanation.attachments.filter((item: { byteStatus: string }) => item.byteStatus === "converted")).toHaveLength(2);
  expect(explanation.attachments.filter((item: { byteStatus: string }) => item.byteStatus === "original")).toHaveLength(1);
  for (const attachment of result.originals.filter(item => item.role === "attachment")) {
    const saved = await readFile(join(current.path, attachment.path));
    expect(sha256(saved)).toBe(attachment.sha256);
    const metadata = explanation.attachments.find((item: { path: string }) => item.path === attachment.path);
    if (mailSource.isCalendarAttachmentMime(attachment.mediaType)) {
      expect(metadata).toMatchObject({ byteStatus: "converted", sha256: attachment.sha256 });
      expect(attachment.name).toContain("已转换");
      expect(saved.equals(calendarBytes)).toBe(false);
      expect(saved.toString("utf8")).toContain("SUMMARY:Caf\u00e9\n");
    } else {
      expect(metadata).toMatchObject({ byteStatus: "original", sha256: attachment.sha256 });
      expect(attachment.name).toBe("ordinary.ics");
      expect(saved).toEqual(ordinaryBytes);
    }
  }
});

test("v2 calendar projections and history flag the old derivation without changing any saved file", async () => {
  const current = await workspace();
  const previous = await legacyImport(current, email());
  await writeFile(join(current.path, previous.transcriptPath), "Synthetic lawyer edits\r\n");
  const before = await snapshot(current.path);
  const projected = await readCorrespondenceImport(current, previous.importId);
  expect(projected.notes).not.toContain(oldClaim);
  expect(projected.notes.some(note => note.includes("旧版日历附件") && note.includes("重新提取"))).toBe(true);
  const attachments = projected.originals.filter(item => item.role === "attachment");
  expect(attachments.filter(item => mailSource.isCalendarAttachmentMime(item.mediaType)).every(item => item.name.includes("旧版·保真未核"))).toBe(true);
  expect(attachments.find(item => item.mediaType === "application/octet-stream")?.name).toBe("ordinary.ics");
  expect((await listMailImports(current)).imports).toMatchObject([{ importId: previous.importId, legacy: true }]);
  expect(await snapshot(current.path)).toEqual(before);
});

test("reextracting the same v2 EML creates a v3 directory and preserves old and current lawyer edits", async () => {
  const current = await workspace();
  const raw = email();
  const previous = await legacyImport(current, raw);
  await writeFile(join(current.path, previous.transcriptPath), "Synthetic old lawyer edits\r\n");
  const oldFiles = await snapshot(current.path);
  const result = await reextractMail(current, previous.importId);
  expect(result.importId).not.toBe(previous.importId);
  expect(result.folder).not.toBe(previous.folder);
  expect(result.notes.some(note => note.includes(previous.importId))).toBe(true);
  for (const [path, digest] of oldFiles) expect(sha256(await readFile(path))).toBe(digest);
  const explanation = JSON.parse(await readFile(join(current.path, result.folder, "解析说明.json"), "utf8"));
  expect(explanation).toMatchObject({ derivationVersion: mailSource.MAIL_DERIVATION_VERSION, previousImportId: previous.importId });
  await writeFile(join(current.path, result.transcriptPath), "Synthetic current lawyer edits\r\n");
  const allFiles = await snapshot(current.path);
  expect((await reextractMail(current, previous.importId)).importId).toBe(result.importId);
  expect(await snapshot(current.path)).toEqual(allFiles);
  const history = (await listMailImports(current)).imports;
  expect(history.find(item => item.importId === previous.importId)?.legacy).toBe(true);
  expect(history.find(item => item.importId === result.importId)?.legacy).toBe(false);
});

test("v2 ordinary attachments are not marked legacy merely because their filename ends in .ics", async () => {
  const current = await workspace();
  const previous = await legacyImport(current, email(false));
  expect((await readCorrespondenceImport(current, previous.importId)).originals).toEqual(previous.originals);
  expect((await listMailImports(current)).imports).toMatchObject([{ importId: previous.importId, legacy: false }]);
});
