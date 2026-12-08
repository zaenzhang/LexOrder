import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSkillFrontmatter, skillContentDigest } from "./skill-frontmatter.mjs";
import { readFile } from "node:fs/promises";

test("parses unquoted colons in skill descriptions like OpenCode", () => {
  const parsed = parseSkillFrontmatter("---\nname: caption-templates\ndescription: Review: client captions\n---\n\n# Captions\n");
  assert.equal(parsed.data.name, "caption-templates");
  assert.equal(parsed.data.description, "Review: client captions");
  assert.equal(parsed.content, "\n# Captions\n");
});

test("preserves valid YAML without sanitizing it", () => {
  const parsed = parseSkillFrontmatter("---\nname: caption-templates\ndescription: 'Review: client captions'\n---\nBody\n");
  assert.equal(parsed.data.description, "Review: client captions");
  assert.equal(parsed.content, "Body\n");
});

test("current published workflow seeds expose the reviewed Electron metadata fingerprints", async () => {
  const seeds = [
    ["workflow-assistant-due-diligence", "Due Diligence", "39bc32f9ee10155e8fd524e04964a9396dd2a21e74e72b90580dec0da860b98d"],
    ["workflow-firm-knowledge", "Work with wiki knowledge", "ec2c70799d91548ecbc1037c59b91bfe9712f18021252e61d161fbf0b8851aa6"],
    ["workflow-invoice-setup", undefined, "9cd3d568d0e553b884941e54588498f2703b043f3eda4c6351a827a93a3c08bd"],
    ["workflow-suggest-timesheet", "Suggest Timesheet", "2f8a34723ceac68baa6713bd03d67b9ad81d21ba88feb569dfd71ea4a4845f25"],
  ];
  for (const [name, title, digest] of seeds) {
    const raw = await readFile(new URL(`../../server/resources/core-opencode/skills/${name}/SKILL.md`, import.meta.url), "utf8");
    const parsed = parseSkillFrontmatter(raw);
    assert.equal(parsed.data.name, name);
    // Upstream seeds can omit kind; the native workflow-name identity remains.
    assert.ok(parsed.data.kind === "workflow" || name.startsWith("workflow-"));
    assert.equal(parsed.content.match(/^#\s+(.+)$/m)?.[1]?.trim(), title);
    assert.equal(skillContentDigest(parsed.data.description, parsed.content), digest);
    assert.equal(skillContentDigest(parsed.data.description, parsed.content.replace(/\r?\n/g, "\r\n")), digest);
    assert.notEqual(skillContentDigest(parsed.data.description, parsed.content + "\nFirm-authored instructions."), digest);
  }
});
