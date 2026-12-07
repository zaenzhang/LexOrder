import { expect, test } from "bun:test";
import { createLegalworkServerClient } from "../src/app/lib/legalwork-server";
import { createProjectWithLegalContext, ProjectLegalContextPendingError, type PendingCreatedProject } from "../src/lexorder/create-project";
import { newMatterLegalContextChoice } from "../src/lexorder/new-matter-legal-context";
import { defaultProjectTemplates, upgradeProjectTemplateReferences } from "@legalwork/types/workspace";

const emptyContext = { version: 1, forum: null, governingLaw: [], comparative: [], asOf: null, history: [] };

test("the creation form keeps forum and governing law independent, including an explicit unset choice", () => {
  expect(newMatterLegalContextChoice(null, [], "")).toEqual({ forum: null, governingLaw: [], comparative: [], asOf: null });
  expect(newMatterLegalContextChoice("DE", [], "").governingLaw).toEqual([]);
  expect(newMatterLegalContextChoice("DE", ["cn-mainland"], "CN")).toEqual({
    forum: "DE", governingLaw: ["cn-mainland"], comparative: [], asOf: null,
  });
});

test("retrying a legal-context save reuses the successful project receipt", async () => {
  let creates = 0;
  let initializations = 0;
  const received: unknown[] = [];
  const client = {
    ...createLegalworkServerClient({ baseUrl: "http://synthetic-project.example", hostToken: "synthetic-owner" }),
    createLocalWorkspace: async () => {
      creates++;
      return { activeId: "synthetic-matter", workspaces: [{ id: "synthetic-matter", name: "合成案件", path: "/synthetic" }] };
    },
    lexorder: async (path: string, options?: { method?: string; body?: unknown }) => {
      expect(path).toBe("/workspaces/synthetic-matter/legal-context/initialize");
      received.push(options?.body);
      if (++initializations === 1) throw new Error("Synthetic interrupted save");
      return { context: emptyContext, calculationsNeedingReview: [] };
    },
  };
  const pending: { current: PendingCreatedProject } = { current: null };
  const input = { name: "合成案件", templateLanguage: "en", folderMode: "default", legalContext: newMatterLegalContextChoice(null, [], "") } satisfies Parameters<typeof createProjectWithLegalContext>[1];
  await expect(createProjectWithLegalContext(client, input, pending)).rejects.toBeInstanceOf(ProjectLegalContextPendingError);
  expect(pending.current?.list.activeId).toBe("synthetic-matter");
  await createProjectWithLegalContext(client, input, pending);
  expect(creates).toBe(1);
  expect(initializations).toBe(2);
  expect(received).toEqual([{ explicit: input.legalContext }, { explicit: input.legalContext }]);
  expect(pending.current).toBeNull();
});

test("the new Chinese metadata preset does not replace a saved default or resurrect a removed preset", () => {
  const templates = defaultProjectTemplates();
  const preset = templates.find(template => template.id === "lexorder_civil_commercial");
  expect(preset?.name).toBe("民商事案件");
  expect(preset?.fields.every(field => field.value === null)).toBe(true);
  const saved = { revision: 3, defaultTemplateId: null, templates: templates.filter(template => template !== preset) };
  expect(upgradeProjectTemplateReferences(saved)).toEqual(saved);
});
