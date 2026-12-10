import { expect, test } from "bun:test";
import { extractCitations, loadCitationGrammar } from "./extract.js";

test("a quotation that follows the article after a bare comma is compared, a short quoted name is not", async () => {
  const grammar = await loadCitationGrammar();
  const quote = "买受人怠于通知的，视为标的物的数量或者质量符合约定。";
  const read = (text: string) => extractCitations({ text }, ["民法典"], grammar).flatMap(item => item.kind === "statute" ? [item.quote] : []);
  expect(read(`根据《民法典》第六百二十一条，“${quote}”`)).toEqual([quote]);
  expect(read("根据《民法典》第五百七十七条，“远岫公司”应当承担违约责任。")).toEqual([undefined]);
});
