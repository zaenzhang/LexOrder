// Direct port from later Goose chronology-view/model.ts.
import type { ChronologyEventType, Names } from "./contracts"
type ChronologyLane = ChronologyEventType
type EventStatus = "pending" | "confirmed" | "disputed" | "rejected"
export const laneOrder: readonly ChronologyLane[] = [
  "contract_change", "delivery_performance", "payment", "notice_demand", "correspondence", "meeting", "ruling", "procedural_step", "other",
]

export const laneNames: Record<ChronologyLane, Names> = {
  contract_change: { zh: "合同与变更", en: "Contract and changes" },
  delivery_performance: { zh: "交付与履行", en: "Delivery and performance" },
  payment: { zh: "付款", en: "Payment" },
  notice_demand: { zh: "通知与催告", en: "Notices and demands" },
  correspondence: { zh: "函件往来", en: "Correspondence" },
  meeting: { zh: "会谈与会议", en: "Meetings" },
  ruling: { zh: "裁判与决定", en: "Rulings" },
  procedural_step: { zh: "诉讼程序", en: "Proceedings" },
  other: { zh: "其他", en: "Other" },
}

export const laneColor: Record<ChronologyLane, string> = {
  contract_change: "var(--chart-1)",
  delivery_performance: "var(--chart-4)",
  payment: "var(--chart-2)",
  notice_demand: "var(--chart-3)",
  correspondence: "var(--avatar-blue)",
  meeting: "var(--avatar-green)",
  ruling: "var(--avatar-pink)",
  procedural_step: "var(--chart-5)",
  other: "var(--muted-foreground)",
}

export const statusNames: Record<EventStatus, Names> = {
  pending: { zh: "待复核", en: "To review" },
  confirmed: { zh: "已确认", en: "Confirmed" },
  disputed: { zh: "有争议", en: "Disputed" },
  rejected: { zh: "已拒绝", en: "Rejected" },
}
