// Pure view types retained from later Goose chronology-manager/data.ts.
import type { ChronologyManagerReview, ChronologyManagerSnapshot } from "./contracts"
export type ReviewFlag = ChronologyManagerReview["flag"]
export type Attention = Pick<ChronologyManagerReview, "eventId" | "contentHash" | "materialVersionId" | "flag" | "relatedEventIds" | "comparisonDigest" | "basis" | "sourcePinIds">
export type CardSpread = ChronologyManagerSnapshot["spreads"][string]
