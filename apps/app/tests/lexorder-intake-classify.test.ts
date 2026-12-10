import { expect, test } from "bun:test";
import { classifyIntakeText, isMailFile, pastedTextFileName } from "../src/lexorder/intake/classify";

test("a court SMS is recognised by its signature, case number or typical words", () => {
  expect(classifyIntakeText("【合成市虚构区人民法院】（2027）浙0101民初88号，本院定于2027年1月12日09时30分开庭。")).toBe("sms");
  expect(classifyIntakeText("您的案件（2027）浙0101民初88号有新文书，请查收。")).toBe("sms");
  expect(classifyIntakeText("请于收到传票后按时到庭。")).toBe("sms");
});

test("several lines with a speaker and a full time are a chat transcript, even when they mention 开庭", () => {
  expect(classifyIntakeText([
    "虚构甲 2027-01-05 10:12",
    "下周开庭的材料准备好了吗",
    "虚构乙 2027-01-05 10:15",
    "明天发你",
  ].join("\n"))).toBe("chat");
  expect(classifyIntakeText("[2027年1月5日 10:12] 虚构甲：你好\n[2027年1月5日 10:13] 虚构乙：收到")).toBe("chat");
});

test("other text, and long documents that mention a case number, are saved as text", () => {
  expect(classifyIntakeText("合同约定的交货日期为2027年3月1日，买方应在验收后十日内付款。")).toBe("text");
  expect(classifyIntakeText("虚构判决书正文（2027）浙0101民初88号。" + "本院经审理查明，".repeat(300))).toBe("text");
  expect(classifyIntakeText("虚构甲 2027-01-05 10:12\n只有一行带时间")).toBe("text");
});

test("mail files and pasted text names", () => {
  expect(isMailFile("虚构来函.EML")).toBe(true);
  expect(isMailFile("虚构合同.pdf")).toBe(false);
  expect(pastedTextFileName(new Date(2027, 0, 5, 9, 3, 7))).toBe("粘贴的文字（2027年01月05日09时03分07秒）.txt");
});
