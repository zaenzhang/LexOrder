import { expect, test } from "bun:test";
import { detectSensitiveValues } from "./detectors.js";

// Every value below is synthetic.
test("a labelled WeChat ID is found", () => {
  const text = "联系人周某，微信号：zhoumu_test，邮箱 zhou@chengchuan-test.example。";
  const found = detectSensitiveValues(text).filter(item => item.kind === "wechat").map(item => text.slice(item.start, item.end));
  expect(found).toEqual(["zhoumu_test"]);
  expect(detectSensitiveValues("我们微信上聊过这件事。").some(item => item.kind === "wechat")).toBe(false);
});
