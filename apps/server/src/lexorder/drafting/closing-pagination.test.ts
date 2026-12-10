import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DOMParser, type Document, type Element } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { practiceData } from "../resources.js";
import { applyDocxStyle, docxStyleSchema } from "./apply-style.js";
import { renderDocxTemplate } from "./render.js";

const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const fonts = ["FangSong", "SimHei", "SimSun", "KaiTi", "FZXiaoBiaoSong-B05S"];
const signer = "合成原告角色（无真实签章）";
const closing = "具状人（自然人签名；单位盖章并由法定代表人或主要负责人签名）：" + signer;

async function style(id = "court-common") {
  return docxStyleSchema.parse(JSON.parse(await readFile(join(practiceData("cn-mainland"), "doc-styles", id + ".json"), "utf8")));
}
function parse(bytes: Uint8Array, part = "word/document.xml"): Document {
  return new DOMParser().parseFromString(strFromU8(unzipSync(bytes)[part]), "application/xml");
}
function paragraphs(doc: Document) { return Array.from(doc.getElementsByTagNameNS(ns, "p")); }
function text(paragraph: Element) { return Array.from(paragraph.getElementsByTagNameNS(ns, "t")).map(node => node.textContent).join(""); }
function property(paragraph: Element, name: string): string | undefined {
  return paragraph.getElementsByTagNameNS(ns, "pPr")[0]?.getElementsByTagNameNS(ns, name)[0]?.getAttributeNS(ns, "val") ?? undefined;
}

for (const id of ["court-common", "gbt9704"]) {
  test(`the actual civil complaint template keeps the full signer and date together in ${id}`, async () => {
    const template = await readFile(join(practiceData("cn-mainland"), "templates", "civil-complaint-elements.docx"));
    const rendered = await renderDocxTemplate(template, {
      cause: "买卖合同纠纷（合成）", court: "合成演练法院（不存在）",
      plaintiffs: [{ name: "合成甲方贸易有限公司（虚构）", details: "合成主体；无真实地址、联系人或电话。" }],
      defendants: [{ name: "合成乙方科技有限公司（虚构）", details: "合成主体；无真实地址、联系人或电话。" }],
      claims: [{ content: "请求支付合成设备货款余额。", amount: "40000.00" }],
      facts: "合成合同于2026年9月10日签订，9月20日交货。总价120000元，三次付款合计80000元，合成余额40000元。",
      legalBasis: "演练引用《中华人民共和国民法典》第五百零九条。适用性待律师核对。", signer, date: "2026-12-07",
    });
    const layout = await style(id);
    const output = await applyDocxStyle(rendered, layout, { availableFonts: fonts });
    const before = paragraphs(parse(rendered)), after = paragraphs(parse(output.bytes));
    expect(after.map(text)).toEqual(before.map(text));
    const signature = after.find(paragraph => text(paragraph) === closing);
    const date = after.find(paragraph => text(paragraph) === "2026-12-07");
    if (!signature || !date) throw new Error("Actual template's full closing paragraphs were lost");
    expect(property(signature, "pStyle")).toBe("LexorderSignature");
    expect(property(date, "pStyle")).toBe("LexorderSignature");
    expect(property(signature, "keepLines")).toBe("1");
    expect(property(date, "keepLines")).toBe("1");
    expect(property(signature, "keepNext")).toBe("1");
    expect(property(date, "keepNext")).toBe("0");
    const spacing = signature.getElementsByTagNameNS(ns, "spacing")[0];
    expect(spacing.getAttributeNS(ns, "line")).toBe(String(layout.paragraphs.signature.linePt * 20));
    expect(spacing.getAttributeNS(ns, "lineRule")).toBe("exact");
    expect(signature.getElementsByTagNameNS(ns, "sz")[0].getAttributeNS(ns, "val")).toBe(String(layout.paragraphs.signature.sizePt * 2));
    expect(output.fonts.signature).toBe("FangSong");
    const definitions = Array.from(parse(output.bytes, "word/styles.xml").getElementsByTagNameNS(ns, "style"));
    const signatureStyle = definitions.find(definition => definition.getAttributeNS(ns, "styleId") === "LexorderSignature");
    if (!signatureStyle) throw new Error("Missing native signature style");
    expect(property(signatureStyle, "keepLines")).toBe("1");
    const pPr = signature.getElementsByTagNameNS(ns, "pPr")[0];
    const order = Array.from(pPr.childNodes).filter(node => node.nodeType === 1).map(node => node.localName);
    expect(order.indexOf("keepNext")).toBeLessThan(order.indexOf("keepLines"));
    expect(order.indexOf("keepLines")).toBeLessThan(order.indexOf("spacing"));
  });
}

const signature = (value: string) => `<w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:t>${value}</w:t></w:r></w:p>`;
const namedSignature = (value: string) => `<w:p><w:pPr><w:pStyle w:val="LexorderSignature"/></w:pPr><w:r><w:t>${value}</w:t></w:r></w:p>`;
const bodyParagraph = (value: string) => `<w:p><w:r><w:t>${value}</w:t></w:r></w:p>`;
async function applyBody(body: string) {
  const bytes = zipSync({
    "[Content_Types].xml": strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
    "word/document.xml": strToU8(`<w:document xmlns:w="${ns}"><w:body>${body}</w:body></w:document>`),
  });
  return paragraphs(parse((await applyDocxStyle(bytes, await style(), { availableFonts: fonts })).bytes));
}

test("a closing chain stops before ordinary text, a blank paragraph and a table boundary", async () => {
  const result = await applyBody(signature("签名一") + signature("日期一") + bodyParagraph("后续附件说明")
    + signature("签名单段") + bodyParagraph("") + signature("日期不跨空段")
    + '<w:tbl><w:tr><w:tc>' + bodyParagraph("附表") + '</w:tc></w:tr></w:tbl>');
  expect(result.map(text)).toEqual(["签名一", "日期一", "后续附件说明", "签名单段", "", "日期不跨空段", "附表"]);
  expect(result.map(paragraph => property(paragraph, "keepNext"))).toEqual(["1", "0", undefined, "0", undefined, "0", undefined]);
  expect(result.map(paragraph => property(paragraph, "keepLines"))).toEqual(["1", "1", undefined, "1", undefined, "1", undefined]);
});

test("adjacent signatures stay in their own table cell and a closing at document end has no following dependency", async () => {
  const result = await applyBody('<w:tbl><w:tr><w:tc>' + namedSignature("同格签名") + namedSignature("同格日期")
    + '</w:tc><w:tc>' + namedSignature("另一格签名") + '</w:tc><w:tc>' + signature("普通表格右对齐文字")
    + '</w:tc></w:tr></w:tbl>' + signature("末尾签名") + '<w:sectPr/>');
  expect(result.map(paragraph => property(paragraph, "keepNext"))).toEqual(["1", "0", "0", undefined, "0"]);
  expect(result.map(paragraph => property(paragraph, "keepLines"))).toEqual(["1", "1", "1", undefined, "1"]);
});
