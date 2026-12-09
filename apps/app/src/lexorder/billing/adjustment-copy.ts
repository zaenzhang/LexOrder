import { currentLocale } from "@/i18n";

const zh = {
  history: "约定版本与终止", version: "版本", signed: "签署日期", saved: "保存时间", notes: "备注",
  historyNote: "展示实际保存的版本；此前未留存的版本不补造。已登记应收仍保留当时条款。",
  terminated: "已终止", terminationNote: "终止后停止新增计费，已有债务、收退款和发票继续保留。后续业务请新建约定。",
  date: "事实日期", reason: "原因", terminate: "登记终止", terminateDone: "终止事实已保存。",
  credit: "应收冲减与更正记录", creditNote: "冲减减少债务，不代替实际退款或红票。已收款或开票部分须先处理对应票款。累计计费仍扣除原已登记金额，避免将减免重新计费。",
  target: "选择原应收", amount: "冲减金额", save: "登记应收冲减", done: "冲减已保存；原应收和票款记录仍保留。",
  none: "暂无冲减记录。", reverse: "撤销误录冲减", reverseTarget: "选择冲减记录", reverseDate: "撤销事实日期", reverseReason: "撤销原因",
  reverseDone: "冲减已撤销，原冲减及更正原因继续留存。", reversed: "已撤销", active: "有效", busy: "正在保存…",
  original: "原应收", net: "冲减后应收", guidance: "收费参考说明（草稿）", settings: "填写律所抬头与收款账户",
  historyEmpty: "暂无约定版本。", base: "基础费", trigger: "触发条件", rate: "小时费率",
};
const en: Record<keyof typeof zh, string> = {
  history: "Agreement versions and termination", version: "Version", signed: "Signed on", saved: "Saved at", notes: "Notes",
  historyNote: "Only recorded versions are shown. Existing receivables retain their original terms.",
  terminated: "Terminated", terminationNote: "Termination stops new assessments. Existing debts, cash and tax records remain. Create a new agreement for later work.",
  date: "Effective date", reason: "Reason", terminate: "Record termination", terminateDone: "Termination recorded.",
  credit: "Receivable credits and corrections", creditNote: "A credit reduces the debt. Record actual refunds or red tax invoices separately first when needed. Cumulative assessments still deduct the original assessed amount so waived fees are not charged again.",
  target: "Original receivable", amount: "Credit amount", save: "Record receivable credit", done: "Credit recorded. The original debt and cash/tax records remain.",
  none: "No credits recorded.", reverse: "Reverse an incorrect credit", reverseTarget: "Credit to reverse", reverseDate: "Reversal date", reverseReason: "Reversal reason",
  reverseDone: "Credit reversed. Its original record and correction reason remain.", reversed: "Reversed", active: "Active", busy: "Saving…",
  original: "Original debt", net: "Debt after credits", guidance: "Fee guidance (draft)", settings: "Set firm heading and payment account",
  historyEmpty: "No saved agreement versions.", base: "Base fee", trigger: "Trigger", rate: "Hourly rate",
};
const de: Record<keyof typeof zh, string> = {
  history: "Vereinbarungsversionen und Beendigung", version: "Version", signed: "Unterzeichnet am", saved: "Gespeichert am", notes: "Notizen",
  historyNote: "Nur tatsächlich gespeicherte Versionen werden angezeigt. Bestehende Forderungen behalten ihre ursprünglichen Bedingungen.",
  terminated: "Beendet", terminationNote: "Die Beendigung stoppt neue Abrechnungen. Forderungen, Zahlungen und Steuerbelege bleiben erhalten. Für weitere Arbeit eine neue Vereinbarung anlegen.",
  date: "Wirksamkeitsdatum", reason: "Grund", terminate: "Beendigung erfassen", terminateDone: "Beendigung gespeichert.",
  credit: "Forderungsminderungen und Korrekturen", creditNote: "Eine Minderung reduziert die Schuld. Tatsächliche Erstattungen und Steuerkorrekturen zuvor getrennt erfassen. Kumulative Abrechnungen berücksichtigen weiterhin den ursprünglichen Betrag, damit erlassene Gebühren nicht erneut berechnet werden.",
  target: "Ursprüngliche Forderung", amount: "Minderungsbetrag", save: "Forderungsminderung erfassen", done: "Minderung gespeichert. Ursprüngliche Forderung, Zahlungen und Steuerbelege bleiben erhalten.",
  none: "Keine Minderungen erfasst.", reverse: "Fehlerhafte Minderung zurücknehmen", reverseTarget: "Minderung auswählen", reverseDate: "Datum der Rücknahme", reverseReason: "Grund der Rücknahme",
  reverseDone: "Minderung zurückgenommen. Original und Korrekturgrund bleiben erhalten.", reversed: "Zurückgenommen", active: "Wirksam", busy: "Wird gespeichert…",
  original: "Ursprüngliche Forderung", net: "Forderung nach Minderungen", guidance: "Gebührenhinweise (Entwurf)", settings: "Kanzleikopf und Zahlungskonto eintragen",
  historyEmpty: "Keine gespeicherten Vereinbarungsversionen.", base: "Grundgebühr", trigger: "Auslöser", rate: "Stundensatz",
};
export const adjustmentCopy = () => ({ zh, en, de })[currentLocale()];
