import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { MatterLedgerImportResult, MatterLedgerResponse } from "../../../../../packages/types/src/lexorder-matter-ledger";

export type LedgerFilters = { stage: string; assignee: string; query: string };

type LedgerExport = { filename: string; contentType: string; base64: string };

function ledgerQuery(filters: LedgerFilters): string {
  const params = new URLSearchParams();
  if (filters.stage) params.set("stage", filters.stage);
  if (filters.assignee) params.set("assignee", filters.assignee);
  if (filters.query) params.set("query", filters.query);
  return params.size ? "?" + params.toString() : "";
}

export function getLedger(client: LegalworkServerClient, filters: LedgerFilters, signal?: AbortSignal) {
  return client.lexorder<MatterLedgerResponse>("/ledger" + ledgerQuery(filters), { signal });
}

export async function exportLedger(client: LegalworkServerClient, filters: LedgerFilters): Promise<void> {
  const file = await client.lexorder<LedgerExport>("/ledger/export" + ledgerQuery(filters));
  const bytes = Uint8Array.from(atob(file.base64), character => character.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: file.contentType }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("无法读取导入文件。"));
        return;
      }
      resolve(reader.result.slice(reader.result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(new Error("无法读取导入文件。"));
    reader.readAsDataURL(file);
  });
}

export async function importLedger(client: LegalworkServerClient, file: File) {
  const contentBase64 = await readBase64(file);
  return client.lexorder<MatterLedgerImportResult>("/ledger/import", {
    method: "POST",
    body: { fileName: file.name, contentBase64 },
  });
}
