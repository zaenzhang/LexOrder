import { MatterFactsSchema, type MatterFacts, type MatterFactsPatch } from "@legalwork/types/lexorder-matter";
import { withFileWriteLock } from "../../file-write-lock.js";
import { projectLexorderPath, readJson, writeJson } from "../json-store.js";

export async function readMatterFacts(root: string): Promise<MatterFacts> {
  const path = await projectLexorderPath(root, "lexorder", "matter-facts.json");
  const saved = await readJson(path);
  return saved === undefined
    ? { version: 1, parties: [], caseNumber: "", court: "", cause: "", instance: "", judge: "", lawyer: "" }
    : MatterFactsSchema.parse(saved);
}

export async function writeMatterFacts(root: string, patch: MatterFactsPatch): Promise<MatterFacts> {
  const path = await projectLexorderPath(root, "lexorder", "matter-facts.json");
  return withFileWriteLock(path, async () => {
    const facts = MatterFactsSchema.parse({ ...await readMatterFacts(root), ...patch });
    await writeJson(path, facts);
    return facts;
  });
}
