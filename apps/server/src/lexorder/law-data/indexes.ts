import { openSqlite, type SqliteHandle } from "../../runtime-db.js";

/**
 * Release packs carry no full-text index; one is built here after the download is verified. Trigram tokens match
 * Chinese substrings of three or more characters; shorter terms fall back to instr() over the same text.
 */
async function build(path: string, signal: AbortSignal, sql: string): Promise<void> {
  signal.throwIfAborted();
  const db = await openSqlite(path);
  try { db.exec(`pragma journal_mode = off; pragma synchronous = off; begin; ${sql}; commit; vacuum;`); }
  finally { db.close(); }
  signal.throwIfAborted();
}

export const indexStatutePack = (path: string, signal: AbortSignal) => build(path, signal, `
  create table article_keys(id integer primary key, statute_id text not null, seq integer not null);
  insert into article_keys(statute_id, seq) select statute_id, seq from articles order by statute_id, seq;
  create virtual table articles_fts using fts5(text, content = '', tokenize = 'trigram');
  insert into articles_fts(rowid, text) select k.id, a.text from article_keys k join articles a using (statute_id, seq)`);

export const indexCasePack = (path: string, signal: AbortSignal) => build(path, signal, `
  create table case_text(id integer primary key, case_id text not null unique, text text not null);
  insert into case_text(case_id, text) select c.id, coalesce(c.title, '') || char(10) || coalesce(c.holding, '') || char(10)
    || coalesce(c.keywords, '') || char(10) || coalesce(c.case_no, '') || char(10) || coalesce(c.court, '') || char(10)
    || coalesce(c.ref_no, '') || char(10) || coalesce(c.cause, '') || char(10)
    || coalesce((select group_concat(text, char(10)) from (select text from case_paragraphs p where p.case_id = c.id order by seq)), '')
    from cases c;
  create virtual table case_fts using fts5(text, content = 'case_text', content_rowid = 'id', tokenize = 'trigram');
  insert into case_fts(case_fts) values ('rebuild')`);

/** A WHERE clause and its values that keep rows whose `text` contains every term; `id` is the row's id in `fts`. */
export function textMatch(terms: readonly string[], fts: string, id: string, text: string): { sql: string; values: string[] } {
  const parts = terms.map(term => term.length >= 3
    ? { sql: `${id} in (select rowid from ${fts} where ${fts} match ?)`, value: `"${term.replaceAll("\"", "\"\"")}"` }
    : { sql: `instr(${text}, ?) > 0`, value: term });
  return { sql: parts.map(part => part.sql).join(" and ") || "1", values: parts.map(part => part.value) };
}

/**
 * Opens a pack for one call and closes it, so a newer version can replace the file on Windows. Read-only: a pack
 * removed by an update in the meantime fails to open instead of coming back as an empty file.
 */
export async function withPack<T>(path: string, read: (db: SqliteHandle) => T): Promise<T> {
  const db = await openSqlite(path, { readonly: true });
  try { return read(db); }
  finally { db.close(); }
}
