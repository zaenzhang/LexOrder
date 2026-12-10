/**
 * Smoke evaluation of case search ranking: runs every query of a law-data eval set (eval/case-search/<jurisdiction>.json)
 * through the server's own search over a cases pack, and prints Recall@10 and MRR@10 of each query's seed case, nDCG@10 over
 * the graded judgments, the zero-result rate and latency, overall and per case kind.
 *
 *   bun scripts/eval-case-search.ts --eval <eval.json> --pack <cases.sqlite[.gz]> [--pack-sha <sha256>] [--all-words] [--json]
 *
 * Searches run as the case library dialog sends them (partial matches on); `--all-words` requires every word, as the agent
 * tools do. A compressed pack, or one without the full-text index, is copied into a temporary folder and indexed there first.
 */
import { createReadStream, createWriteStream } from "node:fs";
import { copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { parseArgs } from "node:util";
import { createGunzip } from "node:zlib";
import { z } from "zod";
import { loadCaseLibrary, searchCaseLibrary } from "../src/lexorder/case-library/service.js";
import { indexCasePack, withPack } from "../src/lexorder/law-data/indexes.js";
import { CaseSearchQuerySchema } from "../src/lexorder/schema.js";

const EvalSetSchema = z.object({
  schemaVersion: z.literal(1),
  jurisdiction: z.string(),
  data: z.object({ pack: z.string().optional(), version: z.string().optional(), contentSha256: z.string().optional() }).default({}),
  queries: z.array(z.object({
    id: z.string(), q: z.string(), seedCase: z.string(), caseKind: z.string().default("案例"),
    judgments: z.record(z.string(), z.number().nonnegative()),
  })).min(1),
});
type Query = z.infer<typeof EvalSetSchema>["queries"][number];
type Outcome = { kind: string; recall: number; reciprocalRank: number; ndcg: number; zero: boolean; ms: number };

const { values: args } = parseArgs({ options: {
  eval: { type: "string" }, pack: { type: "string" }, "pack-sha": { type: "string" },
  "all-words": { type: "boolean", default: false }, json: { type: "boolean", default: false },
} });
if (!args.eval || !args.pack) {
  console.error("Usage: bun scripts/eval-case-search.ts --eval <eval.json> --pack <cases.sqlite[.gz]> [--pack-sha <sha256>] [--all-words] [--json]");
  process.exit(2);
}
const evalSet = EvalSetSchema.parse(JSON.parse(await readFile(args.eval, "utf8")));
const expectedSha = evalSet.data.contentSha256;
if (expectedSha && args["pack-sha"] && args["pack-sha"].toLowerCase() !== expectedSha.toLowerCase()) {
  console.error(`The eval set was generated from cases pack ${expectedSha}, not ${args["pack-sha"]}. Regenerate it or use that pack.`);
  process.exit(1);
}

const cutoff = 10;
const temporary = await mkdtemp(join(tmpdir(), "lexorder-case-eval-"));
try {
  const pack = await indexedPack(args.pack, temporary);
  const library = await loadCaseLibrary(pack);
  const search = (q: string) => searchCaseLibrary(library, CaseSearchQuerySchema.parse({ q, limit: cutoff, partial: !args["all-words"] }));
  await search(evalSet.queries[0].q); // Warm up before timing.
  const outcomes: Outcome[] = [];
  for (const query of evalSet.queries) {
    const started = performance.now();
    const result = await search(query.q);
    outcomes.push(score(query, result.items.map(item => item.id), result.total, performance.now() - started));
  }
  const groups: [string, Outcome[]][] = [["all", outcomes], ...[...new Set(outcomes.map(item => item.kind))].sort()
    .map((kind): [string, Outcome[]] => [kind, outcomes.filter(item => item.kind === kind)])];
  const report = {
    eval: args.eval, pack: args.pack, dataVersion: evalSet.data.version ?? null, cases: library.cases.length, partial: !args["all-words"],
    groups: groups.map(([kind, items]) => ({ kind, ...summarize(items) })),
  };
  if (args.json) console.log(JSON.stringify(report, null, 2));
  else printTable(report);
} finally {
  await rm(temporary, { recursive: true, force: true });
}

/** The pack itself when it already has the full-text index, otherwise an indexed copy in `folder`. */
async function indexedPack(path: string, folder: string): Promise<string> {
  if (!path.endsWith(".gz") && await withPack(path, db => Boolean(db.get("select 1 from sqlite_master where name = 'case_fts'")))) return path;
  const copy = join(folder, "cases.sqlite");
  if (path.endsWith(".gz")) await pipeline(createReadStream(path), createGunzip(), createWriteStream(copy));
  else await copyFile(path, copy);
  if (!await withPack(copy, db => Boolean(db.get("select 1 from sqlite_master where name = 'case_fts'")))) {
    await indexCasePack(copy, new AbortController().signal);
  }
  return copy;
}

function score(query: Query, ids: string[], total: number, ms: number): Outcome {
  const rank = ids.slice(0, cutoff).indexOf(query.seedCase) + 1;
  const gain = (relevance: number) => 2 ** relevance - 1;
  const dcg = ids.slice(0, cutoff).reduce((sum, id, index) => sum + gain(query.judgments[id] ?? 0) / Math.log2(index + 2), 0);
  const ideal = Object.values(query.judgments).sort((a, b) => b - a).slice(0, cutoff)
    .reduce((sum, relevance, index) => sum + gain(relevance) / Math.log2(index + 2), 0);
  return { kind: query.caseKind, recall: rank ? 1 : 0, reciprocalRank: rank ? 1 / rank : 0, ndcg: ideal ? dcg / ideal : 0, zero: total === 0, ms };
}

function summarize(items: readonly Outcome[]) {
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / (values.length || 1);
  const times = items.map(item => item.ms).sort((a, b) => a - b);
  return {
    queries: items.length,
    recallAt10: mean(items.map(item => item.recall)),
    mrrAt10: mean(items.map(item => item.reciprocalRank)),
    ndcgAt10: mean(items.map(item => item.ndcg)),
    zeroResultRate: mean(items.map(item => Number(item.zero))),
    meanMs: mean(times),
    p95Ms: times[Math.min(times.length - 1, Math.ceil(times.length * 0.95) - 1)] ?? 0,
  };
}

function printTable(report: { eval: string; pack: string; dataVersion: string | null; cases: number; partial: boolean; groups: ({ kind: string } & ReturnType<typeof summarize>)[] }) {
  console.log(`eval ${report.eval}\npack ${report.pack} (${report.cases} cases, data ${report.dataVersion ?? "unknown"})`);
  console.log(report.partial ? "partial matches on (as the case library dialog)\n" : "every word required (as the agent tools)\n");
  const header = ["kind", "queries", "Recall@10", "MRR@10", "nDCG@10", "zero", "mean ms", "p95 ms"];
  const rows = report.groups.map(group => [group.kind, String(group.queries), group.recallAt10.toFixed(3), group.mrrAt10.toFixed(3),
    group.ndcgAt10.toFixed(3), (group.zeroResultRate * 100).toFixed(1) + "%", group.meanMs.toFixed(1), group.p95Ms.toFixed(1)]);
  // CJK characters take two columns in a terminal.
  const length = (cell: string) => [...cell].reduce((sum, char) => sum + (char > "\u2e7f" ? 2 : 1), 0);
  const width = (column: number) => Math.max(...[header, ...rows].map(row => length(row[column])));
  const pad = (cell: string, column: number) => " ".repeat(width(column) - length(cell));
  for (const row of [header, ...rows]) console.log(row.map((cell, column) => column ? pad(cell, column) + cell : cell + pad(cell, column)).join("  "));
}
