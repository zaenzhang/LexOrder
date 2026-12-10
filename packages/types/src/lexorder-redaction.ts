/** LW-P7B-R: offsets are UTF-16 indices in a single extracted segment. */
export type RedactionKind = "person" | "organization" | "resident_id" | "mobile" | "landline" | "bank_card" | "credit_code" | "passport" | "plate" | "email" | "wechat" | "address";
export type RedactionConfidence = "high" | "medium" | "low";
export type RedactionDetectionSource = "pattern" | "dictionary" | "model";
export type RedactionFormat = "text" | "docx" | "pdf";
export type RedactionBox = { x: number; y: number; width: number; height: number };
export type RedactionSegment = {
  id: string;
  documentId: string;
  text: string;
  label: string;
  page?: number;
  part?: string;
  source: "text" | "docx" | "pdf-text" | "ocr" | "metadata";
  /** Normalized coordinates, top-left origin, after PDF crop and rotation. */
  regions?: Array<{ start: number; end: number; box: RedactionBox }>;
};
export type RedactionEdit = { segmentId: string; start: number; end: number; original: string; replacement: string };
export type RedactionDestination = {
  id: string;
  label: string;
  execution: "local" | "remote";
  destination: string;
  model: string;
};
export type RedactionOptions = {
  warnings: string[];
  nameModels: RedactionDestination[];
  ocrEngines: Array<RedactionDestination & { regions: boolean }>;
  defaultOcrEngineId?: string;
  batches: Array<{ id: string; createdAt: string; fileCount: number }>;
};
export type RedactionPreviewRequest = { paths: string[]; nameModelId?: string; ocrEngineId?: string; sessionId?: string };
export type RedactionDocument = {
  id: string;
  path: string;
  format: RedactionFormat;
  sha256: string;
  segments: RedactionSegment[];
  warnings: string[];
};
export type RedactionCandidate = {
  id: string;
  documentId: string;
  segmentId: string;
  start: number;
  end: number;
  kind: RedactionKind;
  original: string;
  mappingId: string;
  replacement: string;
  confidence: RedactionConfidence;
  source: RedactionDetectionSource;
  notes?: string[];
};
export type RedactionPreview = {
  previewId: string;
  createdAt: string;
  mapRevision: number;
  documents: RedactionDocument[];
  candidates: RedactionCandidate[];
  destinations: RedactionDestination[];
  warnings: string[];
};
export type RedactionSelection = { candidateId: string; selected: boolean; replacement: string };
export type RedactionApplyRequest = { previewId: string; mapRevision: number; selections: RedactionSelection[] };
export type RedactionOutput = { sourcePath: string; path: string; format: RedactionFormat; sha256: string };
export type RedactionResult = { batchId: string; mapRevision: number; files: RedactionOutput[]; warnings: string[] };
export type RedactionRestoreRequest = { batchId: string };
