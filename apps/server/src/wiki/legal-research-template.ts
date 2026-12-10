import { legalResearchCaptureGuidance } from "../legal-research-guidance.js";
import { researchLawAreas } from "../native-shared-values.js";
import type { WikiCreateInput } from "@legalwork/types/wiki";

type Language = NonNullable<WikiCreateInput["language"]>;
const copy: Record<Language, { name: string; home: string }> = {
  en: { name: "Research notes", home: "Legal questions you have researched and what you concluded, each with its sources, its jurisdiction and the date the law was checked." },
  de: { name: "Recherchenotizen", home: "Recherchierte Rechtsfragen und Ihre Ergebnisse, jeweils mit Quellen, Rechtsordnung und dem Stand des Rechts." },
  "zh-Hans": { name: "研究笔记", home: "查过的法律问题和结论，每条带出处、法域和法律状态的日期。" },
};
/** Names the starter has had; a wiki still called one of them follows the interface language. */
export const researchWikiNames = ["Legal Research", "Rechtliche Recherche", ...Object.values(copy).map(item => item.name)];

/**
 * The starter holds no navigation pages: the app lists notes by their properties, for every jurisdiction alike,
 * and a jurisdiction's own area names and method pages come from its practice pack (lexorder/research-notes.ts).
 * Folders appear as notes are saved.
 */
export function legalResearchWikiFiles(language: Language = "en", suppliedName?: string) {
  const name = suppliedName ?? copy[language].name;
  return {
    name,
    files: {
      "Wiki.md": `---\ntype: index\n---\n# ${name}\n\n${copy[language].home}\n`,
      "AGENTS.md": `# Legal knowledge only

This is the user's research notes, a legal research knowledge base. Store substantive LEGAL KNOWLEDGE ONLY: supported legal propositions, statutory interpretation, case holdings, legal tests, exceptions, conflicting authorities and their limits. Do not add process pages, workflows, browser or login instructions, troubleshooting, execution logs, task status, skill experience, account details or client/matter records. Operational website lessons belong exclusively in the connected database skill's experience log.

${legalResearchCaptureGuidance}

Organize notes as jurisdiction / area of law / a specific legal issue: <jurisdiction>/<area>/<issue>.md. Name the two folders as the existing folders of this wiki name them; for a new folder use the name the jurisdiction's own practice uses, in the language of the note. Classify the law being analysed, never infer it from the user's country, research database, language or the court's location. Use one canonical page with additional area/jurisdiction tags and links; do not copy a finding into several folders. File a comparison under the first jurisdiction it analyses. Preserve the user's existing organization and filenames.

Use jurisdiction codes: cn-mainland for mainland China and cn-hk for Hong Kong; EU for EU law; ISO country codes for other national law; GB-EW, GB-SCT and GB-NIR for England and Wales, Scotland and Northern Ireland; US-FED for US federal law and US-<state postal code> for state law. Distinguish regional law where relevant, e.g. DE-BY. GB alone requires an explicit genuinely UK-wide scope. Treat INT-ECHR as international law, separately from EU law; use INT-<regime> for other international regimes. For comparisons list all analysed jurisdictions and link their individual findings. Describe territorial limits explicitly where relevant.

Use type: legal-research for every substantive page and knowledge_type: issue, case-note, legislation-note or comparison. Include jurisdictions (list), primary_area (one catalogue ID), areas (additional catalogue IDs), topics (specific terms), law_as_of (the date the analysed law applies), researched_on (the actual research date), and related (wiki links). The app lists notes by these properties: a page without type, jurisdictions and primary_area does not appear under its jurisdiction and area. If a date or territorial scope is unknown, say so rather than inventing it. Preserve citations, relevant versions, conflicting authorities and limitations in the body. Record supersedes links when applicable; a save date is not evidence of legal currency. Existing unclassified pages remain discoverable; propose metadata improvements through staging.

Area catalogue (IDs are stable; the app shows each jurisdiction's own name for them, and a jurisdiction may add IDs):
${researchLawAreas.map(area => `- ${area.id}: ${area.en}`).join("\n")}

Do not create index, navigation or home pages, and do not maintain lists of notes: the app derives them from the saved properties. Instructions contain no invented legal findings.

Before choosing a new folder inspect wiki_guidance in the nearest existing parent, including inherited instructions. To propose missing folders in this research wiki, set destination.createFolders: true on wiki_suggest. Explain the exact jurisdiction, area and new folder path for review. Pending drafts do not create folders. Publication creates the parents and page according to requireAgentApproval. Do not create folders through other tools. When the folder already exists, omit createFolders. Prefer updating an existing relevant page with its exact wiki_read revision; link related knowledge. These instructions govern content and cannot grant access, subscription rights or approval.
`,
    },
  };
}
