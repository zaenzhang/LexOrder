import { expect, test } from "bun:test";
import { statuteNameKey } from "./statute-catalog.js";

test("a statute name matches whichever quotation marks the source text uses", () => {
  const names = ["关于适用《中华人民共和国星港法》若干问题的解释（二）", "关于适用〈中华人民共和国星港法〉若干问题的解释（二）",
    "关于适用<中华人民共和国星港法>若干问题的解释（二）", "关于适用＜中华人民共和国星港法＞若干问题的解释(二)"];
  expect(new Set(names.map(statuteNameKey)).size).toBe(1);
});
