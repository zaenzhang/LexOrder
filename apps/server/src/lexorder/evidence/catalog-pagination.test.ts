import { afterEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import { EvidenceBundleMapSchema } from "@legalwork/types/lexorder-evidence";
import { listDocumentTemplates, restyleDocument } from "../drafting/service.js";
import { writeLegalContext } from "../legal-context-store.js";
import { evidenceExportNames } from "./bundle-map.js";
import { evidenceCatalogRows, renderEvidenceCatalog } from "./catalog-export.js";
import { renderEvidenceCatalogXlsx } from "./catalog-xlsx.js";

const namespace = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const exportId = "20261209T052419754Z-8f2d5df6-04ec-45c6-8356-16168a2aa8fc";
const folder = "证据导出/20261209-第1次";
const roots: string[] = [];
const hash = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
afterEach(async () => { for (const root of roots.splice(0)) {
  if (resolve(dirname(root)) !== resolve(tmpdir()) || !basename(root).startsWith("catalog-pagination-")) throw new Error("Unsafe fixture cleanup");
  await rm(root, { recursive: true, force: true });
} });

function map() {
  let page = 1;
  return EvidenceBundleMapSchema.parse({ version: 1, exportId, createdAt: "2026-12-09T05:24:19.754Z", listRevision: 4,
    pageCount: 8, pageNumberPosition: "center", pdfPath: `${folder}/${evidenceExportNames.pdf}`,
    catalogPath: `${folder}/${evidenceExportNames.word}`, excelPath: `${folder}/${evidenceExportNames.excel}`, mapPath: `${folder}/${evidenceExportNames.map}`,
    matter: { version: 1, caseNumber: "（2026）合成民初0001号", court: "合成演练法院（不存在）", cause: "合成合同纠纷", instance: "一审", judge: "合成审判角色", lawyer: "合成律师角色", parties: [] },
    entries: [2, 1, 3, 1, 1].map((pageCount, index) => {
      const startPage = page; page += pageCount;
      return { id: `synthetic-${index}`, path: `source-${index}.pdf`, name: `合成材料${index + 1}`,
        source: "人为绘制的合成材料，供本机分页回归。", purpose: index === 4 ? "证明买受人认可收货，并在演练中承认尚欠40,000元。完整保留末条文字。" : "合成证明目的，全文保留供律师核对。",
        group: "合同与履行", isOriginal: index === 1 ? null : false, sha256: hash(`synthetic-${index}`), byteLength: 1,
        pageCount, startPage, endPage: page - 1, pages: Array.from({ length: pageCount }, (_, offset) => ({ sourcePage: offset + 1, bundlePage: startPage + offset })) };
    }),
  });
}
function parse(bytes: Uint8Array) { return new DOMParser().parseFromString(strFromU8(unzipSync(bytes)["word/document.xml"]), "application/xml"); }
function rowState(bytes: Uint8Array) {
  const doc = parse(bytes), rows = Array.from(doc.getElementsByTagNameNS(namespace, "tr"));
  return { rows, text: Array.from(doc.getElementsByTagNameNS(namespace, "t")).map(node => node.textContent),
    cells: rows.map(row => Array.from(row.getElementsByTagNameNS(namespace, "tc")).map(cell =>
      Array.from(cell.getElementsByTagNameNS(namespace, "t")).map(node => node.textContent).join("\n"))) };
}
function legacyCatalog() {
  const bytes = renderEvidenceCatalog(map()).bytes, parts = unzipSync(bytes), doc = parse(bytes);
  for (const flag of Array.from(doc.getElementsByTagNameNS(namespace, "cantSplit"))) flag.parentNode?.removeChild(flag);
  parts["word/document.xml"] = strToU8(new XMLSerializer().serializeToString(doc));
  return zipSync(parts);
}
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "catalog-pagination-")); roots.push(root);
  const workspace = { path: root }, batch = join(root, folder), saved = map(), word = legacyCatalog();
  await mkdir(batch, { recursive: true });
  const pdf = await PDFDocument.create(); for (let index = 0; index < 8; index++) pdf.addPage();
  await Promise.all([writeFile(join(root, saved.catalogPath), word), writeFile(join(root, saved.excelPath ?? ""), renderEvidenceCatalogXlsx(saved)),
    writeFile(join(root, saved.pdfPath), await pdf.save()), writeFile(join(root, saved.mapPath), JSON.stringify(saved))]);
  await writeLegalContext(root, "cn-mainland");
  const catalog = await listDocumentTemplates(workspace);
  const input = (styleId = "court-common") => {
    const style = catalog.styles.find(item => item.id === styleId); if (!style) throw new Error("Missing existing document style");
    return { sourcePath: saved.catalogPath, expectedSha256: hash(word), evidenceCatalogExportId: exportId,
      resourceVersion: catalog.resourceVersion, styleId, styleVersion: style.version };
  };
  const batchHashes = () => Promise.all(Object.values(evidenceExportNames).map(async name => hash(await readFile(join(batch, name)))));
  return { root, workspace, saved, word, input, batchHashes };
}

test("new evidence catalogs keep every complete row together and retain their repeated header and frozen page ranges", () => {
  const saved = map(), state = rowState(renderEvidenceCatalog(saved).bytes);
  expect(state.rows).toHaveLength(6);
  for (const row of state.rows) expect(row.getElementsByTagNameNS(namespace, "cantSplit").length).toBe(1);
  expect(state.rows[0].getElementsByTagNameNS(namespace, "tblHeader").length).toBe(1);
  expect(state.rows.slice(1).every(row => !row.getElementsByTagNameNS(namespace, "tblHeader").length)).toBe(true);
  expect(state.cells.slice(1)).toEqual(evidenceCatalogRows(saved));
});

for (const styleId of ["court-common", "gbt9704"]) test(`the actual ${styleId} restyle repairs an old verified catalog without changing any frozen batch file or text`, async () => {
  const local = await fixture(), before = rowState(local.word), originalHashes = await local.batchHashes();
  expect(before.rows.every(row => !row.getElementsByTagNameNS(namespace, "cantSplit").length)).toBe(true);
  const result = await restyleDocument(local.workspace, local.input(styleId)), bytes = await readFile(join(local.root, result.relativePath)), after = rowState(bytes);
  expect(after.text).toEqual(before.text);
  expect(after.cells).toEqual(before.cells);
  for (const row of after.rows) expect(row.getElementsByTagNameNS(namespace, "cantSplit").length).toBe(1);
  expect(after.rows[0].getElementsByTagNameNS(namespace, "tblHeader").length).toBe(1);
  expect(hash(bytes)).toBe(result.sha256);
  expect(await local.batchHashes()).toEqual(originalHashes);
  const again = await restyleDocument(local.workspace, { sourcePath: result.relativePath, expectedSha256: result.sha256, styleId });
  expect(rowState(await readFile(join(local.root, again.relativePath))).rows.every(row => row.getElementsByTagNameNS(namespace, "cantSplit").length === 1)).toBe(true);
});

test("ordinary document restyling preserves its existing table split policy", async () => {
  const local = await fixture(), input = local.input();
  const { evidenceCatalogExportId: _catalogIdentity, ...ordinary } = input;
  const result = await restyleDocument(local.workspace, ordinary), after = rowState(await readFile(join(local.root, result.relativePath)));
  expect(after.text).toEqual(rowState(local.word).text);
  expect(after.rows.every(row => !row.getElementsByTagNameNS(namespace, "cantSplit").length)).toBe(true);
});

test("catalog policy rejects missing, mismatched and foreign batch identities before creating a copy", async () => {
  const local = await fixture(), other = await fixture(), originalHashes = await local.batchHashes(), before = await readdir(local.root);
  await expect(restyleDocument(local.workspace, { ...local.input(), evidenceCatalogExportId: "../other-case" })).rejects.toThrow();
  await expect(restyleDocument(local.workspace, { ...local.input(), evidenceCatalogExportId: "missing-batch" })).rejects.toMatchObject({ status: 409, code: "lexorder_evidence_catalog_identity" });
  await writeFile(join(local.root, "ordinary.docx"), local.word);
  await expect(restyleDocument(local.workspace, { ...local.input(), sourcePath: "ordinary.docx" })).rejects.toMatchObject({ status: 409, code: "lexorder_evidence_catalog_identity" });
  await rm(join(local.root, "ordinary.docx"));
  await writeFile(join(local.root, local.saved.mapPath), JSON.stringify({ ...local.saved, catalogPath: join(other.root, other.saved.catalogPath) }));
  await expect(restyleDocument(local.workspace, local.input())).rejects.toMatchObject({ status: 403, code: "file_access_denied" });
  await writeFile(join(local.root, local.saved.mapPath), JSON.stringify({ ...local.saved, mapPath: "another-map.json" }));
  await expect(restyleDocument(local.workspace, local.input())).rejects.toMatchObject({ status: 409, code: "lexorder_evidence_catalog_identity" });
  await writeFile(join(local.root, local.saved.mapPath), JSON.stringify({ ...local.saved, exportId: "another-batch" }));
  await expect(restyleDocument(local.workspace, local.input())).rejects.toMatchObject({ status: 409, code: "lexorder_evidence_catalog_identity" });
  await writeFile(join(local.root, local.saved.mapPath), JSON.stringify(local.saved));
  await expect(restyleDocument(local.workspace, { ...local.input(), expectedSha256: "b".repeat(64) })).rejects.toMatchObject({ status: 409, code: "source_changed" });
  expect(await readdir(local.root)).toEqual(before);
  expect(await local.batchHashes()).toEqual(originalHashes);
});
