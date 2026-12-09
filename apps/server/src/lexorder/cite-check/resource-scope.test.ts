import { expect, test } from "bun:test";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeLegalContext } from "../legal-context-store.js";
import { lexorderResources } from "../resources.js";
import { loadCitationProfiles } from "./multi-jurisdiction.js";
import { runCiteCheck } from "./service.js";
import { runCiteWorkbench } from "./workbench-service.js";

test("both citation entrypoints verify mainland originals and can check a German case with the mainland library offline", async () => {
  const path = await mkdtemp(join(tmpdir(), "lexorder-citation-region-"));
  const workspace = { id: "synthetic-project", path };
  const text = "§ 433 BGB；《中华人民共和国民法典》第五百零九条。";
  const installed = Object.getOwnPropertyDescriptor(process, "resourcesPath");
  async function check(session: string) {
    const [report, workbench] = await Promise.all([
      runCiteCheck(workspace, session, { kind: "text", text }),
      runCiteWorkbench(workspace, session, { kind: "text", text, title: "合成文书", expectedReportId: null }),
    ]);
    if (report.status !== "checked" || workbench.result?.report.status !== "checked") throw new Error("Expected two reports");
    return [report, workbench.result.report];
  }
  try {
    await writeLegalContext(path, { forum: "cn-mainland", governingLaw: [], comparative: [] });
    for (const report of await check("mainland")) {
      expect(report.rows).toHaveLength(1);
      expect(report.rows[0]?.verification.articleStatus).toBe("found");
    }

    await writeLegalContext(path, { forum: "DE", governingLaw: [], comparative: [] });
    const source = lexorderResources(), partial = join(path, "lexorder");
    await mkdir(join(partial, "jurisdictions"), { recursive: true });
    for (const file of ["jurisdictions/index.json", "citation-profiles.json"]) {
      await copyFile(join(source, file), join(partial, file));
    }
    Object.defineProperty(process, "resourcesPath", { configurable: true, value: path });
    expect(lexorderResources()).toBe(partial);
    for (const report of await check("germany")) {
      expect(report.rows).toHaveLength(1);
      expect(report.rows[0]?.citation.raw).toBe("§ 433 BGB");
      expect(report.rows[0]?.verification.articleStatus).toBe("unresolved");
    }
  } finally {
    if (installed) Object.defineProperty(process, "resourcesPath", installed);
    else Reflect.deleteProperty(process, "resourcesPath");
    await rm(path, { recursive: true, force: true });
  }
});

test("a cross-border case loads each registered citation file and rejects conflicting profile owners", async () => {
  const path = await mkdtemp(join(tmpdir(), "lexorder-split-citations-"));
  const fixture = join(path, "lexorder");
  const previous = Object.getOwnPropertyDescriptor(process, "resourcesPath");
  try {
    const originals = await loadCitationProfiles();
    const writeProfiles = (file: string, codes: string[]) => writeFile(join(fixture, file), JSON.stringify({
      version: 1, status: "draft", profiles: originals.filter(profile => codes.includes(profile.jurisdiction)),
    }));
    await mkdir(join(fixture, "jurisdictions"), { recursive: true });
    await writeFile(join(fixture, "jurisdictions", "index.json"), JSON.stringify({
      schemaVersion: 1, version: "split-test", profiles: [
        { jurisdiction: "DE", resources: { citationProfiles: "de.json" } },
        { jurisdiction: "FR", resources: { citationProfiles: "fr.json" } },
        { jurisdiction: "JP", resources: { citationProfiles: "fr.json" } },
      ],
    }));
    await writeProfiles("de.json", ["DE", "JP"]);
    await writeProfiles("fr.json", ["FR"]);
    Object.defineProperty(process, "resourcesPath", { configurable: true, value: path });
    await writeLegalContext(path, { forum: "DE", governingLaw: ["FR"], comparative: ["JP"] });
    const check = () => runCiteCheck({ path, id: "split-case" }, "split-references", {
      kind: "text", text: "§ 433 BGB · Code civil, article 1103 · 民法第123条",
    });
    const report = await check();
    if (report.status !== "checked") throw new Error("Expected a checked report");
    expect(report.rows.map(row => row.citation.raw)).toEqual(["§ 433 BGB", "Code civil, article 1103"]);
    expect(report.jurisdictionCoverage?.unsupported).toContain("JP");
    await writeProfiles("fr.json", ["DE", "FR"]);
    await expect(check()).rejects.toMatchObject({ status: 500, code: "lexorder_citation_profiles" });
  } finally {
    if (previous) Object.defineProperty(process, "resourcesPath", previous);
    else Reflect.deleteProperty(process, "resourcesPath");
    await rm(path, { recursive: true, force: true });
  }
});
