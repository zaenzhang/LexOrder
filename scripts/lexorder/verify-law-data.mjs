// LW-TAKEOVER-D3: a one-off local check of a Lexorder law data archive. Not a test; nothing runs it automatically.
// Usage: bun scripts/lexorder/verify-law-data.mjs <lexorder-law-data.tar.gz | .zip> [--keep]
// Bun loads the server's TypeScript sources directly. Everything is installed under a new temporary folder.
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";

const [archiveArgument, ...flags] = process.argv.slice(2);
if (!archiveArgument || !/\.(?:tar\.gz|tgz|zip)$/iu.test(archiveArgument)) {
  console.error("Usage: bun scripts/lexorder/verify-law-data.mjs <lexorder-law-data.tar.gz | .zip> [--keep]");
  process.exit(2);
}
const archive = resolve(archiveArgument);
const keep = flags.includes("--keep");

const { importStatuteSource, getStatuteSourceStatus, installedSourcePath } = await import("../../apps/server/src/lexorder/statute-sources/service.ts");
const { lawDataSource } = await import("../../apps/server/src/lexorder/statute-sources/registry.ts");
const { lookupStatute } = await import("../../apps/server/src/lexorder/statute-library.ts");
const { searchCases } = await import("../../apps/server/src/lexorder/case-library/service.ts");
const { CaseSearchQuerySchema } = await import("../../packages/types/src/lexorder-case-library.ts");

const root = await mkdtemp(join(tmpdir(), "lexorder-law-data-verify-"));
// A throwaway server configuration: lexorderSettingsPath() resolves next to configPath, so nothing touches the real settings.
const config = { configPath: join(root, "server.json"), readOnly: false, workspaces: [] };
const upload = { files: [{ name: basename(archive), bytes: new Uint8Array(await readFile(archive)) }] };

/** Starts the same import the settings page starts (prebuilt format for this source) and waits for it to finish. */
async function importKind(kind) {
  let status = await importStatuteSource(config, upload, lawDataSource, kind);
  while (status.phase === "importing" || status.phase === "downloading") {
    await new Promise(done => setTimeout(done, 250));
    status = await getStatuteSourceStatus(config, lawDataSource, kind);
  }
  return status;
}

/** Three entries spread over a list: first, middle and last. */
const spread = items => [...new Set([0, Math.floor(items.length / 2), items.length - 1])].filter(index => index >= 0).map(index => items[index]);
const short = text => (text ?? "").replace(/\s+/gu, " ").slice(0, 60);
let problems = 0;

try {
  console.log(`Archive: ${archive}`);
  console.log(`Temporary folder: ${root}\n`);

  const statutes = await importKind("statutes");
  console.log("== Statutes ==");
  console.log(`phase=${statutes.phase} version=${statutes.version ?? "—"} statutes=${statutes.importedStatutes} articles=${statutes.importedArticles}`);
  console.log(`skipped=${statutes.skipped.length} failures=${statutes.failures.length}${statutes.error ? ` error=${statutes.error}` : ""}`);
  for (const failure of statutes.failures.slice(0, 5)) console.log(`  failure: ${failure.path} ${failure.reason}`);
  if (statutes.phase !== "ready") problems += 1;
  else {
    const directory = installedSourcePath(config, lawDataSource, "statutes");
    const index = JSON.parse(await readFile(join(directory, "index.json"), "utf8"));
    for (const entry of spread(index.statutes)) {
      const file = JSON.parse(await readFile(join(directory, entry.file), "utf8"));
      const article = file.articles[0];
      const asOf = entry.effectiveFrom;
      const result = await lookupStatute(config, { law: entry.title, article: article.label, asOf });
      const ok = result.status === "found" && result.article.text === article.text;
      if (!ok) problems += 1;
      console.log(`  lookupStatute ${entry.title} ${article.label} asOf=${asOf}: ${result.status}`
        + (result.status === "found" ? ` source=${result.sourceKind} sameText=${result.article.text === article.text} · ${short(result.citation)}` : ` · ${result.message}`));
    }
  }

  const cases = await importKind("cases");
  console.log("\n== Cases ==");
  console.log(`phase=${cases.phase} version=${cases.version ?? "—"} cases=${cases.importedCases}`);
  console.log(`skipped=${cases.skipped.length} failures=${cases.failures.length}${cases.error ? ` error=${cases.error}` : ""}`);
  if (cases.phase !== "ready") problems += 1;
  else {
    const directory = installedSourcePath(config, lawDataSource, "cases");
    const index = JSON.parse(await readFile(join(directory, "index.json"), "utf8"));
    for (const item of spread(index.cases)) {
      const term = item.caseNo ?? item.title;
      const byText = await searchCases(config, CaseSearchQuerySchema.parse({ q: term, limit: 100 }));
      const foundByText = byText.items.some(found => found.id === item.id);
      const statute = item.relatedStatutes.find(related => related.articles.length);
      const byStatute = statute
        ? await searchCases(config, CaseSearchQuerySchema.parse({ law: statute.law, article: statute.articles[0], limit: 100 }))
        : null;
      const foundByStatute = byStatute ? byStatute.total > 0 && (byStatute.total > 100 || byStatute.items.some(found => found.id === item.id)) : null;
      if (!foundByText || foundByStatute === false) problems += 1;
      console.log(`  searchCases "${short(term)}": total=${byText.total} contains=${foundByText}`
        + (statute ? ` · law=${statute.law} ${statute.articles[0]}: total=${byStatute?.total} contains=${foundByStatute}` : " · no related statute"));
    }
  }
  console.log(`\n${problems ? `${problems} check(s) need attention.` : "All checks passed."}`);
} finally {
  if (keep) console.log(`Kept ${root}`);
  else await rm(root, { recursive: true, force: true });
}
process.exit(problems ? 1 : 0);
