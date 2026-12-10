import type { RedactionConfidence, RedactionDetectionSource, RedactionKind } from "@legalwork/types/lexorder-redaction";

/**
 * Offset-preserving Chinese identifiers. Every offset is a JavaScript UTF-16
 * offset into the original input, never an offset into a normalized copy.
 * Resident-ID validation is adapted from LexOrder main identity-documents.
 */
export type PatternRedactionKind = Exclude<RedactionKind, "person" | "organization">;

export type DetectedEntity = {
  kind: RedactionKind;
  value: string;
  start: number;
  end: number;
  confidence: RedactionConfidence;
  source: RedactionDetectionSource;
  notes: string[];
};

export type PreservedRange = { start: number; end: number; kind: "case_number" | "court" };

/** Fullwidth ASCII conversion deliberately preserves UTF-16 offsets. */
export function normalizeWidth(value: string): string {
  return value.replace(/[\uFF01-\uFF5E]/g, character => String.fromCharCode(character.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, " ");
}

export function normalizeIdentifier(value: string): string {
  return normalizeWidth(value).replace(/[\s\u00a0-]/g, "").toUpperCase();
}

export function isResidentIdNumber(raw: string, today = new Date()): boolean {
  const value = normalizeIdentifier(raw);
  if (!/^[1-9]\d{5}(18|19|20)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\d{3}[\dX]$/.test(value)) return false;
  const year = Number(value.slice(6, 10));
  const month = Number(value.slice(10, 12));
  const day = Number(value.slice(12, 14));
  const birth = new Date(Date.UTC(year, month - 1, day));
  if (birth.getUTCFullYear() !== year || birth.getUTCMonth() !== month - 1 || birth.getUTCDate() !== day || birth > today) return false;
  if (value.slice(14, 17) === "000") return false;
  const weights = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
  const sum = weights.reduce((total, weight, index) => total + Number(value.charAt(index)) * weight, 0);
  return "10X98765432".charAt(sum % 11) === value.charAt(17);
}

/** Length/shape + checksum only; not a claim that the account exists. */
export function isLuhnBankCard(raw: string): boolean {
  const value = normalizeIdentifier(raw);
  if (!/^[1-9]\d{11,18}$/.test(value) || /^(\d)\1+$/.test(value)) return false;
  let sum = 0;
  let double = false;
  for (let index = value.length - 1; index >= 0; index--) {
    let digit = Number(value.charAt(index));
    if (double) { digit *= 2; if (digit > 9) digit -= 9; }
    sum += digit;
    double = !double;
  }
  return sum % 10 === 0;
}

/** GB 32100 alphabet and MOD 31 checksum, not a registration lookup. */
export function isUnifiedSocialCreditCode(raw: string): boolean {
  const value = normalizeIdentifier(raw);
  const alphabet = "0123456789ABCDEFGHJKLMNPQRTUWXY";
  if (!/^[0-9A-HJ-NPQRTUWXY]{2}\d{6}[0-9A-HJ-NPQRTUWXY]{10}$/.test(value)) return false;
  const weights = [1, 3, 9, 27, 19, 26, 16, 17, 20, 29, 25, 13, 8, 24, 10, 30, 28];
  const sum = weights.reduce((total, weight, index) => total + alphabet.indexOf(value.charAt(index)) * weight, 0);
  return alphabet.charAt((31 - sum % 31) % 31) === value.charAt(17);
}

export function findPreservedRanges(text: string): PreservedRange[] {
  const normalized = normalizeWidth(text);
  const ranges: PreservedRange[] = [];
  const caseNumber = /\(\s*(?:19|20)\d{2}\s*\)\s*[\p{Script=Han}A-Za-z\d\s]{1,24}?\d{1,14}\s*号/gu;
  for (const match of normalized.matchAll(caseNumber)) {
    // A year in parentheses before a house number is not itself a case number.
    if (/(?:民[\p{Script=Han}]{0,3}(?:初|终|再|申|特|督|辖|抗|保|监|字)|刑[\p{Script=Han}]{0,3}(?:初|终|再|申|复|核|更|监|字)|行[\p{Script=Han}]{0,3}(?:初|终|再|申|审|保|赔|字)|执|赔|破|强清|司惩|司救|诉前调|协外|外认)/u.test(match[0])) {
      ranges.push({ start: match.index, end: match.index + match[0].length, kind: "case_number" });
    }
  }
  const labelledCase = /案号\s*[:：]\s*([^\n\r,，;；。]{2,100}?号)/gu;
  for (const match of normalized.matchAll(labelledCase)) {
    const number = match[1];
    if (number) { const start = match.index + match[0].lastIndexOf(number); ranges.push({ start, end: start + number.length, kind: "case_number" }); }
  }
  // An institution candidate containing any of these suffixes is preserved in
  // full. Expand recognizable locations, not arbitrary prose preceding a court.
  const court = /(?:最高人民法院|(?:高级|中级|基层)?人民法院|(?:知识产权|海事|金融|铁路运输|互联网)法院)/gu;
  for (const match of normalized.matchAll(court)) {
    let start = match.index;
    const prefix = normalized.slice(Math.max(0, start - 60), start);
    const run = /[\p{Script=Han}]+$/u.exec(prefix)?.[0] ?? "";
    const regions = /(?:内蒙古自治区|广西壮族自治区|宁夏回族自治区|新疆维吾尔自治区|西藏自治区|(?:河北|山西|辽宁|吉林|黑龙江|江苏|浙江|安徽|福建|江西|山东|河南|湖北|湖南|广东|海南|四川|贵州|云南|陕西|甘肃|青海|台湾)省|(?:北京|上海|天津|重庆)市)/gu;
    const cities = /(?:石家庄|太原|沈阳|长春|哈尔滨|南京|杭州|合肥|福州|南昌|济南|郑州|武汉|长沙|广州|海口|成都|贵阳|昆明|西安|兰州|西宁|呼和浩特|南宁|银川|乌鲁木齐|拉萨|深圳|苏州|宁波|厦门|青岛|大连|无锡|佛山)市/gu;
    const provinceMatches = [...run.matchAll(regions)];
    const locationMatches = provinceMatches.length ? provinceMatches : [...run.matchAll(cities)];
    for (const location of locationMatches) {
      const locationText = run.slice(location.index);
      // These connect a person/case to a court and do not belong to its name.
      if (!/(?:原告|被告|上诉人|申请人|诉至|移送|提交|送达|受理|审理|向|由|到|在)/u.test(locationText)) {
        start = match.index - run.length + location.index;
        break;
      }
    }
    ranges.push({ start, end: match.index + match[0].length, kind: "court" });
  }
  return ranges.sort((left, right) => left.start - right.start);
}

export function overlapsPreservedRange(start: number, end: number, ranges: readonly PreservedRange[]): boolean {
  return ranges.some(range => start < range.end && end > range.start);
}

function overlaps(left: { start: number; end: number }, right: { start: number; end: number }): boolean {
  return left.start < right.end && left.end > right.start;
}

/** Detectors deliberately return uncertainty for explicitly labelled bad checksums. */
export function detectSensitiveValues(text: string): DetectedEntity[] {
  const value = normalizeWidth(text);
  const preserved = findPreservedRanges(text);
  const candidates: DetectedEntity[] = [];
  const add = (kind: PatternRedactionKind, start: number, end: number, confidence: DetectedEntity["confidence"], notes: string[] = []): void => {
    if (kind === "address") {
      // An address followed by an unlabelled telephone number must not be
      // discarded wholesale merely because a higher-priority detector found it.
      for (const candidate of candidates) if (candidate.start >= start && candidate.start < end) end = Math.min(end, candidate.start);
      end = start + text.slice(start, end).replace(/[\s,，、:：]+$/u, "").length;
      if (end - start < 4) return;
      if (overlapsPreservedRange(start, end, preserved)) {
        // Keep a public court name inside an address while still removing e.g.
        // the adjoining family residence's building and apartment number.
        let cursor = start;
        const addAddressPart = (from: number, to: number) => {
          const part = text.slice(from, to), trimmed = part.trim();
          if (trimmed.length < 4 || !/(?:路|街|巷|弄|道|号|楼|室|单元|栋|座|家属院|小区)/u.test(trimmed)) return;
          const at = from + part.indexOf(trimmed);
          add(kind, at, at + trimmed.length, confidence, notes);
        };
        for (const range of preserved) {
          if (range.end <= cursor || range.start >= end) continue;
          if (range.start > cursor) addAddressPart(cursor, range.start);
          cursor = Math.max(cursor, range.end);
        }
        if (cursor < end) addAddressPart(cursor, end);
        return;
      }
    }
    if (start >= end || overlapsPreservedRange(start, end, preserved)) return;
    candidates.push({ kind, value: text.slice(start, end), start, end, confidence, source: "pattern", notes });
  };
  const before = (start: number) => value.slice(Math.max(0, start - 24), start);

  const identity = /(?<![A-Z\d])(?:[1-9](?:[ \t\u00a0]*\d){16}[ \t\u00a0]*[\dX])(?![A-Z\d])/giu;
  for (const match of value.matchAll(identity)) {
    const valid = isResidentIdNumber(match[0]);
    if (valid || /(?:身份证(?:号码|号)?|公民身份号码|居民身份号码)\s*[:：]?\s*$/.test(before(match.index))) {
      add("resident_id", match.index, match.index + match[0].length, valid ? "high" : "low",
        valid ? ["出生日期、顺序码和校验位通过；未查询证件有效性。"] : ["疑似身份证号；日期、顺序码或校验位未通过，请核对原件。"]);
    }
  }
  const legacyIdentity = /(?:身份证(?:号码|号)?|公民身份号码|居民身份号码)\s*[:：]?\s*([1-9]\d{14})(?!\d)/gu;
  for (const match of value.matchAll(legacyIdentity)) {
    const number = match[1];
    if (number) { const start = match.index + match[0].lastIndexOf(number); add("resident_id", start, start + number.length, "low", ["历史15位身份证格式候选，无18位校验位，请核对原件。"]); }
  }

  const credit = /(?<![A-Z\d])[0-9A-HJ-NPQRTUWXY]{18}(?![A-Z\d])/giu;
  for (const match of value.matchAll(credit)) {
    if (/(?:银行卡号|银行账号|银行账户|收款账号|账号|卡号)\s*[:：]?\s*$/.test(before(match.index))) continue;
    if (candidates.some(candidate => candidate.kind === "resident_id" && overlaps(candidate, { start: match.index, end: match.index + match[0].length }))) continue;
    const valid = isUnifiedSocialCreditCode(match[0]);
    if (valid || /(?:统一社会信用代码|社会信用代码)\s*[:：]?\s*$/.test(before(match.index))) {
      add("credit_code", match.index, match.index + match[0].length, valid ? "high" : "low",
        valid ? ["校验位通过；未查询登记状态。"] : ["疑似统一社会信用代码，校验位未通过。"]);
    }
  }

  const email = /(?<![A-Z\d._%+-])[A-Z\d._%+-]+@[A-Z\d](?:[A-Z\d-]*[A-Z\d])?(?:\.[A-Z\d](?:[A-Z\d-]*[A-Z\d])?)+(?![A-Z\d_%+-]|\.[A-Z\d])/giu;
  for (const match of value.matchAll(email)) add("email", match.index, match.index + match[0].length, "high");

  const mobile = /(?<![A-Z\d])(?:\+?86[ \t\u00a0-]*)?1[3-9]\d[ \t\u00a0-]*\d{4}[ \t\u00a0-]*\d{4}(?![A-Z\d])/giu;
  for (const match of value.matchAll(mobile)) add("mobile", match.index, match.index + match[0].length, "high");

  const landline = /(?<![A-Z\d])(?:\+?86[ -]?)?(?:\(0\d{2,3}\)|0\d{2,3})[ -]?\d{7,8}(?:[ -]?(?:(?:转|分机|ext\.?)[ :：-]?\d{1,6}|-\d{1,6}))?(?![A-Z\d])/giu;
  for (const match of value.matchAll(landline)) add("landline", match.index, match.index + match[0].length, "medium");
  // A local extension without an area code needs a telephone label.
  const localPhone = /(?:固定电话|座机|联系电话|电话号码|电话)\s*[:：]?\s*([2-9]\d{6,7})(?!\d)/gu;
  for (const match of value.matchAll(localPhone)) {
    const number = match[1];
    if (number) { const start = match.index + match[0].lastIndexOf(number); add("landline", start, start + number.length, "medium"); }
  }
  const hotline = /(?<![A-Z\d])(?:400|800)[ -]?\d{3}[ -]?\d{4}(?![A-Z\d])/giu;
  for (const match of value.matchAll(hotline)) add("landline", match.index, match.index + match[0].length, "medium", ["服务电话候选；如属公开机构联系方式可取消勾选。"]);

  const bank = /(?<![A-Z\d])(?:[1-9](?:[ -]?\d){11,18})(?![ -]?\d|[A-Z])/giu;
  for (const match of value.matchAll(bank)) {
    const valid = isLuhnBankCard(match[0]);
    if (valid || /(?:银行卡号|银行账号|银行账户|收款账号|账号|卡号)\s*[:：]?\s*$/.test(before(match.index))) {
      add("bank_card", match.index, match.index + match[0].length, valid ? "high" : "low",
        valid ? ["Luhn 校验通过；未查询账户归属或状态。"] : ["疑似银行账户；Luhn 未通过，部分银行账户不采用该校验。"]);
    }
  }

  const wechat = /(?:微信号?|微信\s*ID|WeChat(?:\s*ID)?)\s*[:：]?\s*([A-Z][-_A-Z\d]{5,19})(?![-_A-Z\d])/giu;
  for (const match of value.matchAll(wechat)) {
    const start = match.index + match[0].lastIndexOf(match[1]);
    add("wechat", start, start + match[1].length, "medium", ["按“微信号”标签识别，请核对。"]);
  }
  const passport = /(?<![A-Z\d])(?:[EGDPS]\d{8}|E[A-HJ-NP-Z]\d{7})(?![A-Z\d])/giu;
  for (const match of value.matchAll(passport)) add("passport", match.index, match.index + match[0].length, "medium", ["护照号码格式候选；未查询证件有效性。"]);
  const labelledPassport = /(?:护照(?:号码|号)?|passport(?:\s*(?:no\.?|number))?)\s*[:：#]?\s*([A-Z\d][A-Z\d-]{3,18}[A-Z\d])(?![A-Z\d])/giu;
  for (const match of value.matchAll(labelledPassport)) {
    const number = match[1];
    if (!number || !/\d/.test(number)) continue;
    const start = match.index + match[0].lastIndexOf(number);
    add("passport", start, start + number.length, "medium", ["按护照标签识别；不同国家格式不同，请核对。"]);
  }

  const plate = /[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼港澳台][A-HJ-NP-Z][· .-]?(?:[DF][A-HJ-NP-Z\d]\d{4}|\d{5}[DF]|[A-HJ-NP-Z\d]{4}[A-HJ-NP-Z\d挂学警港澳使领])(?![A-Z\d])/giu;
  for (const match of value.matchAll(plate)) add("plate", match.index, match.index + match[0].length, "medium");

  const labelledAddress = /(?:家庭住址|通讯地址|通信地址|联系地址|送达地址|户籍地址|注册地址|住所地|住址|地址)\s*[:：]\s*([^\n\r;；。]{4,200})/gu;
  for (const match of value.matchAll(labelledAddress)) {
    const captured = match[1];
    if (!captured) continue;
    const address = captured.split(/[,，](?:\s*(?:电话|手机|联系人|身份证|邮编|邮政编码|邮箱|电子邮箱))|\s+(?=(?:电话|手机|联系人|身份证|邮编|邮政编码|邮箱|电子邮箱)\s*[:：])/u)[0]?.trimEnd();
    if (!address || !/(?:省|自治区|市|县|区|旗|镇|乡|村|路|街|巷|弄|道|号|楼|室|单元|栋|座)/u.test(address)) continue;
    const start = match.index + match[0].indexOf(captured);
    add("address", start, start + address.length, "medium", ["按地址标签识别，范围请在预览中核对。"]);
  }
  const streetAddress = /(?:[\p{Script=Han}]{2,12}(?:省|自治区|市|县|区|旗)){1,4}[\p{Script=Han}\d]{1,24}(?:路|街|巷|弄|道|镇|乡|村)[\p{Script=Han}\d-]{0,18}\d{1,6}号(?:[\p{Script=Han}\d-]{0,18}(?:栋|幢|楼|单元|室|座)){0,4}/gu;
  for (const match of value.matchAll(streetAddress)) add("address", match.index, match.index + match[0].length, "low", ["详细地址规则候选，可能需要补全或缩小范围。"]);

  const priority: Record<DetectedEntity["kind"], number> = {
    resident_id: 0, credit_code: 1, email: 2, mobile: 3, landline: 4, bank_card: 5, passport: 6, plate: 7, wechat: 7, address: 8, person: 9, organization: 10,
  };
  const accepted: DetectedEntity[] = [];
  for (const candidate of candidates.sort((left, right) => priority[left.kind] - priority[right.kind] || (right.end - right.start) - (left.end - left.start) || left.start - right.start)) {
    if (!accepted.some(previous => overlaps(previous, candidate))) accepted.push(candidate);
  }
  return accepted.sort((left, right) => left.start - right.start || left.end - right.end);
}
