import { createHash } from "node:crypto";
import { composedSkill } from "./skill-composition.js";
import { snapshotSkillPackage } from "./skill-package.js";
import type { SkillItem, WorkspaceInfo } from "./types.js";
import type { TaskRunWorkflowSnapshot } from "./task-store.js";
import { jurisdictionProvider } from "./lexorder/jurisdiction-provider.js";

/** Preserve base instructions, applicable corrections, templates and helpers. */
export async function snapshotTaskWorkflow(workspace: WorkspaceInfo, skill: SkillItem, coreRoot?: string): Promise<TaskRunWorkflowSnapshot> {
  const resourceScope = jurisdictionProvider.snapshot(await jurisdictionProvider.forWorkspace(workspace));
  const contextFile = { path: ".legalwork-context/jurisdiction.json", bytes: new TextEncoder().encode(JSON.stringify(resourceScope, null, 2)) };
  if (skill.firm) {
    const saved = await snapshotSkillPackage(skill.path);
    // Keep an authored attachment with this name; our run context has a reserved path.
    return { hash: createHash("sha256").update(saved.hash).update(JSON.stringify(resourceScope)).digest("hex"),
      contextPath: contextFile.path, contents: [...saved.contents, contextFile] };
  }
  const composed = await composedSkill(workspace, skill.name, true, coreRoot, snapshotSkillPackage);
  const contents: TaskRunWorkflowSnapshot["contents"] = [];
  const lines = [`# Saved workflow: ${skill.name}`, composed.instruction,
    "The saved .legalwork-context/jurisdiction.json records the matter scope and resource registry for this run. Preserve its forum, governing law and comparison roles. Current personal defaults do not replace this recorded scope.",
    "Read the following saved packages in order. Relative resources belong to each package directory."];
  contents.push(contextFile);
  for (const [index, item] of composed.chain.entries()) {
    if (!item.contents) throw new Error("The workflow package was not captured.");
    const prefix = `packages/${index}-${item.name}`;
    lines.push(`- ${item.name}: ${prefix}/SKILL.md (version ${item.hash})`);
    contents.push(...item.contents.map(file => ({ path: `${prefix}/${file.path}`, bytes: file.bytes })));
  }
  if (composed.calculationGuide) lines.push("## Application tool contract", JSON.stringify(composed.calculationGuide, null, 2));
  contents.unshift({ path: "SKILL.md", bytes: new TextEncoder().encode(lines.join("\n\n")) });
  const hash = createHash("sha256").update(JSON.stringify([composed.chain.map(item => [item.name, item.hash]), lines, resourceScope])).digest("hex");
  return { hash, contextPath: contextFile.path, contents };
}
