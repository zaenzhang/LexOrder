import { expect, test } from "bun:test";
import { ApiError } from "../../errors.js";
import { bindWechatRecords, parseWechatJson, parseWechatText, parseWechatXml } from "./parse.js";

function expectApiError(action: () => unknown, status: number, code: string) {
  let caught: unknown;
  try { action(); } catch (error) { caught = error; }
  expect(caught).toBeInstanceOf(ApiError);
  expect(caught).toMatchObject({ status, code });
}

test("text headers preserve source lines and leave an unstated timezone unresolved", () => {
  const records = parseWechatText([
    "合成甲 2026-12-07 08:00: 首行", "  第二行保留空格  ",
    "2026-12-07 09:00 +00:00 合成乙: 回复",
  ].join("\r\n"));
  expect(records).toHaveLength(2);
  expect(records[0]).toMatchObject({ speaker: "合成甲", sentAt: null,
    sentAtText: "2026-12-07 08:00", text: "首行\n  第二行保留空格  ", lineStart: 1, lineEnd: 2 });
  expect(records[0]?.notes.some(note => note.includes("未注明时区"))).toBe(true);
  expect(records[1]).toMatchObject({ speaker: "合成乙", sentAt: "2026-12-07T09:00:00+00:00",
    text: "回复", lineStart: 3, lineEnd: 3 });
  expect(records[1]?.notes.some(note => note.includes("未注明时区"))).toBe(false);
});

test("a timestamp mentioned in prose does not invent a speaker or a message header", () => {
  const text = "会议将在 2026-12-07 08:00 后开始。\n这是合成材料中的说明。";
  expect(parseWechatText(text)).toMatchObject([{ speaker: null, sentAt: null, sentAtText: "",
    text, lineStart: 1, lineEnd: 2 }]);
  expect(parseWechatText(" \r\n\t")).toEqual([]);
});

test("a standalone timestamp may use the immediately following explicit speaker label", () => {
  const [record] = parseWechatText("2026-12-07 08:00\n合成甲：第一行\n第二行");
  expect(record).toMatchObject({ speaker: "合成甲", text: "第一行\n第二行", lineStart: 1, lineEnd: 3 });
  expect(record?.notes.some(note => note.startsWith("发言人未识别"))).toBe(false);
});

test("JSON aliases and numeric Unix units retain original timestamps without guessing missing identities", () => {
  const records = parseWechatJson(JSON.stringify({ msgList: [
    { sender: { displayName: "合成甲" }, timestamp: 1704067200, content: "秒" },
    { from: "合成乙", createTime: 1704067200000, message: "毫秒" },
    { content: { image: "https://example.invalid/synthetic.png" } },
  ] }));
  expect(records[0]).toMatchObject({ speaker: "合成甲", sentAt: "2024-01-01T00:00:00.000Z",
    sentAtText: "1704067200", text: "秒", entryIndex: 0 });
  expect(records[1]).toMatchObject({ speaker: "合成乙", sentAt: "2024-01-01T00:00:00.000Z",
    sentAtText: "1704067200000", text: "毫秒", entryIndex: 1 });
  expect(records[2]).toMatchObject({ speaker: null, sentAt: null, entryIndex: 2 });
  expect(records[2]?.text).toContain("非文字消息");
  expect(records[2]?.notes.some(note => note.includes("外部媒体地址没有下载"))).toBe(true);
});

test("JSON and XML preserve explicit offsets and leave a missing timezone unconfirmed", () => {
  const json = parseWechatJson('[{"time":"2026-12-07 08:00","text":"unknown zone"},{"time":"2026-12-07T08:00:00-05:00","text":"stated zone"}]');
  expect(json.map(record => record.sentAt)).toEqual([null, "2026-12-07T08:00:00-05:00"]);
  expect(json[0]?.sentAtText).toBe("2026-12-07 08:00");
  const xml = parseWechatXml('<record><message><time>2026-12-07 08:00</time><text>unknown zone</text></message></record>');
  expect(xml[0]?.sentAt).toBeNull();
  expect(xml[0]?.sentAtText).toBe("2026-12-07 08:00");
});

test.each(["2026-02-30 12:00", "2026-12-07 25:00", "昨天 08:00"])(
  "invalid or incomplete time %s is preserved for review instead of being normalized", time => {
    const [record] = parseWechatJson(JSON.stringify([{ speaker: "合成甲", time, text: "待核时间" }]));
    expect(record).toMatchObject({ sentAt: null, sentAtText: time });
    expect(record?.notes.length).toBeGreaterThan(0);
  },
);

test.each([
  { input: "[", code: "lexorder_wechat_json" },
  { input: "{}", code: "lexorder_wechat_json_format" },
  { input: "[null]", code: "lexorder_wechat_message" },
])("malformed JSON input $input has its actionable error code", ({ input, code }) => {
  expectApiError(() => parseWechatJson(input), 422, code);
});

test("nested forward messages keep order and reject a ninth nested level", () => {
  const records = parseWechatJson(JSON.stringify([{ speaker: "合成转发者", messages: [
    { speaker: "合成甲", text: "第一条" }, { speaker: "合成乙", text: "第二条" },
  ] }]));
  expect(records.map(record => record.speaker)).toEqual(["合成转发者", "合成甲", "合成乙"]);
  expect(records.map(record => record.entryIndex)).toEqual([0, 1, 2]);
  expect(records[0]?.text).toContain("合并转发消息");
  let nested: unknown[] = [{ text: "最内层合成消息" }];
  for (let depth = 0; depth < 8; depth++) nested = [{ messages: nested }];
  expect(parseWechatJson(JSON.stringify(nested))).toHaveLength(9);
  expectApiError(() => parseWechatJson(JSON.stringify([{ messages: nested }])), 413, "lexorder_wechat_forward_depth");
});

test("the 10000-record JSON boundary accepts the last permitted record and rejects the next", () => {
  const messages = Array.from({ length: 10_000 }, (_, index) => ({ text: `合成消息 ${index}` }));
  const records = parseWechatJson(JSON.stringify(messages));
  expect(records).toHaveLength(10_000);
  expect(records.at(-1)).toMatchObject({ text: "合成消息 9999", entryIndex: 9999 });
  expectApiError(() => parseWechatJson(JSON.stringify([...messages, { text: "超出上限" }])), 413, "lexorder_wechat_records");
});

test("XML extracts explicit fields and never assigns a sender from nested media metadata", () => {
  const records = parseWechatXml('<record><dataitem><sourcename>合成甲</sourcename><sourcetime>2026-12-07 08:00</sourcetime><datadesc>&lt;合成正文&gt;</datadesc></dataitem><dataitem><media><sender>图片元数据</sender></media></dataitem></record>');
  expect(records[0]).toMatchObject({ speaker: "合成甲", text: "<合成正文>", entryIndex: 0 });
  expect(records[1]).toMatchObject({ speaker: null, sentAt: null, entryIndex: 1 });
  expect(records[1]?.text).toContain("非文字消息");
  expectApiError(() => parseWechatXml("<record/>"), 422, "lexorder_wechat_xml_format");
});

test("XML rejects DTD and entity declarations before parsing their contents", () => {
  for (const xml of [
    '<!DOCTYPE record SYSTEM "https://example.invalid/synthetic.dtd"><record/>',
    '<!ENTITY synthetic "local-only"><record/>',
  ]) expectApiError(() => parseWechatXml(xml), 422, "lexorder_wechat_xml_doctype");
});

test("binding records keeps source offsets and creates distinct import-scoped identifiers", () => {
  const parsed = parseWechatJson('[{"speaker":"合成甲","text":"第一条"},{"text":"第二条"}]');
  const source = { path: "微信导入/合成原件.json", sha256: "a".repeat(64), page: 1, imageBundlePage: 2 };
  const before = structuredClone(parsed);
  const firstId = `wechat-${"a".repeat(64)}`, secondId = `wechat-${"b".repeat(64)}`;
  const first = bindWechatRecords(parsed, source, firstId, 4, "structured");
  const second = bindWechatRecords(parsed, source, secondId, 0, "structured");
  expect(first.map(record => record.id)).toEqual([`${firstId}:message:5`, `${firstId}:message:6`]);
  expect(second.map(record => record.id)).toEqual([`${secondId}:message:1`, `${secondId}:message:2`]);
  expect(first[0]).toMatchObject({ source: { ...source, entryIndex: 0 }, extraction: "structured", needsOcr: false });
  expect(first[1]?.source.entryIndex).toBe(1);
  expect(parsed).toEqual(before);
  expect(source).toEqual({ path: "微信导入/合成原件.json", sha256: "a".repeat(64), page: 1, imageBundlePage: 2 });
});
