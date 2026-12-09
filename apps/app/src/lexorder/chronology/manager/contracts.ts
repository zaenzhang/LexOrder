/** The original Goose manager's pure view contract, supplied by the case server. */
export type {
  ChronologyFixedMaterial, ChronologyMaterialStatusRow, ChronologyPrimaryAction, ChronologyPrimaryResponse,
  ChronologySummary, ChronologyViewListItem, ChronologyViewListResponse, ChronologyEventType,
  ChronologyReviewState, ChronologyViewDraft, ChronologyViewMatch, ChronologyViewMode, ChronologyViewRule,
  ChronologyFocusProgress,
  ChronologyEventRow, ChronologyManagerMaterial, ChronologyManagerReview, ChronologyManagerSnapshot,
} from "@legalwork/types/lexorder-chronology-manager"

export type Names = { en: string; zh: string; de?: string }
export type ChronologyAttentionBasis = { reason: string; differences: string[] } | string
export type ChronologyLanding = "review" | "undated" | "outside" | "key"
