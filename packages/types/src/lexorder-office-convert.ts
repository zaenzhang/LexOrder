export type LexorderOfficeEngine = "word" | "wps";

/** The native host resolves workspaceId; renderer requests never supply a root. */
export type LexorderOfficeConvertInput = {
  workspaceId: string;
  serverBaseUrl: string;
  path: string;
  engine?: "auto" | LexorderOfficeEngine;
};

export type LexorderOfficeConvertResult = {
  ok: true;
  status: "converted";
  message: string;
  sourcePath: string;
  sourceSha256: string;
  sourceChanged: boolean;
  pdfPath: string;
  engine: LexorderOfficeEngine;
  createdAt: string;
} | {
  ok: false;
  status: "unsupported" | "unavailable" | "failed";
  code: "platform_unsupported" | "office_unavailable" | "invalid_input"
    | "source_unavailable" | "source_changed" | "conversion_failed"
    | "conversion_timeout" | "destination_unavailable" | "local_project_required";
  message: string;
};
