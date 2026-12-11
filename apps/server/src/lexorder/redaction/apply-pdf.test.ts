import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import { applyRedactionPdf, readRedactionPdf } from "./apply-pdf.js";

test("lazy PDF assets still read the fixed source and produce a text-free redacted copy", async () => {
  const source = await PDFDocument.create();
  source.setTitle("Synthetic private title");
  source.addPage([300, 200]).drawText("Synthetic secret", { x: 30, y: 120, size: 18 });
  const bytes = await source.save();
  const digest = () => createHash("sha256").update(bytes).digest("hex");
  const originalHash = digest();
  const snapshot = await readRedactionPdf(bytes, "synthetic-redaction");
  const segment = snapshot.segments.find(item => item.source === "pdf-text" && item.text.includes("Synthetic secret"));
  if (!segment) throw new Error("Synthetic source text was not read");
  const start = segment.text.indexOf("Synthetic secret");
  const edits = [{ segmentId: segment.id, start, end: start + "Synthetic secret".length, original: "Synthetic secret", replacement: "[redacted]" }];
  const redacted = await applyRedactionPdf(bytes, snapshot, edits);
  const output = await PDFDocument.load(redacted.bytes);
  expect(output.getPageCount()).toBe(1);
  expect(output.getTitle()).toBe("脱敏副本");
  expect(digest()).toBe(originalHash);
  const renderer = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const loading = renderer.getDocument({ data: redacted.bytes });
  try {
    const pdf = await loading.promise;
    expect((await (await pdf.getPage(1)).getTextContent()).items).toEqual([]);
  } finally { await loading.destroy(); }
  source.addPage([300, 200]);
  await expect(applyRedactionPdf(await source.save(), snapshot, edits)).rejects.toThrow();
}, 15_000);
