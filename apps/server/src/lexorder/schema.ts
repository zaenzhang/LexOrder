// Bundle this leaf-only boundary after tsc; packaged Node servers do not ship workspace TypeScript.
export { LegalContextInputSchema, LegalContextSchema, DeadlineMatterSnapshotSchema } from "@legalwork/types/lexorder-legal-context";
export type { LegalContext, LegalContextView, LegalJurisdiction, DeadlineMatterSnapshot } from "@legalwork/types/lexorder-legal-context";

export { MatterPartySchema, MatterFactsPatchSchema, MatterFactsSchema } from "@legalwork/types/lexorder-matter";
export type { MatterFacts, MatterFactsPatch, MatterParty } from "@legalwork/types/lexorder-matter";

export { EvidenceBundleMapSchema, EvidenceListSchema, EvidenceListWriteSchema, EvidenceExportErrorSchema, EvidenceExportProgressSchema } from "@legalwork/types/lexorder-evidence";
export type { EvidenceBundleMap, EvidenceList, EvidenceListWrite, EvidenceView } from "@legalwork/types/lexorder-evidence";

export { DEFAULT_MODEL_MIRROR, modelSourceProblem } from "@legalwork/types/lexorder-model-source";
export type { ModelSourceSettings } from "@legalwork/types/lexorder-model-source";

export * from "@legalwork/types/lexorder-dates";

export * from "@legalwork/types/lexorder-review-pack";

export * from "@legalwork/types/lexorder-cite-check";

export * from "@legalwork/types/lexorder-service";

export * from "@legalwork/types/lexorder-matter-ledger";

// Runtime schemas of the newer LexOrder modules reach the packaged server only through this bundle.
export { CaseDocumentSchema, CaseIndexSchema, CaseSearchQuerySchema } from "@legalwork/types/lexorder-case-library";
export { ConnectCallSchema, ConnectSettingsSchema } from "@legalwork/types/lexorder-connect";
export {
  JurisdictionActivationStateSchema, JurisdictionActivationToggleSchema, JurisdictionActivationViewSchema, JurisdictionPracticeSchema, JurisdictionProfileViewSchema,
} from "@legalwork/types/lexorder-jurisdiction-profile";
export { SourceLocatorSchema } from "@legalwork/types/file-source";
export { LawDataCatalogSchema, LawDataInstalledSchema, LawDataSettingsSchema } from "@legalwork/types/lexorder-law-data";
export { ResearchNoteKindSchema, ResearchNotesSeedSchema } from "@legalwork/types/lexorder-research-notes";
export { lawrefbookCategories, statuteMarkdownPath } from "@legalwork/types/lexorder-statute-sources";
export { MatterFeedEventSchema } from "@legalwork/types/lexorder-watch";
