import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { CaseDocumentSchema } from "../schema.js";
import type { CaseIndexEntry } from "@legalwork/types/lexorder-case-library";
import { openSqlite } from "../../runtime-db.js";
import { exists } from "../../utils.js";

/** The full-text index beside an installed case library. Built at import, read-only afterwards. */
export const caseSearchIndexFile = "search.sqlite";

/**
 * Indexes title, holding, keywords, case details and the full paragraph text. Trigram tokens match Chinese
 * substrings of three or more characters; shorter terms fall back to a substring scan of the same text.
 */
export async function buildCaseSearchIndex(stage: string, cases: readonly CaseIndexEntry[], signal: AbortSignal): Promise<void> {
  const path = join(stage, caseSearchIndexFile);
  await rm(path, { force: true });
  const db = await openSqlite(path);
  try {
    db.exec(`pragma journal_mode = off; pragma synchronous = off;
      create table cases(id text primary key, text text not null);
      create virtual table cases_fts using fts5(text, content = 'cases', content_rowid = 'rowid', tokenize = 'trigram');
      begin;`);
    for (const item of cases) {
      signal.throwIfAborted();
      const document = CaseDocumentSchema.parse(JSON.parse(await readFile(join(stage, ...item.file.split("/")), "utf8")));
      const text = [item.title, item.holding, item.keywords.join(" "), item.caseNo ?? "", item.court ?? "", item.refNo ?? "", item.cause ?? "",
        ...document.paragraphs.map(paragraph => paragraph.text)].join("\n").normalize("NFKC").toLowerCase();
      db.run("insert into cases(id, text) values (?, ?)", [item.id, text]);
    }
    db.exec("commit; insert into cases_fts(cases_fts) values ('rebuild');");
  } finally {
    db.close();
  }
}

/**
 * IDs of cases whose text contains every term, or null when the library predates the index.
 * Each search opens and closes the file, so a newer import can replace the library folder (Windows keeps open files locked).
 */
export async function searchCaseText(root: string, terms: readonly string[]): Promise<Set<string> | null> {
  const path = join(root, caseSearchIndexFile);
  if (!await exists(path)) return null;
  const db = await openSqlite(path);
  try {
    const clauses = terms.map(term => term.length >= 3
      ? "rowid in (select rowid from cases_fts where cases_fts match ?)"
      : "instr(text, ?) > 0");
    const values = terms.map(term => term.length >= 3 ? `"${term.replaceAll("\"", "\"\"")}"` : term);
    return new Set(db.all(`select id from cases where ${clauses.join(" and ")}`, values).map(row => String(row.id)));
  } finally {
    db.close();
  }
}
