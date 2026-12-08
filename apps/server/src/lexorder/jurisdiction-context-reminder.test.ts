import { expect, test } from "bun:test";
import { describeLegalContext } from "./jurisdiction-map.js";

test("the actual legal-context reminder keeps forum, governing law, comparison and the legal date separate", () => {
  const text = describeLegalContext({ version: 1, forum: "DE", governingLaw: ["cn-mainland"], comparative: ["GB-EW"], asOf: "2025-03-01", history: [] });
  expect(text).toContain("本案法院地：德国");
  expect(text).toContain("准据法：中国内地");
  expect(text).toContain("比较法参考：英格兰和威尔士");
  expect(text).toContain("法律基准日：2025-03-01");
  expect(text).toContain("原文提取不得用本案设置补全缺项");
  expect(text).toContain("在交付稿中写明实际采用的法院地、准据法、比较用途与法律基准日");
});

test("an unset matter remains explicitly unknown in the reminder instead of inheriting a language or mainland default", () => {
  const text = describeLegalContext({ version: 1, forum: null, governingLaw: [], comparative: [], asOf: null, history: [] });
  expect(text).toContain("本案法院地：未设置");
  expect(text).toContain("准据法：未设置");
  expect(text).toContain("法律基准日：未设置，待确认");
  expect(text).not.toContain("中国内地");
});
