import { expect, test } from "bun:test";
import { searchBundledStatuteText } from "./statute-library.js";

test("C-01: a keyword finds current articles in the statutes shipped with the app", async () => {
  const hits = await searchBundledStatuteText(["违约责任", "继续履行"], 50);
  expect(hits.some(hit => hit.title === "中华人民共和国民法典" && hit.label === "第五百七十七条")).toBe(true);
  expect(await searchBundledStatuteText(["不存在的合成词语组合"], 5)).toEqual([]);
});
