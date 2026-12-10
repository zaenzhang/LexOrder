import { expect, test } from "bun:test";
import { parseSingleCourtSms } from "./parser.js";

// Every message below is synthetic.
const court = "【北京市朝阳区人民法院】(2026)京0105民初12345号";

test("a stated period is reported with its day count and a note", () => {
  const defense = parseSingleCourtSms(`${court}，你方应在收到起诉状副本之日起十五日内提交答辩状。`);
  expect(defense.periods).toEqual([{ text: "你方应在收到起诉状副本之日起十五日内提交答辩状", days: 15 }]);
  expect(defense.notes.some(note => note.includes("十五日内"))).toBe(true);
  expect(parseSingleCourtSms(`${court}，本案举证期限为十五日。`).periods.map(period => period.days)).toEqual([15]);
  expect(parseSingleCourtSms(`${court}，请于三日内到本院领取传票。`).periods.map(period => period.days)).toEqual([3]);
  expect(parseSingleCourtSms(`${court}，请在30日内补正材料，逾期按撤诉处理。`).periods.map(period => period.days)).toEqual([30]);
  expect(parseSingleCourtSms(`${court}，定于2026年12月25日内勤值班。`).periods).toEqual([]);
});

test("the service date is read for every way a notice addresses the party", () => {
  for (const party of ["您", "你", "你方", "贵方", "贵司", "你单位"]) {
    const sms = parseSingleCourtSms(`${court}，本院已于2026年11月25日向${party}电子送达起诉状副本，请查收。`);
    expect(sms.delivery?.servedOn).toBe("2026-11-25");
    expect(sms.kind).toBe("delivery");
  }
});

test("two different service dates are flagged, never guessed", () => {
  const sms = parseSingleCourtSms(`${court}，已于2026年11月25日向你方电子送达起诉状副本，已于2026年11月27日向你方电子送达举证通知书。`);
  expect(sms.delivery?.servedOn).toBeUndefined();
  expect(sms.notes).toContain("短信载明多个送达或签收日期，请以送达记录核对。");
});

test("a hearing to be announced later is not a hearing notice", () => {
  const sms = parseSingleCourtSms(`${court}，本案已立案，开庭时间另行通知。`);
  expect(sms.hearing).toBeUndefined();
  expect(sms.kind).not.toBe("hearing");
});

test("a document the party must file is not a served document", () => {
  const sms = parseSingleCourtSms(`${court}，已向你方电子送达起诉状副本，请在十五日内提交答辩状。`);
  expect(sms.documentNames).toEqual(["起诉状副本"]);
});

test("a scheduled hearing is still read", () => {
  const sms = parseSingleCourtSms(`${court}，定于2026年12月21日09:30在第三法庭开庭，请准时到庭。`);
  expect(sms.hearing?.startsAt).toBe("2026-12-21T09:30:00+08:00");
});

test("a period the SMS dates outright becomes a due date", () => {
  const sms = parseSingleCourtSms(`${court}，定于2026年12月28日14:30在第三法庭开庭，举证期限至2026年12月21日届满。`);
  expect(sms.dueDates).toEqual([{ title: "举证期限", text: "举证期限至2026-12-21届满", day: "2026-12-21" }]);
  expect(sms.hearing?.startsAt).toBe("2026-12-28T14:30:00+08:00");
  expect(parseSingleCourtSms(`${court}，本案举证期限为十五日。`).dueDates).toEqual([]);
});
