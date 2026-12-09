import { expect, test } from "bun:test";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { renderDocxTemplate } from "./render.js";

const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const template = zipSync({
  "[Content_Types].xml": strToU8("<Types/>"),
  "word/document.xml": strToU8(`<w:document xmlns:w="${ns}"><w:body><w:p><w:r><w:t>甲：{{filled}}</w:t></w:r></w:p><w:p><w:r><w:t>乙：{{empty}}</w:t></w:r></w:p></w:body></w:document>`),
});
const text = async (bytes: Uint8Array) => strFromU8(unzipSync(bytes)["word/document.xml"]);

test("empty values keep the placeholder only when one is requested", async () => {
  const values = { filled: "已填", empty: "  " };
  expect(await text(await renderDocxTemplate(template, values, "【待补】"))).toContain("乙：【待补】");
  const plain = await text(await renderDocxTemplate(template, values));
  expect(plain).toContain("甲：已填");
  expect(plain).not.toContain("待补");
});
