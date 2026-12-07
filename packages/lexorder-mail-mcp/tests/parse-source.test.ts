import { expect, test } from "bun:test";
import { attachmentBytes, isCalendarAttachmentMime, parseMailSource, MAIL_DERIVATION_VERSION } from "../src/parse-source.js";

const calendarBytes = Buffer.from("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nSUMMARY:Caf\u00e9\r\nEND:VCALENDAR\r\n\r\n\r\n", "latin1");
const ordinaryBytes = Buffer.from([0, 255, 233, 13, 10, 13, 10, 128]);

function email(mimeType: string) {
  return Buffer.from([
    "From: sender@example.invalid", "To: recipient@example.invalid", "Subject: Synthetic calendar attachment",
    "Date: Mon, 7 Dec 2026 08:00:00 +0000", "MIME-Version: 1.0", 'Content-Type: multipart/mixed; boundary="synthetic-mail"', "",
    "--synthetic-mail", "Content-Type: text/plain", "", "Synthetic body", "",
    "--synthetic-mail", `Content-Type: ${mimeType}; charset=iso-8859-1`,
    'Content-Disposition: attachment; filename="calendar.ics"', "Content-Transfer-Encoding: base64", "", calendarBytes.toString("base64"), "",
    "--synthetic-mail", "Content-Type: application/octet-stream", 'Content-Disposition: attachment; filename="ordinary.bin"',
    "Content-Transfer-Encoding: base64", "", ordinaryBytes.toString("base64"), "", "--synthetic-mail--", "",
  ].join("\r\n"));
}

test.each(["TeXt/CaLeNdAr", "APPLICATION/ICS"])("%s binary parser output is identified as a converted calendar copy", async mimeType => {
  const { mail } = await parseMailSource(email(mimeType));
  const calendar = mail.attachments.find(item => item.filename === "calendar.ics");
  const ordinary = mail.attachments.find(item => item.filename === "ordinary.bin");
  if (!calendar || !ordinary) throw new Error("Expected both synthetic attachments");
  const converted = attachmentBytes(calendar);
  expect(converted.byteStatus).toBe("converted");
  expect(converted.note).toContain("完整 EML");
  expect(converted.bytes.equals(calendarBytes)).toBe(false);
  expect(converted.bytes.toString("utf8")).toBe("BEGIN:VCALENDAR\nVERSION:2.0\nSUMMARY:Caf\u00e9\nEND:VCALENDAR\n");
  const preserved = attachmentBytes(ordinary);
  expect(preserved.byteStatus).toBe("original");
  expect(preserved.note).toBeUndefined();
  expect(preserved.bytes).toEqual(ordinaryBytes);
});

test("calendar MIME classification handles case and parameters without trusting filenames or binary return types", async () => {
  const { mail } = await parseMailSource(email("text/calendar"));
  const attachment = mail.attachments[0];
  if (!attachment) throw new Error("Expected a calendar attachment");
  const bytes = new Uint8Array([65, 13, 10]);
  for (const mimeType of [" Text/Calendar ; charset=windows-1252", "APPLICATION/ICS; method=REQUEST"]) {
    expect(isCalendarAttachmentMime(mimeType)).toBe(true);
    expect(attachmentBytes({ ...attachment, mimeType, content: bytes }).byteStatus).toBe("converted");
    expect(attachmentBytes({ ...attachment, mimeType, content: bytes.buffer }).byteStatus).toBe("converted");
  }
  const ordinary = attachmentBytes({ ...attachment, mimeType: "application/octet-stream", filename: "calendar.ics", content: bytes });
  expect(ordinary.byteStatus).toBe("original");
  expect(ordinary.bytes).toEqual(Buffer.from(bytes));
  expect(MAIL_DERIVATION_VERSION).toBe("lexorder-mail-v3-postal-mime-4.0.5");
});

test("string attachment fallback still declares conversion and decodes its supplied representation", async () => {
  const { mail } = await parseMailSource(email("text/calendar"));
  const attachment = mail.attachments[0];
  if (!attachment) throw new Error("Expected an attachment");
  const base64 = attachmentBytes({ ...attachment, mimeType: "application/octet-stream", content: ordinaryBytes.toString("base64"), encoding: "base64" });
  expect(base64.byteStatus).toBe("converted");
  expect(base64.bytes).toEqual(ordinaryBytes);
  const utf8 = attachmentBytes({ ...attachment, mimeType: "text/plain", content: "Synthetic text", encoding: "utf8" });
  expect(utf8.byteStatus).toBe("converted");
  expect(utf8.bytes.toString()).toBe("Synthetic text");
});
