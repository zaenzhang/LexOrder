import { z } from "zod";
import type { MatterParty } from "./lexorder-matter.js";

const field = z.string().trim().max(500).optional();
export const MatterLedgerFieldsSchema = z.strictObject({
  receivedDate: z.union([z.iso.date(), z.literal("")]).optional(),
  stage: field,
  assignee: field,
  internalNumber: field,
  archiveNumber: field,
  /** Provenance for values added by the ledger importer. */
  ledgerImport: z.array(z.strictObject({
    status: z.literal("draft"),
    sourceId: z.string().min(1).max(100),
    fileName: z.string().min(1).max(255),
    sheet: z.string().max(100).optional(),
    row: z.number().int().positive(),
    partyText: z.string().max(5000).optional(),
    notes: z.array(z.string().max(500)).max(10),
  })).max(50).optional(),
});
export type MatterLedgerFields = z.infer<typeof MatterLedgerFieldsSchema>;

export type MatterLedgerDeadline = {
  id: string;
  title: string;
  date: string;
  overdue: boolean;
};

export type MatterLedgerRow = {
  workspaceId: string;
  name: string;
  caseNumber: string;
  cause: string;
  court: string;
  parties: MatterParty[];
  partyText: string;
  stage: string;
  assignee: string;
  receivedDate: string | null;
  internalNumber: string;
  archiveNumber: string;
  nextDeadline: MatterLedgerDeadline | null;
  status: "draft";
  basis: string;
  sourceUrls: string[];
  notes: string[];
};

export type MatterLedgerFilters = {
  stage?: string;
  assignee?: string;
  query?: string;
};

export type MatterLedgerIssue = {
  workspaceId: string;
  name: string;
  message: string;
};

export type MatterLedgerResponse = {
  rows: MatterLedgerRow[];
  issues: MatterLedgerIssue[];
};

export type MatterLedgerImportRow = {
  row: number;
  sheet?: string;
  caseNumber?: string;
  workspaceId?: string;
  status: "created" | "updated" | "skipped" | "error";
  message?: string;
};

export type MatterLedgerImportResult = {
  total: number;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  rows: MatterLedgerImportRow[];
};
