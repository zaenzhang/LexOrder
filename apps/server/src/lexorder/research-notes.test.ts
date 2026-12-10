import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ApiError } from "../errors.js";
import { researchNotesSeed } from "./research-notes.js";
import { usePracticeData } from "./resources.js";

const folders: string[] = [];
afterEach(async () => {
  usePracticeData("cn-mainland", null);
  await Promise.all(folders.splice(0).map(folder => rm(folder, { recursive: true, force: true })));
});

/** A downloaded mainland practice pack whose research material is one method page. */
async function practicePack() {
  const root = await mkdtemp(join(tmpdir(), "research-notes-")), folder = join(root, "research-wiki");
  folders.push(root);
  await mkdir(join(folder, "methods"), { recursive: true });
  await writeFile(join(folder, "manifest.json"), JSON.stringify({
    schemaVersion: 1, status: "draft", notes: "Not yet checked by a practising lawyer.", tools: ["case-library"],
    areas: [{ id: "contracts", label: "合同" }],
    pages: [{ id: "method", kind: "method", title: "Method", summary: "", file: "methods/method.md" }],
  }));
  await writeFile(join(folder, "methods", "method.md"), "# Method\n");
  usePracticeData("cn-mainland", root);
  return folder;
}

test("a practice pack's research material comes with its review status", async () => {
  await practicePack();
  expect(await researchNotesSeed("CN")).toEqual({
    jurisdiction: "cn-mainland", status: "draft", notes: "Not yet checked by a practising lawyer.", tools: ["case-library"],
    areas: [{ id: "contracts", label: "合同" }],
    pages: [{ id: "method", kind: "method", title: "Method", summary: "", content: "# Method\n" }],
  });
});

test("a jurisdiction without research material gets empty lists", async () => {
  expect(await researchNotesSeed("DE")).toEqual({ jurisdiction: "DE", tools: [], areas: [], pages: [] });
  await rm(await practicePack(), { recursive: true });
  expect(await researchNotesSeed("cn-mainland")).toEqual({ jurisdiction: "cn-mainland", tools: [], areas: [], pages: [] });
});

test("a pack that lists a page it lacks fails instead of looking empty", async () => {
  await unlink(join(await practicePack(), "methods", "method.md"));
  await expect(researchNotesSeed("cn-mainland")).rejects.toBeInstanceOf(ApiError);
});
