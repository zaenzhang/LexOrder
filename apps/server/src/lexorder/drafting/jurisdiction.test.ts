import { expect, spyOn, test } from "bun:test";
import { createHash, randomUUID } from "node:crypto";
import { appendFile, copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveWorkspaceFile } from "../../project-storage-paths.js";
import { writeLegalContext } from "../legal-context-store.js";
import { JurisdictionProvider, jurisdictionProvider } from "../jurisdiction-provider.js";
import { lexorderResources, practiceData } from "../resources.js";
import { listDocumentTemplateResources } from "./resources.js";
import { docxStyleSchema } from "./apply-style.js";
import { generateDocumentDraft, listDocumentDrafts, listDocumentTemplates, readDraftingLookups, restyleDocument } from "./service.js";

const syntheticFields = {
  court: "合成法院", cause: "合成纠纷", plaintiffs: [{ name: "合成甲方", details: "演练" }],
  defendants: [{ name: "合成乙方", details: "演练" }], claims: [{ text: "合成请求", amount: "20" }],
  facts: "合成事实", legalBasis: "演练", signer: "合成甲方", date: "2026-12-08",
};

test("a style-only directory stays usable and a template missing its Word original is not offered", async () => {
  const styles = join(practiceData("cn-mainland"), "doc-styles");
  const styleOnly = await listDocumentTemplateResources(undefined, styles);
  expect(styleOnly.templates).toEqual([]);
  expect(styleOnly.styles.map(style => style.id)).toContain("court-common");
  const root = await mkdtemp(join(tmpdir(), "lexorder-incomplete-template-"));
  try {
    const metadata = "civil-complaint-elements.json";
    await copyFile(join(practiceData("cn-mainland"), "templates", metadata), join(root, metadata));
    await expect(listDocumentTemplateResources(root, styles)).rejects.toMatchObject({ code: "lexorder_template_document_missing" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("the matter forum controls template discovery, direct generation, formatting, and lookups", async () => {
  const root = await mkdtemp(join(tmpdir(), "lexorder-procedure-scope-"));
  const workspace = { id: "synthetic-case", path: root };
  const templateId = "civil-complaint-elements";
  try {
    const empty = await listDocumentTemplates(workspace);
    expect(empty).toMatchObject({ jurisdictions: [], templates: [], styles: [] });
    await writeLegalContext(root, { forum: "DE", governingLaw: ["cn-mainland"], comparative: ["cn-mainland"] });
    const german = await listDocumentTemplates(workspace, { summary: true });
    expect(german).toMatchObject({ jurisdictions: ["DE"], templates: [], styles: [] });
    expect(german.resourceVersion).not.toBe(empty.resourceVersion);
    expect(await readDraftingLookups(workspace)).toEqual({ courts: { courts: [] }, causes: { causes: [] }, regions: { regions: [] } });
    await expect(listDocumentTemplates(workspace, { templateId })).rejects.toMatchObject({ code: "lexorder_jurisdiction_resource_unavailable" });
    await expect(generateDocumentDraft(workspace, { draftId: randomUUID(), templateId, fields: {} }))
      .rejects.toMatchObject({ code: "lexorder_jurisdiction_resource_unavailable" });
    await expect(restyleDocument(workspace, { sourcePath: "sample.docx", styleId: "court-common" }))
      .rejects.toMatchObject({ code: "lexorder_jurisdiction_resource_unavailable" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a completed native draft reopens from its receipt, while a new generation rejects a stale scope", async () => {
  const root = await mkdtemp(join(tmpdir(), "lexorder-draft-reopen-"));
  const workspace = { id: "synthetic-case", path: root };
  const templateId = "civil-complaint-elements";
  try {
    await writeLegalContext(root, { forum: "cn-mainland", governingLaw: ["DE"], comparative: [] });
    const catalog = await listDocumentTemplates(workspace, { templateId });
    expect(catalog.templates.map(item => item.id)).toEqual([templateId]);
    expect(catalog.jurisdictions).toEqual(["cn-mainland"]);
    const request = {
      draftId: randomUUID(), templateId, resourceVersion: catalog.resourceVersion, styleId: "court-common",
      fields: syntheticFields,
    };
    const result = await generateDocumentDraft(workspace, request);
    expect(result.resourceSnapshot).toMatchObject({ purpose: "procedure", jurisdictions: ["cn-mainland"], revision: catalog.resourceVersion });
    await writeLegalContext(root, "DE");
    const retry = await generateDocumentDraft(workspace, request);
    expect(retry).toEqual(result);
    expect((await listDocumentDrafts(workspace))[0]?.result).toEqual(result);
    const saved = await readFile(resolveWorkspaceFile(workspace, result.relativePath).path);
    expect(createHash("sha256").update(saved).digest("hex")).toBe(result.sha256);
    await expect(generateDocumentDraft(workspace, { ...request, draftId: randomUUID() }))
      .rejects.toMatchObject({ status: 409, code: "lexorder_drafting_scope_changed" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("replaced template or style material invalidates an open picker and preserves the completed native draft", async () => {
  const root = await mkdtemp(join(tmpdir(), "lexorder-draft-material-"));
  const workspace = { id: "synthetic-material-case", path: join(root, "case") };
  const templateId = "civil-complaint-elements", styleId = "court-common";
  const fixture = new JurisdictionProvider(root);
  const forWorkspace = spyOn(jurisdictionProvider, "forWorkspace");
  try {
    // The fixture root mirrors the installed layout: the registry beside law-data/<jurisdiction>/.
    const pack = join("law-data", "cn-mainland");
    await Promise.all(["case", "jurisdictions", join(pack, "templates"), join(pack, "doc-styles")].map(dir => mkdir(join(root, dir), { recursive: true })));
    const metadata = join(pack, "templates", templateId + ".json"), document = join(pack, "templates", templateId + ".docx");
    const styleFile = join(root, pack, "doc-styles", styleId + ".json");
    for (const file of [join("jurisdictions", "index.json"), metadata, document, join(pack, "doc-styles", styleId + ".json")]) {
      await copyFile(join(lexorderResources(), file), join(root, file));
    }
    forWorkspace.mockImplementation((ws, purpose) => fixture.forWorkspace(ws, purpose));
    await writeLegalContext(workspace.path, "cn-mainland");
    const before = await listDocumentTemplates(workspace);
    const request = { draftId: randomUUID(), templateId, styleId, fields: syntheticFields, resourceVersion: before.resourceVersion,
      templateVersion: before.templates[0]?.version, styleVersion: before.styles[0]?.version };
    const { templateVersion, styleVersion, resourceVersion } = request;
    expect(templateVersion).toMatch(/^[a-f0-9]{64}$/);
    expect(styleVersion).toMatch(/^[a-f0-9]{64}$/);
    expect(await listDocumentTemplates(workspace, { summary: true })).toMatchObject({
      resourceVersion, templates: [{ id: templateId, version: templateVersion }], styles: [{ id: styleId, version: styleVersion }],
    });
    const saved = await generateDocumentDraft(workspace, request);
    expect(saved).toMatchObject({ templateVersion, styleVersion });
    const conflict = { status: 409, code: "lexorder_drafting_scope_changed" };
    const freshRequest = () => ({ ...request, draftId: randomUUID() });

    for (const { file, edit } of [{ file: document, edit: Buffer.from([0]) }, { file: metadata, edit: Buffer.from("\n") }]) {
      await appendFile(join(root, file), edit);
      const current = await listDocumentTemplates(workspace, { summary: true });
      expect(current.resourceVersion).toBe(resourceVersion);
      expect(current.templates[0]?.version).not.toBe(templateVersion);
      await expect(generateDocumentDraft(workspace, freshRequest())).rejects.toMatchObject(conflict);
      expect(await generateDocumentDraft(workspace, request)).toEqual(saved);
      await copyFile(join(lexorderResources(), file), join(root, file));
    }

    const parsedStyle = docxStyleSchema.parse(JSON.parse(await readFile(styleFile, "utf8")));
    await writeFile(styleFile, JSON.stringify({ ...parsedStyle, name: "合成新版式" }));
    const current = await listDocumentTemplates(workspace);
    expect(current.resourceVersion).toBe(resourceVersion);
    expect(current.templates[0]?.version).toBe(templateVersion);
    expect(current.styles[0]?.version).not.toBe(styleVersion);
    await expect(generateDocumentDraft(workspace, freshRequest())).rejects.toMatchObject(conflict);
    const restyle = { resourceVersion, styleId, sourcePath: saved.relativePath };
    await expect(restyleDocument(workspace, { ...restyle, styleVersion })).rejects.toMatchObject(conflict);
    expect(await readdir(join(workspace.path, "文书"))).toHaveLength(1);
    expect(await generateDocumentDraft(workspace, request)).toEqual(saved);
    const styled = await restyleDocument(workspace, { ...restyle, styleVersion: current.styles[0]?.version });
    expect(styled.styleVersion).toBe(current.styles[0]?.version);
    expect(styled.relativePath).not.toBe(saved.relativePath);
  } finally {
    forWorkspace.mockRestore();
    await rm(root, { recursive: true, force: true });
  }
});
