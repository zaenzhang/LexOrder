import type { LegalworkServerClient } from "@/app/lib/legalwork-server";

type FieldInfo = {
  key: string;
  label: string;
  description: string;
  required: boolean;
  example: unknown;
};

export type DraftingField = FieldInfo & (
  | { type: "text" | "multiline" | "amount" }
  | { type: "list"; fields: DraftingField[] }
);

export type DraftingValues = { [key: string]: string | number | DraftingValues[] };

export type DraftingCatalog = {
  templates: Array<{
    id: string;
    title: string;
    description: string;
    fields: DraftingField[];
    prefill?: Record<string, unknown>;
  }>;
  styles: Array<{ id: string; name: string; description?: string }>;
};

export type DocumentDraftInput = {
  draftId: string;
  templateId: string;
  styleId: string;
  fields: DraftingValues;
};

export type DocumentDraftResult = {
  relativePath: string;
  sha256: string;
  contentId: string | null;
  labelStatus: "written" | "not-written" | "not-applicable";
  warnings: string[];
  message: string;
  fonts: {
    source: "provided" | "server" | "unverified";
    title: string;
    body: string;
    heading1: string;
    heading2: string;
    letterhead: string;
    signature: string;
    pageNumber: string;
    unverified: string[];
  };
};

function workspacePath(workspaceId: string) {
  return "/workspaces/" + encodeURIComponent(workspaceId);
}

export function listDraftingTemplates(client: LegalworkServerClient, workspaceId: string, signal?: AbortSignal) {
  return client.lexorder<DraftingCatalog>(workspacePath(workspaceId) + "/document-templates", { signal });
}

export function createDocumentDraft(client: LegalworkServerClient, workspaceId: string, input: DocumentDraftInput) {
  return client.lexorder<DocumentDraftResult>(workspacePath(workspaceId) + "/document-draft", {
    method: "POST",
    body: input,
  });
}
