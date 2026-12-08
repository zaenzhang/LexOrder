import { afterEach, expect, test } from "bun:test";
import { localizedBundledContent } from "../src/lexorder/content-catalog-labels";
import { availableLibrarySkills, workflowLibraryLabel } from "../src/lexorder/content-library";
import { workflowDisplayName } from "../src/react-app/domains/settings/state/workflow-document";
import { setLocale } from "../src/i18n";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { parseFrontmatter } from "../../server/src/frontmatter";
import { skillContentFingerprintText } from "@legalwork/types/content-applicability";

afterEach(() => setLocale("en"));
const chronologyDigest = "3369928a6633e24a3c54372ce504c2880c9253229b6e2aa921eac7daa50e15aa";

test("reviewed source metadata translates every installed execution identity in Chinese, English and German", () => {
  for (const [locale, title] of [["zh", "生成事实时间线"], ["en", "Generate factual chronology"], ["de", "Sachverhaltschronologie erstellen"]] satisfies ["zh" | "en" | "de", string][]) {
    setLocale(locale);
    for (const name of ["workflow-cn-chronology", "workflow-cn-chronolo-ab12cd34-workflow-cn-chronology", "Workflow Cn Chronology"]) {
      const item = { name, title: "Workflow Cn Chronology", contentDigest: chronologyDigest };
      expect(workflowLibraryLabel(item)).toBe(title);
      expect(item.name).toBe(name);
    }
  }
});

test("same-name custom work, renamed copies and unknown legacy records retain their actual titles", () => {
  setLocale("zh");
  expect(workflowLibraryLabel({ name: "workflow-cn-chronology", title: "My own chronology", contentDigest: "custom-body" })).toBe("My own chronology");
  expect(workflowLibraryLabel({ name: "workflow-cn-chronolo-ab12cd34-workflow-cn-chronology", title: "律所修改后的流程", contentDigest: "edited-body" })).toBe("律所修改后的流程");
  expect(workflowLibraryLabel({ name: "workflow-legacy-import", title: "Workflow Cn Chronology" })).toBe("Workflow Cn Chronology");
  expect(workflowDisplayName("workflow-cn-chronology")).toBe("Cn Chronology");
  expect(workflowDisplayName("workflow-assistant-personal-review")).toBe("Personal Review");
  expect(localizedBundledContent({ contentDigest: "unknown" })).toBeUndefined();
});

test("available content deduplicates execution identity while retaining separately saved same-title items", () => {
  const first = { name: "workflow-original", title: "Same title", path: "/synthetic/first" };
  const other = { name: "workflow-other", title: "Same title", path: "/synthetic/other" };
  expect(availableLibrarySkills([first, { ...first, path: "/shadowed" }, other])).toEqual([first, other]);
});

test("the actual current shipped seed metadata translates in all locales and authored changes keep their text", async () => {
  const expected = [
    ["workflow-assistant-due-diligence", "尽职调查", "Due diligence", "Due Diligence"],
    ["workflow-firm-knowledge", "整理知识库", "Work with wiki knowledge", "Wiki-Wissen pflegen"],
    ["workflow-invoice-setup", "设置账单模板", "Set up an invoice template", "Rechnungsvorlage einrichten"],
    ["workflow-suggest-timesheet", "整理工时建议", "Suggest timesheet entries", "Zeiteinträge vorschlagen"],
  ] satisfies Array<[string, string, string, string]>;
  for (const [name, zh, en, de] of expected) {
    const raw = await readFile(new URL(`../../server/resources/core-opencode/skills/${name}/SKILL.md`, import.meta.url), "utf8");
    const { data, body } = parseFrontmatter(raw);
    if (typeof data.description !== "string") throw new Error("Missing actual seed description");
    const entry = { name, title: body.match(/^#\s+(.+)$/m)?.[1]?.trim(), description: data.description,
      contentDigest: createHash("sha256").update(skillContentFingerprintText(data.description, body)).digest("hex") };
    for (const [locale, title] of [["zh", zh], ["en", en], ["de", de]] satisfies ["zh" | "en" | "de", string][]) {
      setLocale(locale);
      expect(workflowLibraryLabel(entry)).toBe(title);
      expect(localizedBundledContent(entry)?.description).toBeTruthy();
      expect(entry.name).toBe(name);
    }
    const renamed = /^#\s+(.+)$/m.test(body) ? body.replace(/^#\s+(.+)$/m, "# My firm's workflow") : "# My firm's workflow\n" + body;
    const authored = { ...entry, title: "My firm's workflow",
      contentDigest: createHash("sha256").update(skillContentFingerprintText(data.description, renamed)).digest("hex") };
    expect(workflowLibraryLabel(authored)).toBe("My firm's workflow");
    expect(localizedBundledContent(authored)).toBeUndefined();
    const edited = { ...entry, contentDigest: createHash("sha256").update(skillContentFingerprintText(data.description, body + "\nFirm-specific rule.")).digest("hex") };
    expect(workflowLibraryLabel(edited)).toBe(entry.title ?? workflowDisplayName(name));
    expect(localizedBundledContent(edited)).toBeUndefined();
  }
  setLocale("zh");
  for (const contentDigest of ["4defd4daa82ec535c55ad045699786e0a2650f9e5e02f5809340308ea03ba2e2", "3f4f0400427e1d72fb3d2edd3975d2ae641b4cd8a77e2122f8d2eb1af2c9b583"])
    expect(workflowLibraryLabel({ name: "legacy-reviewed-dd", title: "Due Diligence", contentDigest })).toBe("尽职调查");
});
