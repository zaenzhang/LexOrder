import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { practiceData } from "../resources.js";
import { applyDocxStyle, docxStyleSchema } from "./apply-style.js";

const namespace = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const availableFonts = ["FangSong", "SimHei", "SimSun", "KaiTi"];

for (const paper of [
  { widthMm: 210, heightMm: 297, width: "11906", height: "16838", orientation: "portrait", previous: "landscape" },
  { widthMm: 297, heightMm: 210, width: "16838", height: "11906", orientation: "landscape", previous: "portrait" },
]) {
  test(`applying ${paper.orientation} paper sets consistent dimensions and orientation in every section`, async () => {
    const style = docxStyleSchema.parse(JSON.parse(await readFile(join(practiceData("cn-mainland"), "doc-styles", "court-common.json"), "utf8")));
    const section = `<w:sectPr><w:pgSz w:w="10000" w:h="10000" w:orient="${paper.previous}"/></w:sectPr>`;
    const input = zipSync({
      "[Content_Types].xml": strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
      "word/document.xml": strToU8(`<w:document xmlns:w="${namespace}"><w:body><w:p><w:pPr>${section}</w:pPr><w:r><w:t>合成前节</w:t></w:r></w:p><w:p><w:r><w:t>合成末节</w:t></w:r></w:p>${section}</w:body></w:document>`),
    });
    const output = await applyDocxStyle(input, { ...style, paper: { ...style.paper, widthMm: paper.widthMm, heightMm: paper.heightMm } }, { availableFonts });
    const document = new DOMParser().parseFromString(strFromU8(unzipSync(output.bytes)["word/document.xml"]), "application/xml");
    const sizes = Array.from(document.getElementsByTagNameNS(namespace, "pgSz"));
    expect(sizes).toHaveLength(2);
    for (const size of sizes) {
      expect(size.getAttributeNS(namespace, "w")).toBe(paper.width);
      expect(size.getAttributeNS(namespace, "h")).toBe(paper.height);
      expect(size.getAttributeNS(namespace, "orient")).toBe(paper.orientation);
    }
    expect(Array.from(document.getElementsByTagNameNS(namespace, "t")).map(node => node.textContent)).toEqual(["合成前节", "合成末节"]);
  });
}
