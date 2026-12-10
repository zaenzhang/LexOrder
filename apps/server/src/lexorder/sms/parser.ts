import { createHash } from "node:crypto";

export type CourtSmsPlatform = "12368" | "court-online-service" | "local-court-delivery" | "unknown";

export interface CourtSmsHearing {
  startsAt?: string;
  location?: string;
  isRescheduled: boolean;
  previousStartsAt?: string;
}

export interface CourtSmsDelivery {
  method?: "electronic" | "postal" | "direct" | "announcement";
  documentNames: string[];
  url?: string;
  pickupCode?: string;
  servedOn?: string;
  signedOn?: string;
}

/** A period the SMS states in days, such as "十五日内提交答辩状". */
export interface CourtSmsPeriod {
  text: string;
  days: number;
}

/** A period whose last day the SMS states outright, such as "举证期限至2026年12月21日届满". */
export interface CourtSmsDueDate {
  title: string;
  text: string;
  day: string;
}

export interface ParsedCourtSms {
  status: "draft";
  sourceId: string;
  rawText: string;
  platform: CourtSmsPlatform;
  sender?: string;
  kind: "hearing" | "delivery" | "unknown";
  caseNumber?: string;
  caseNumbers: string[];
  court?: string;
  documentNames: string[];
  hearing?: CourtSmsHearing;
  delivery?: CourtSmsDelivery;
  periods: CourtSmsPeriod[];
  dueDates: CourtSmsDueDate[];
  needsAssistant: boolean;
  basis: string[];
  sourceLinks: string[];
  notes: string[];
}

// "向你方", "向贵司", "向你单位" are as common in court notices as "向您".
const recipient = "(?:您|你|贵)(?:方|司|公司|单位)?";
const senderHeader = /[【\[［〔]([^】\]］〕\r\n]{2,52})[】\]］〕]/gu;
const recognizedSender = /12368|人民法院|法院(?:在线|电子送达|诉讼服务|$)|[高中]院$|人民法庭$|诉讼服务中心|电子送达平台/u;
const hearingSignal = /开庭(?!通知书|传票)|庭审(?!通知书|传票)|庭期|庭前会议/u;
const deliverySignal = new RegExp(`电子送达|邮寄送达|直接送达|公告送达|送达(?:文书|链接|日期|时间|日|平台|记录)|诉讼文书|查收(?:文书|材料)|签收(?:文书|日期|时间|日)|取件码|文书编号|已(?:为您)?送达|向${recipient}送达`, "u");
const rescheduleSignal = /改期|改庭|改定|变更(?:开庭|庭审|庭期)|(?:开庭|庭审|庭期)(?:时间)?(?:已)?(?:变更|调整)|延期(?:开庭|审理|[至到])|推迟|延至|改至|改为|调整[为至]|变更[为至]|现定于/u;
const oldHearingPrefix = /(?:原(?:定|安排|计划)?(?:的?(?:开庭|庭审|庭期)(?:时间)?)?|此前(?:安排|定于)|由|从)\s*(?:拟于|于|为|是|在|[:=])?\s*$/u;
const newHearingPrefix = /(?:现\s*(?:定|安排|改|变更|调整)|改定|改为|改至|改到|延期?[至到]|推迟[至到]|调整[为至到]|变更[为至到]|更改[为至]|变更后|调整后)(?:的?(?:开庭|庭审|庭期)(?:时间)?)?\s*(?:于|为|至|到|在|[:=])?\s*$/u;
const courtName = /[\p{Script=Han}·]{2,36}?(?:人民法院|金融法院|互联网法院|知识产权法院|海事法院|铁路运输法院|法院)/u;
const documentName = /(?:民事|刑事|行政|国家赔偿|执行|再审)?(?:判决书|裁定书|调解书|决定书|起诉状(?:副本)?|上诉状(?:副本)?|答辩状(?:副本)?|申请书(?:副本)?|应诉通知书|举证通知书|受理案件通知书|开庭通知书|开庭传票|传票|执行通知书|报告财产令|限制消费令)/gu;
const httpLink = /https?:\/\/[^\s<>"'【】《》“”‘’。；，、！？（）]+/giu;

interface SmsDate {
  day: string;
  startsAt?: string;
  prefix: string;
  suffix: string;
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function splitCourtSms(text: string): string[] {
  return text.split(/(?:\r?\n[^\S\r\n]*){2,}|\r?\n\s*[-—=]{3,}\s*\r?\n/u).flatMap(block => {
    const offsets = [0];
    for (const match of block.matchAll(senderHeader)) {
      const before = block.slice(0, match.index);
      const after = block.slice(match.index + match[0].length);
      const sender = match[1].normalize("NFKC").trim();
      if (before.trim() && after.trim() && recognizedSender.test(sender)
        && (/[\s。；;！？!?]$/u.test(before) || sender === "12368")) offsets.push(match.index);
    }
    return offsets.map((start, index) => block.slice(start, offsets[index + 1]).trim()).filter(Boolean);
  });
}

function caseNumbersIn(text: string): string[] {
  const pattern = /(?<!\d)(?:[([〔【﹝]\s*)?((?:19|20)\d{2})\s*(?:[)\]〕】﹞]\s*|年\s*|(?=[\p{Script=Han}]))([\p{Script=Han}](?:[ \t]*[\p{Script=Han}A-Za-z0-9]){1,35}?[ \t]*\d(?:[ \t]*\d)*)\s*号/gu;
  return unique(Array.from(text.matchAll(pattern), match => `(${match[1]})${match[2].replace(/\s/gu, "").toUpperCase()}号`));
}

export function normalizeCourtCaseNumber(value: string): string | undefined {
  const numbers = caseNumbersIn(value.normalize("NFKC"));
  return numbers.length === 1 ? numbers[0] : undefined;
}

function findCourt(text: string, sender?: string): string | undefined {
  const labeled = /(?:受理法院|审理法院|送达法院|执行法院|承办法院|法院名称|法院)\s*:\s*/gu;
  for (const match of text.matchAll(labeled)) {
    const name = new RegExp(`^${courtName.source}`, "u").exec(text.slice(match.index + match[0].length))?.[0];
    if (name && name !== "人民法院") return name;
  }
  const senderCourt = sender && courtName.exec(sender)?.[0];
  if (senderCourt && senderCourt !== "人民法院") return senderCourt;
  for (const match of text.matchAll(new RegExp(courtName.source, "gu"))) {
    const name = match[0].replace(/^.*(?:承办单位为|审理单位为|审理法院为|(?:由|在|到|至|赴|前往|联系)(?=[\p{Script=Han}]))/u, "");
    if (name.length >= 4 && !/^(?:本院|本地|贵|当地|该|受理|联系|登录|进入|访问|尊敬|人民法院$)/u.test(name)) return name;
  }
  return undefined;
}

function findLinks(text: string): Array<{ url: string; index: number }> {
  return Array.from(text.matchAll(httpLink)).flatMap(match => {
    let url = match[0].replace(/[.,;:]+$/u, "");
    for (const [open, close] of [["(", ")"], ["[", "]"], ["{", "}"]]) {
      if (url.endsWith(close) && url.split(close).length > url.split(open).length) url = url.slice(0, -1);
    }
    try {
      const parsed = new URL(url);
      return parsed.hostname && !parsed.username && !parsed.password ? [{ url, index: match.index }] : [];
    } catch {
      return [];
    }
  });
}

function findPlatform(text: string, sender: string | undefined, sourceLinks: string[]): CourtSmsPlatform {
  if (/人民法院在线服务/u.test(text) || sourceLinks.some(link => new URL(link).hostname === "zxfw.court.gov.cn")) return "court-online-service";
  if (sender && /12368/u.test(sender.normalize("NFKC"))) return "12368";
  if (/电子送达(?:平台|系统|中心)|法院电子送达/u.test(text) || (sender && deliverySignal.test(text))) return "local-court-delivery";
  if (/(?<!\d)12368(?!\d)/u.test(text)) return "12368";
  return "unknown";
}

function clauseAround(text: string, start: number, end: number): Pick<SmsDate, "prefix" | "suffix"> {
  const separator = /[,，。;；！？!?\r\n]/u;
  return {
    prefix: text.slice(Math.max(0, start - 60), start).split(separator).at(-1) ?? "",
    suffix: text.slice(end, end + 60).split(separator)[0] ?? "",
  };
}

function readClock(text: string, day: string): { startsAt: string; length: number } | undefined {
  const clock = /^\s*(?:T|(?:\(?\s*(?:星[期]|周)[一二三四五六日天]\s*\)?\s*))?(上午|下午|晚上|中午|早上|凌晨)?\s*(\d{1,2})(?::(\d{1,2})(?::(\d{1,2}))?|\s*(?:点|时)(?:\s*(半|\d{1,2})\s*分?)?)(?!\d)/u.exec(text);
  if (!clock) return undefined;
  const daypart = clock[1];
  let hour = Number(clock[2]);
  const minute = clock[5] === "半" ? 30 : Number(clock[3] ?? clock[5] ?? 0);
  const second = Number(clock[4] ?? 0);
  if (/^(?:下午|晚上|中午)$/u.test(daypart ?? "") && hour < 12 && hour > 0) hour += 12;
  if (daypart === "凌晨" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59 || second > 59) return undefined;
  const offset = /^(Z|[+-]\d{2}:?\d{2})(?!\d)/u.exec(text.slice(clock[0].length));
  if (offset && offset[1] !== "+08:00" && offset[1] !== "+0800") return undefined;
  const time = [hour, minute, second].map(value => String(value).padStart(2, "0")).join(":");
  return { startsAt: `${day}T${time}+08:00`, length: clock[0].length + (offset?.[0].length ?? 0) };
}

function findDates(text: string): SmsDate[] {
  return Array.from(text.matchAll(/(?<!\d)((?:19|20)\d{2})\s*(?:年|[-/.])\s*(\d{1,2})\s*(?:月|[-/.])\s*(\d{1,2})(?!\d)(?:\s*[日号])?/gu)).flatMap(match => {
    const [year, month, dayOfMonth] = match.slice(1).map(Number);
    const date = new Date(Date.UTC(year, month - 1, dayOfMonth));
    if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== dayOfMonth) return [];
    const day = date.toISOString().slice(0, 10);
    const afterDate = match.index + match[0].length;
    const clock = readClock(text.slice(afterDate), day);
    return [{ day, startsAt: clock?.startsAt, ...clauseAround(text, match.index, afterDate + (clock?.length ?? 0)) }];
  });
}

function readCount(value: string): number {
  if (/^\d+$/u.test(value)) return Number(value);
  const digit = (char: string) => "零一二三四五六七八九".indexOf(char === "两" ? "二" : char);
  const [tens, ones] = value.includes("十") ? value.split("十") : ["", value];
  return (value.includes("十") ? (tens ? digit(tens) : 1) * 10 : 0) + (ones ? digit(ones) : 0);
}

function findPeriods(text: string): CourtSmsPeriod[] {
  const count = "(\\d{1,3}|[一二两三四五六七八九]?十[一二三四五六七八九]?|[一二两三四五六七八九])";
  const stated = new RegExp(`(?<![\\d年月第])${count}\\s*个?\\s*(?:工作)?[日天](?:之内|以内|内)|(?:期限|期间)\\s*(?:[:=]|为|是)?\\s*${count}\\s*个?\\s*(?:工作)?[日天]`, "gu");
  const periods = Array.from(text.matchAll(stated), match => {
    const { prefix, suffix } = clauseAround(text, match.index, match.index + match[0].length);
    return { text: (prefix + match[0] + suffix).trim(), days: readCount(match[1] ?? match[2]) };
  });
  return periods.filter((period, index) => period.days > 0 && periods.findIndex(item => item.text === period.text) === index);
}

function findDueDates(dates: SmsDate[]): CourtSmsDueDate[] {
  return dates.flatMap(date => {
    const title = /([\p{Script=Han}]{0,8}?(?:期限|期间))\s*(?:至|到|截至|截止(?:至|到)?|为|是|[:=])?\s*$/u.exec(date.prefix)?.[1];
    if (!title || hearingSignal.test(date.prefix) || /日内|天内/u.test(date.suffix)) return [];
    return [{ title, text: (date.prefix + date.day + date.suffix).trim(), day: date.day }];
  });
}

function findHearingLocation(text: string): string | undefined {
  const labeled = Array.from(text.matchAll(/(?:(?:开庭|庭审)\s*)?(?:地点|场所|法庭)\s*(?:变更为|改为|调整为|为|:)\s*([^,，。;；!?！？\r\n]{1,120})/gu));
  const name = labeled.at(-1)?.[1]?.replace(/(?:参加|进行)?(?:开庭|庭审)\s*$/u, "").trim();
  if (name) return name;
  const courtroom = /(?:[\p{Script=Han}·]{2,32}(?:人民法院|法院)\s*)?(?:第\s*)?[\dA-Z一二三四五六七八九十零〇百-]{1,10}\s*(?:法庭|审判庭|审判室|庭)/gu;
  return Array.from(text.matchAll(courtroom)).at(-1)?.[0]?.replace(/^.*(?:前往|请到|在|到|赴)/u, "").trim();
}

function findHearing(text: string, dates: SmsDate[]): CourtSmsHearing | undefined {
  if (!hearingSignal.test(text)) return undefined;
  const isRescheduled = rescheduleSignal.test(text);
  const old = dates.find(date => oldHearingPrefix.test(date.prefix));
  const changed = isRescheduled ? dates.filter(date => newHearingPrefix.test(date.prefix)).at(-1) : undefined;
  const eligible = dates.filter(date => date !== old
    && !/(?:签收|送达|发送|发出|接收|立案|受理|生效|截止)(?:日期|时间|日)?\s*[:=为于]?\s*$/u.test(date.prefix)
    && !new RegExp(`^\\s*(?:已)?(?:(?:向|由)${recipient})?(?:电子|邮寄)?(?:送达|签收|领取|查收|收到|寄出)`, "u").test(date.suffix));
  const hearingDates = eligible.filter(date => hearingSignal.test(date.prefix + date.suffix)
    || /(?:定于|安排于|请于|通知您于)\s*$/u.test(date.prefix));
  const associated = hearingDates.length === 1 ? hearingDates[0] : undefined;
  const cancelled = /取消(?:本次)?(?:开庭|庭审|庭期)|(?:开庭|庭审|庭期)(?:时间)?(?:已|予以|现)?取消/u.test(text);
  const current = changed ?? (cancelled ? undefined : associated);
  // "开庭时间另行通知" announces no hearing; it only says one will be scheduled later.
  if (!current && !isRescheduled && !cancelled && /(?:开庭|庭审)(?:的?(?:时间|日期))?(?:将|待)?(?:另行|另)(?:通知|确定|安排)/u.test(text)) return undefined;
  const sameDay = isRescheduled && old && !current
    ? /(?:现(?:改为|定于)?|改为|调整为|变更为)\s*(?:同日|当日|当天)\s*(.*)/u.exec(text)?.[1]
    : undefined;
  return {
    startsAt: current?.startsAt ?? (sameDay && old ? readClock(sameDay, old.day)?.startsAt : undefined),
    location: findHearingLocation(text),
    isRescheduled,
    previousStartsAt: old?.startsAt,
  };
}

function findDocuments(text: string): string[] {
  const quotes = /《([^《》\r\n]{1,100})》/gu;
  const labels = /(?:文书名称|送达文书)\s*:\s*([^,，。;；\r\n]{1,100})/gu;
  const names = Array.from(text.matchAll(quotes), match => match[1].trim()).filter(Boolean);
  for (const match of text.matchAll(labels)) {
    names.push(...match[1].replace(quotes, "").split(/[、/]/u).map(name => name.trim()).filter(Boolean));
  }
  for (const match of text.matchAll(documentName)) {
    // "提交答辩状" asks the party to file a document; it is not a document the court served.
    if (/(?:提交|提出|递交|提供)(?:书面)?\s*$/u.test(text.slice(0, match.index))) continue;
    if (!names.some(name => name.includes(match[0]))) names.push(match[0]);
  }
  return unique(names);
}

function deliveryDays(dates: SmsDate[], action: "签收" | "送达"): string[] {
  const label = new RegExp(`${action}(?:日期|时间|日)\\s*(?:[:=]|为)?\\s*$`, "u");
  const completed = new RegExp(`^(?:已)?(?:(?:向|由)${recipient})?(?:完成|进行)?(?:电子|邮寄)?${action}`, "u");
  const qualified = dates.filter(date => !/^(?:之[前后]|以[前后]|前|后|截止)/u.test(date.suffix.trimStart())
    && !/(?:本短信|此短信|短信|消息)\s*(?:已?于|发送|接收|签收|送达)/u.test(date.prefix)
    && ((label.test(date.prefix) && !/预计|最迟|视为|截止|计划|拟定/u.test(date.prefix))
      || (/(?:已于|于)\s*$/u.test(date.prefix) && !/(?:请|预计|截至|最迟|视为|应|须|将|拟|计划|定)\s*于\s*$/u.test(date.prefix)
        && completed.test(date.suffix.trimStart()))));
  return unique(qualified.map(date => date.day));
}

// Two different dates are never guessed between; the lawyer checks the receipt.
const onlyDay = (days: string[]) => days.length === 1 ? days[0] : undefined;

function findDelivery(text: string, rawText: string, dates: SmsDate[], documentNames: string[], links: ReturnType<typeof findLinks>): CourtSmsDelivery | undefined {
  if (!deliverySignal.test(text) && !(documentNames.length && /送达|查收|领取|签收/u.test(text))) return undefined;
  const labeledLinks = links.filter(({ index, url }) => {
    const { prefix, suffix } = clauseAround(rawText, index, index + url.length);
    return /送达链接|文书链接|查收链接|签收链接|下载链接|领取文书|(?:请|点击|打开).*?(?:查收|签收|领取|下载)/u.test(prefix + suffix);
  });
  const documentLinks = unique(labeledLinks.map(link => link.url));
  const urls = unique(links.map(link => link.url));
  const url = documentLinks.length === 1 ? documentLinks[0]
    : urls.length === 1 && !hearingSignal.test(text) && !/物流|轨迹|查件/u.test(text) ? urls[0] : undefined;
  const pickupCode = /(?:送达码|取件码|签收码|查收码|提取码|领取码|接收码|(?:文书|送达)(?:查询码|查看码|访问码|验证码))\s*(?:[:=]|为|是)?\s*[(【\[]?\s*([A-Za-z0-9][A-Za-z0-9-]{2,23})(?![A-Za-z0-9-])/u.exec(text)?.[1];
  const methods: Array<{ match: RegExp; value: NonNullable<CourtSmsDelivery["method"]> }> = [
    { match: /邮寄送达|文书已(?:邮寄|寄出)/u, value: "postal" },
    { match: /直接送达/u, value: "direct" },
    { match: /公告送达/u, value: "announcement" },
    { match: /电子送达/u, value: "electronic" },
  ];
  const explicit = methods.filter(option => option.match.test(text));
  const method = explicit.length === 1 ? explicit[0].value : !explicit.length && (url || pickupCode) ? "electronic" : undefined;
  return { method, documentNames, url, pickupCode, servedOn: onlyDay(deliveryDays(dates, "送达")), signedOn: onlyDay(deliveryDays(dates, "签收")) };
}

export function parseSingleCourtSms(rawText: string): ParsedCourtSms {
  const text = rawText.replace(httpLink, " ").normalize("NFKC")
    .replace(/((?:(?:开庭|庭审|庭期|送达|签收)(?:日期|时间|通知)?\s*[:=为]?|定于|变更为|调整至))[^\S\r\n]*\r?\n\s*(?=\d)/gu, "$1 ");
  const header = [...rawText.matchAll(senderHeader)].find(match => match.index === 0 && recognizedSender.test(match[1].normalize("NFKC").trim()));
  const sender = header?.[1];
  const links = findLinks(rawText);
  const sourceLinks = unique(links.map(link => link.url));
  const platform = findPlatform(text, sender, sourceLinks);
  const caseNumbers = caseNumbersIn(text);
  const caseNumber = caseNumbers.length === 1 ? caseNumbers[0] : undefined;
  const court = findCourt(text, sender);
  const dates = findDates(text);
  const documentNames = findDocuments(text);
  const hearing = findHearing(text, dates);
  const delivery = findDelivery(text, rawText, dates, documentNames, links);
  const periods = findPeriods(text);
  const dueDates = findDueDates(dates);
  const kind = hearing ? "hearing" : delivery ? "delivery" : "unknown";
  const basis = ["从粘贴的短信原文提取。"];
  const notes: string[] = [];
  if (sender) basis.push(`短信署名 ${sender}`);
  if (caseNumbers.length) basis.push(`短信案号 ${caseNumbers.join("、")}`);
  if (court) basis.push(`短信法院 ${court}`);
  if (documentNames.length) basis.push(`短信文书 ${documentNames.join("、")}`);
  if (sourceLinks.length) basis.push("链接摘录自短信原文，来源尚待核对。");
  if (hearing?.startsAt) basis.push(`短信开庭时间 ${hearing.startsAt}`);
  if (hearing?.previousStartsAt) basis.push(`短信原开庭时间 ${hearing.previousStartsAt}`);
  if (hearing?.location) basis.push(`短信开庭地点 ${hearing.location}`);
  if (delivery?.servedOn) basis.push(`短信送达日 ${delivery.servedOn}`);
  if (delivery?.signedOn) basis.push(`短信签收日 ${delivery.signedOn}`);
  if (delivery?.pickupCode) basis.push("短信载明取件码。");
  if (kind === "unknown") notes.push("尚未识别为开庭或送达通知。");
  if (!caseNumber) notes.push(caseNumbers.length ? "短信包含多个案号，请核对本条通知所属案件。" : "未识别到完整案号。");
  if (!court) notes.push("未识别到完整法院名称。");
  if (hearing && !hearing.startsAt) notes.push("未识别到明确的当前开庭日期和时刻。");
  if (hearing && !hearing.location) notes.push("未识别到开庭地点，请查阅通知或传票。");
  if (delivery && !delivery.documentNames.length) notes.push("未识别到送达文书名称。");
  if (delivery && !delivery.method) notes.push("未识别到可明确归类的送达方式。");
  const manyDays = delivery && [deliveryDays(dates, "送达"), deliveryDays(dates, "签收")].some(days => days.length > 1);
  if (manyDays) notes.push("短信载明多个送达或签收日期，请以送达记录核对。");
  else if (delivery && !delivery.servedOn && !delivery.signedOn) notes.push("短信未载明实际送达日或签收日，请以送达记录核对。");
  for (const due of dueDates) notes.push(`短信载明“${due.title}”至 ${due.day} 届满，请在期限候选中核对后登记。`);
  for (const period of periods) notes.push(`短信载明期限“${period.text}”（${period.days}日），请核对起算日并登记对应期限。`);
  if (delivery && !delivery.url && sourceLinks.length) notes.push("短信链接的用途待核对。");
  return {
    status: "draft", sourceId: createHash("sha256").update(rawText).digest("hex"), rawText,
    platform, sender, kind, caseNumber, caseNumbers, court, documentNames, hearing, delivery, periods, dueDates,
    needsAssistant: notes.length > 0, basis, sourceLinks, notes,
  };
}

export function parseCourtSms(text: string): ParsedCourtSms[] {
  return splitCourtSms(text).map(parseSingleCourtSms);
}
