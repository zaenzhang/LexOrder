import { afterEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { bundledContentDeclaration, skillContentApplicability, skillContentFingerprintText } from "./content-applicability.js";
import { listSkillsInDir } from "./skills.js";
import { parseFrontmatter } from "./frontmatter.js";
import { DEADLINE_SKILLS } from "./calendar/deadline-rules.js";
import { deadlineSkillInstructions } from "./calendar/skills.js";

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });
test("native skill discovery carries explicit scope and a single canonical content fingerprint", async () => {
  const root = await mkdtemp(join(tmpdir(), "synthetic-content-applicability-")); roots.push(root);
  const folder = join(root, "english-name"); await mkdir(folder);
  const body = "# Synthetic instructions\nKeep evidence separate from decisions.\n";
  await writeFile(join(folder, "SKILL.md"), `---\nname: english-name\ndescription: Synthetic description\napplicability:\n  kind: jurisdictions\n  codes: [cn-mainland, DE, cn-mainland]\n---\n\n${body}`);
  const items = await listSkillsInDir(root, "project");
  expect(items).toHaveLength(1);
  expect(items[0].title).toBe("Synthetic instructions");
  expect(items[0].applicability).toEqual({ kind: "jurisdictions", codes: ["cn-mainland", "DE"] });
  expect(items[0].contentDigest).toBe(createHash("sha256").update(skillContentFingerprintText("Synthetic description", body)).digest("hex"));
  await writeFile(join(folder, "SKILL.md"), `---\nname: english-name\ndescription: Synthetic description\napplicability:\n  kind: jurisdictions\n  codes: [unknown]\n---\n\n${body}`);
  expect((await listSkillsInDir(root, "project"))[0].applicability?.kind).toBe("unspecified");
});

test("reviewed shipped workflows have maintained declarations; name changes preserve content while instruction edits lose the default", async () => {
  for (const name of ["workflow-assistant-due-diligence", "workflow-invoice-setup", "workflow-firm-knowledge", "workflow-suggest-timesheet"]) {
    const raw = await readFile(new URL(`../resources/core-opencode/skills/${name}/SKILL.md`, import.meta.url), "utf8");
    const { data, body } = parseFrontmatter(raw);
    if (typeof data.description !== "string") throw new Error("Missing bundled description");
    const digest = createHash("sha256").update(skillContentFingerprintText(data.description, body)).digest("hex");
    expect(bundledContentDeclaration(digest)?.id).toBe(name);
    expect(skillContentApplicability({ contentDigest: digest }).kind).toBe("general");
    const edited = createHash("sha256").update(skillContentFingerprintText(data.description, `${body}\nPersonal additional rule.`)).digest("hex");
    expect(skillContentApplicability({ contentDigest: edited }).kind).toBe("unspecified");
    expect(skillContentFingerprintText(data.description, body)).toBe(skillContentFingerprintText(data.description, `${body}\n<!-- legalwork:resources:start -->\nmanaged links\n<!-- legalwork:resources:end -->`));
  }
});

test("every current shipped original has an audited declaration, including plugin skills and both help routers", async () => {
  const mainlandOnly = new Set(["cn-citation-format", "cn-cite-check", "cn-civil-deadlines", "cn-court-sms", "cn-legal-drafting", "lexorder-cn-case", "source-navigation"]);
  let count = 0;
  for (const directory of ["core-opencode/skills", "lexorder/skills", "lexorder/plugins/cn-sources/skills"]) {
    for (const item of await listSkillsInDir(fileURLToPath(new URL(`../resources/${directory}/`, import.meta.url)), "global")) {
      expect(bundledContentDeclaration(item.contentDigest)?.id).toBe(item.name);
      expect(skillContentApplicability(item)).toEqual(mainlandOnly.has(item.name) ? { kind: "jurisdictions", codes: ["cn-mainland"] } : { kind: "general", codes: [] });
      count++;
    }
  }
  expect(count).toBe(27);
  const root = await mkdtemp(join(tmpdir(), "synthetic-skill-creator-")); roots.push(root);
  await mkdir(join(root, "skill-creator"));
  await writeFile(join(root, "skill-creator", "SKILL.md"), await readFile(new URL("../../app/src/app/data/skill-creator.md", import.meta.url), "utf8"));
  const item = (await listSkillsInDir(root, "global"))[0];
  expect(bundledContentDeclaration(item.contentDigest)?.id).toBe("skill-creator");
  expect(skillContentApplicability(item)).toEqual({ kind: "general", codes: [] });
});

test("existing generated deadline originals resolve exact jurisdictions, while edited copies stay unspecified", async () => {
  const root = await mkdtemp(join(tmpdir(), "synthetic-generated-deadlines-")); roots.push(root);
  for (const skill of DEADLINE_SKILLS) {
    await mkdir(join(root, skill.name));
    await writeFile(join(root, skill.name, "SKILL.md"), deadlineSkillInstructions(skill));
  }
  for (const item of await listSkillsInDir(root, "global")) {
    const source = DEADLINE_SKILLS.find(skill => skill.name === item.name);
    if (!source) throw new Error("Unrecognized synthetic deadline source");
    expect(item.applicability).toBeUndefined();
    expect(bundledContentDeclaration(item.contentDigest)?.id).toBe(item.name);
    expect(skillContentApplicability(item)).toEqual({ kind: "jurisdictions", codes: [source.jurisdiction] });
    await writeFile(join(root, item.name, "SKILL.md"), `${deadlineSkillInstructions(source)}\nPersonal extra rule.\n`);
  }
  for (const item of await listSkillsInDir(root, "global")) expect(skillContentApplicability(item).kind).toBe("unspecified");
});

test("substantive review originals require runtime case scope and preserve the boundary with mechanical work", async () => {
  for (const name of ["workflow-assistant-due-diligence", "start-tabular-review", "author-review-prompts", "docx-edit"]) {
    const text = await readFile(new URL(`../resources/core-opencode/skills/${name}/SKILL.md`, import.meta.url), "utf8");
    expect(text).toContain("lexorder_legal_forum({})");
    expect(text).toContain("lexorder_matter_facts({})");
    expect(text).toContain("governing law");
    expect(text).toContain("asOf");
    expect(text).toMatch(/fixed system (?:prompt|message)/u);
    expect(text).toMatch(/(?:scope|qualifications)/u);
  }
});
