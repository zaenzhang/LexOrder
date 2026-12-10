import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { importMail, reextractMail } from "./import.js";
import { listMailImports, readCorrespondenceImport, sha256 } from "./materials.js";
import { compactLocalDate } from "../local-time.js";

const temporary: string[] = [];
afterEach(async () => {
  for (const root of temporary.splice(0)) await rm(root, { recursive: true, force: true });
});

async function workspace() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-tests-a-mail-"));
  temporary.push(root);
  const current = { path: join(root, "case-support"), contentPath: join(root, "case-materials") };
  await Promise.all([mkdir(current.path), mkdir(current.contentPath)]);
  return current;
}

function email(options: { body?: string; html?: boolean; date?: string } = {}) {
  return Buffer.from([
    "From: sender@example.invalid", "To: recipient@example.invalid", "Subject: Synthetic case mail",
    `Date: ${options.date ?? "Mon, 7 Dec 2026 08:00:00 +0000"}`,
    "Message-ID: <synthetic-tests-a@example.invalid>", "MIME-Version: 1.0",
    `Content-Type: text/${options.html ? "html" : "plain"}; charset=utf-8`, "Content-Transfer-Encoding: 8bit", "",
    options.body ?? "Synthetic body A", "",
  ].join("\r\n"));
}

test("concurrent EML imports publish one immutable batch and preserve subsequent lawyer edits", async () => {
  const current = await workspace();
  const raw = email(), input = { rawBase64: raw.toString("base64"), originalName: "synthetic.eml" };
  let renders = 0;
  const options = { renderTranscriptPdf: async () => { renders++; throw new Error("Synthetic renderer unavailable"); } };
  const results = await Promise.all(Array.from({ length: 3 }, () => importMail(current, input, options)));
  const first = results[0];
  if (!first) throw new Error("Expected a synthetic mail import");
  expect(new Set(results.map(result => result.importId)).size).toBe(1);
  expect(renders).toBe(1);
  expect(first.folder).toBe(`邮件导入/Synthetic case mail-${compactLocalDate(first.createdAt)}`);
  expect(await readdir(join(current.contentPath, "邮件导入"))).toEqual([first.folder.slice("邮件导入/".length)]);
  const original = first.originals.find(item => item.role === "message");
  if (!original) throw new Error("Expected the preserved synthetic EML");
  expect(await readFile(join(current.contentPath, original.path))).toEqual(raw);
  expect(original.sha256).toBe(sha256(raw));
  await writeFile(join(current.contentPath, first.transcriptPath), "Synthetic lawyer edits\n");
  expect((await importMail(current, input, options)).importId).toBe(first.importId);
  expect(await readFile(join(current.contentPath, first.transcriptPath), "utf8")).toBe("Synthetic lawyer edits\n");
  expect((await listMailImports(current)).imports).toMatchObject([{ importId: first.importId, legacy: false }]);
  expect(renders).toBe(1);
});

test("identical EML bytes in two cases keep their own mailbox provenance and history", async () => {
  const firstCase = await workspace(), secondCase = await workspace();
  const rawBase64 = email().toString("base64");
  const firstSource = { accountId: "00000000-0000-4000-8000-000000000001", mailbox: "INBOX", uidValidity: "10", uid: 1 };
  const secondSource = { accountId: "00000000-0000-4000-8000-000000000002", mailbox: "Archive", uidValidity: "20", uid: 2 };
  const first = await importMail(firstCase, { rawBase64, source: firstSource });
  expect((await listMailImports(secondCase)).imports).toEqual([]);
  await expect(readCorrespondenceImport(secondCase, first.importId)).rejects.toMatchObject({ status: 404, code: "lexorder_correspondence_missing" });
  const second = await importMail(secondCase, { rawBase64, source: secondSource });
  expect(second.importId).toBe(first.importId);
  expect((await readCorrespondenceImport(firstCase, first.importId)).mail).toMatchObject(firstSource);
  expect((await readCorrespondenceImport(secondCase, second.importId)).mail).toMatchObject(secondSource);
  await writeFile(join(firstCase.contentPath, first.transcriptPath), "Only synthetic case A\n");
  expect(await readFile(join(secondCase.contentPath, second.transcriptPath), "utf8")).not.toContain("Only synthetic case A");
});

test("noncanonical base64 is rejected before parsing or publishing an EML", async () => {
  const current = await workspace();
  // Zh== decodes to the same byte as Zg==, but has nonzero unused padding bits.
  await expect(importMail(current, { rawBase64: "Zh==" })).rejects.toMatchObject({ status: 400, code: "lexorder_correspondence_file" });
  expect(await readdir(current.path)).toEqual([]);
  expect(await readdir(current.contentPath)).toEqual([]);
});

test("HTML-only EML extracts visible text without scripts or remote embeds and retains the original bytes", async () => {
  const current = await workspace();
  const raw = email({ html: true, body: '<html><head><title>hidden-title</title><style>hidden-style</style></head><body><p>Synthetic A &amp; B</p><script>hidden-script</script><iframe src="https://example.invalid/frame">hidden-frame</iframe><div>Second line</div></body></html>' });
  const result = await importMail(current, { rawBase64: raw.toString("base64") });
  const text = result.records[0]?.text;
  expect(text).toContain("Synthetic A & B");
  expect(text).toContain("Second line");
  for (const hidden of ["hidden-title", "hidden-style", "hidden-script", "hidden-frame"]) expect(text).not.toContain(hidden);
  expect(result.notes.some(note => note.includes("HTML 正文已提取为文字"))).toBe(true);
  const original = result.originals.find(item => item.role === "message");
  if (!original) throw new Error("Expected the complete HTML EML source");
  expect(await readFile(join(current.contentPath, original.path))).toEqual(raw);
});

test("an RFC822 date without a usable timezone stays unconfirmed in mail and chronology", async () => {
  const current = await workspace();
  const result = await importMail(current, { rawBase64: email({ date: "Mon, 7 Dec 2026 08:00:00" }).toString("base64") });
  expect(result.mail).toMatchObject({ date: null, dateText: "Mon, 7 Dec 2026 08:00:00" });
  expect(result.records[0]?.sentAt).toBeNull();
  expect(result.chronologyCandidates[0]?.occurredAt).toBeNull();
  expect(result.notes.some(note => note.includes("时区"))).toBe(true);
});

test("re-extraction refuses a same-length EML mutation and leaves the stored metadata and edited bytes intact", async () => {
  const current = await workspace();
  const raw = email();
  const imported = await importMail(current, { rawBase64: raw.toString("base64") });
  const original = imported.originals.find(item => item.role === "message");
  if (!original) throw new Error("Expected the preserved EML");
  const metadataPath = join(current.path, ".legalwork", "lexorder", "correspondence", `${imported.importId}.json`);
  const before = await readFile(metadataPath);
  const modified = Buffer.from(raw.toString("utf8").replace("Synthetic body A", "Synthetic body B"));
  expect(modified.byteLength).toBe(raw.byteLength);
  expect(sha256(modified)).not.toBe(original.sha256);
  await writeFile(join(current.contentPath, original.path), modified);
  await expect(reextractMail(current, imported.importId)).rejects.toMatchObject({ status: 409, code: "lexorder_mail_original_changed" });
  expect(await readFile(metadataPath)).toEqual(before);
  expect(await readFile(join(current.contentPath, original.path))).toEqual(modified);
  expect(await readdir(join(current.contentPath, "邮件导入"))).toEqual([imported.folder.slice("邮件导入/".length)]);
});

test("re-extraction reports a missing EML without removing the remaining transcript or import history", async () => {
  const current = await workspace();
  const imported = await importMail(current, { rawBase64: email().toString("base64") });
  const original = imported.originals.find(item => item.role === "message");
  if (!original) throw new Error("Expected the preserved EML");
  const transcript = await readFile(join(current.contentPath, imported.transcriptPath));
  await rm(join(current.contentPath, original.path));
  await expect(reextractMail(current, imported.importId)).rejects.toMatchObject({ status: 409, code: "lexorder_mail_original_missing" });
  expect(await readFile(join(current.contentPath, imported.transcriptPath))).toEqual(transcript);
  expect((await listMailImports(current)).imports).toMatchObject([{ importId: imported.importId }]);
});
