/**
 * Test fixture: a content library with workflows, skills and review prompts declared for different jurisdictions.
 * Every item is synthetic. No title starts with a jurisdiction name, so a test can pick a scope option by its name.
 * The store and the fake server answer reads and record every attempted write in `writes`.
 */
import type { ContentApplicability } from "@legalwork/types/content-applicability";
import type { LexorderSkillCatalog } from "@legalwork/types/lexorder-content-catalog";
import type { ReviewLibraryEntry } from "@legalwork/types/reviews";
import type { SkillCard } from "@/app/types";
import type { SkillsExtensionsStore } from "@/react-app/domains/settings/pages/skills-view";

const cn: ContentApplicability = { kind: "jurisdictions", codes: ["cn-mainland"] };
const de: ContentApplicability = { kind: "jurisdictions", codes: ["DE"] };
const general: ContentApplicability = { kind: "general", codes: [] };

const skills: SkillCard[] = [
  // The bundled due-diligence original: its digest declares it general and gives it the title 尽职调查.
  { name: "workflow-assistant-due-diligence", kind: "workflow", path: "/synthetic/skills/workflow-assistant-due-diligence/SKILL.md", description: "Synthetic due diligence.", contentDigest: "4defd4daa82ec535c55ad045699786e0a2650f9e5e02f5809340308ea03ba2e2" },
  { name: "workflow-synthetic-cn", kind: "workflow", title: "合成内地案件规则", path: "/synthetic/skills/workflow-synthetic-cn/SKILL.md", description: "合成：中国内地案件规则演示。", applicability: cn },
  { name: "workflow-synthetic-de", kind: "workflow", title: "合成德国规则", path: "/synthetic/skills/workflow-synthetic-de/SKILL.md", description: "合成：德国规则演示。", applicability: de },
  { name: "workflow-synthetic-unspecified", kind: "workflow", title: "Synthetic instructions", path: "/synthetic/skills/workflow-synthetic-unspecified/SKILL.md", description: "Synthetic English instructions with no legal declaration." },
  { name: "synthetic-cn-skill", path: "/synthetic/skills/synthetic-cn-skill/SKILL.md", description: "合成：内地技能。", applicability: cn },
  { name: "synthetic-de-skill", path: "/synthetic/skills/synthetic-de-skill/SKILL.md", description: "合成：德国技能。", applicability: de },
  { name: "docx-redline", title: "DOCX Redline", path: "/synthetic/skills/docx-redline/SKILL.md", description: "Synthetic general skill.", applicability: general },
];

/** Catalog originals that are not installed: discovery offers them, the library itself does not list them. */
const catalog: LexorderSkillCatalog = { scope: "project", items: [
  { name: "synthetic-optional-cn-workflow", title: "可选内地工作流（合成）", description: "合成：可选内地工作流。", kind: "workflow", version: "1", state: "available", installedName: null, installedDigest: null, content: "# 合成", applicability: cn },
  { name: "synthetic-optional-de-skill", title: "可选德国技能（合成）", description: "合成：可选德国技能。", kind: "skill", version: "1", state: "available", installedName: null, installedDigest: null, content: "# 合成", applicability: de },
] };

const reviewSet = (id: string, name: string, applicability: ReviewLibraryEntry["applicability"]): ReviewLibraryEntry => ({
  kind: "set", id, version: 1, name, description: "合成审阅提示词。", tags: [], language: "zh-Hans", source: "personal", applicability, updatedAt: 1,
  columns: [{ key: `${id}-question`, label: name, question: "合成问题？", kind: "text", options: [], hint: "" }],
});
const reviews = [reviewSet("synthetic-de-review", "德国合同审阅（合成）", de), reviewSet("synthetic-cn-review", "内地程序审阅（合成）", cn)];

export function createJurisdictionLibraryFixture() {
  const writes: string[] = [];
  const write = (name: string) => async () => { writes.push(name); return { ok: false, message: "Synthetic library is read-only." }; };
  const refuse = (name: string) => async () => { writes.push(name); throw new Error("Synthetic library is read-only."); };
  const store: SkillsExtensionsStore & { workspaceContextKey: () => string } = {
    workspaceContextKey: () => "synthetic-library",
    skills: () => skills, skillsStatus: () => null, refreshSkills: async () => {},
    readSkill: async name => skills.some(skill => skill.name === name) ? { content: `# ${name}` } : null,
    saveSkill: async ({ name }) => { writes.push(`save ${name}`); },
    createSkill: write("create"), uninstallSkill: async name => { writes.push(`uninstall ${name}`); },
    skillResources: () => [], skillResourcesStatus: () => null, refreshSkillResources: async () => {}, readSkillResource: async () => null,
    saveSkillResource: write("save resource"), deleteSkillResource: write("delete resource"),
    hubSkills: () => [], hubSkillsStatus: () => null, hubRepo: () => null, hubRepos: () => [], ensureHubSkillsFresh: async () => {},
    refreshHubSkills: async () => {}, setHubRepo: async () => {}, addHubRepo: refuse("add hub repo"), removeHubRepo: refuse("remove hub repo"),
    installSkillCreator: write("install skill creator"), installHubSkill: write("install hub skill"),
    importLocalSkill: refuse("import"), importLocalSkillZip: refuse("import zip"), scanGithubSkills: refuse("scan GitHub"), importGithubSkills: write("import GitHub"),
    revealSkillsFolder: async () => {}, exportSkillZip: write("export"),
    previewClaudePlugin: refuse("preview plugin"), installClaudePlugin: write("install plugin"),
    importedPackages: async () => [], removeImportedPackage: refuse("remove package"), readFirmSkill: refuse("read firm skill"),
  };
  /** The server side: reads come from the fixture, any other method is a write. */
  function response(url: URL, method: string): Response {
    if (method !== "GET") { writes.push(`${method} ${url.pathname}`); return Response.json({ code: "read_only", message: "Synthetic library is read-only." }, { status: 405 }); }
    if (url.pathname.endsWith("/skill-catalog")) return Response.json(catalog);
    if (url.pathname.endsWith("/reviews/library")) return Response.json({ entries: reviews });
    if (url.pathname.endsWith("/skills")) return Response.json({ items: skills });
    return Response.json({ items: [] });
  }
  return { store, response, writes };
}
