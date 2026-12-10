import "./fixtures/browser-dom";
import { afterEach, expect, test } from "bun:test";
import {
  defaultProjectTemplates, localizedProjectFields, localizedTemplateFields, projectFieldLabel, projectTemplateName,
  type ProjectField, type ProjectTemplateCatalog,
} from "@legalwork/types/workspace";
import { resolveContentLocale } from "../src/lexorder/content-locale";
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { ProjectDefaultsSection } = await import("../src/react-app/domains/settings/pages/project-defaults-section");
const { currentLocale, setLocale } = await import("../src/i18n");
const { useProjectDefaultsStore } = await import("../src/react-app/domains/workspace/project-defaults-store");
const initialState = useProjectDefaultsStore.getState(), initialLocale = currentLocale();
const cleanup: (() => Promise<void>)[] = [];
afterEach(async () => { for (const dispose of cleanup.splice(0).reverse()) await dispose(); setLocale(initialLocale); useProjectDefaultsStore.setState(initialState); });
const settle = () => new Promise(resolve => setTimeout(resolve, 10));

test("Chinese metadata presets translate known names, fields and copied choices without changing saved values or custom text", () => {
  const english = defaultProjectTemplates("en"), chinese = defaultProjectTemplates("zh");
  expect(chinese.slice(0, 4).map(template => template.name)).toEqual(["法律案件", "内部项目", "合同与交易", "研究与分析"]);
  expect(chinese.map(template => template.id)).toEqual(english.map(template => template.id));
  expect(chinese.find(template => template.id === "internal")?.fields.map(field => field.label)).toEqual(["目标", "项目负责人", "部门", "状态", "优先级", "目标日期"]);
  const status: ProjectField = { id: "status", labelSource: "suggested", label: "Status", type: "select", value: "In progress", options: ["Open", "In progress", "Waiting", "Closed"] };
  const original = structuredClone(status);
  const display = localizedProjectFields([status], "zh")[0];
  expect(display.label).toBe("状态");
  expect(display.value).toBe("In progress");
  expect(display.options).toEqual(status.options);
  expect(localizedTemplateFields([status], "zh")[0]).toMatchObject({ label: "状态", value: null, options: ["已受理", "进行中", "待处理", "已结案"] });
  expect(localizedTemplateFields(localizedTemplateFields([status], "zh"), "en")[0].options).toEqual(status.options);
  expect(status).toEqual(original);
  const custom: ProjectField = { ...status, label: "Our signed-off stage", labelSource: "custom", options: ["Draft", "Signed"], value: "Signed" };
  expect(localizedProjectFields([custom], "zh")[0]).toEqual(custom);
  expect(localizedTemplateFields([custom], "zh")[0].options).toEqual(custom.options);
  expect(projectFieldLabel({ ...status, label: "状态", labelSource: undefined }, "en")).toBe("状态");
  expect(projectTemplateName({ ...english[0], name: "Our company workflow", nameSource: "custom" }, "zh")).toBe("Our company workflow");
  expect(resolveContentLocale("project-template", { interfaceLanguage: "zh", jurisdiction: "DE" }).contentLanguage).toBe("zh-Hans");
  expect(resolveContentLocale("builtin-review", { interfaceLanguage: "zh" }).contentLanguage).toBe("zh-Hans");
});

test("the actual template settings and picker switch language while preserving deleted entries and an explicit default", async () => {
  const templates = defaultProjectTemplates("en").filter(template => template.id !== "research");
  templates.push({ id: "synthetic-custom", name: "Our firm workflow", nameSource: "custom", fields: [{ id: "objective", label: "Our objective", labelSource: "custom", type: "text", value: null }] });
  const catalog: ProjectTemplateCatalog = { revision: 6, templates, defaultTemplateId: "internal" };
  const before = structuredClone(catalog);
  useProjectDefaultsStore.setState({ ...catalog, migrated: true, serverKey: null });
  setLocale("zh");
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host), cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  cleanup.push(async () => { await act(async () => { root.unmount(); await settle(); }); cache.clear(); host.remove(); });
  await act(async () => { root.render(<QueryClientProvider client={cache}><ProjectDefaultsSection /></QueryClientProvider>); await settle(); });
  expect(host.textContent).toContain("法律案件");
  expect(host.textContent).toContain("内部项目");
  expect(host.textContent).toContain("合同与交易");
  expect(host.textContent).toContain("项目负责人");
  expect(host.textContent).toContain("合同金额");
  expect(host.textContent).toContain("Our firm workflow");
  expect(host.textContent).toContain("Our objective");
  expect(host.textContent).not.toContain("Legal Matter");
  expect(host.textContent).not.toContain("Research & Analysis");
  expect(host.textContent).not.toContain("原始内容为英语");
  await act(async () => { setLocale("de"); await settle(); });
  expect(host.textContent).toContain("Internes Projekt");
  expect(host.textContent).toContain("Projektverantwortliche Person");
  expect(host.textContent).toContain("Our firm workflow");
  await act(async () => { setLocale("zh"); await settle(); });
  expect(host.textContent).toContain("内部项目");
  expect(useProjectDefaultsStore.getState().templates).toEqual(before.templates);
  expect(useProjectDefaultsStore.getState().defaultTemplateId).toBe("internal");
});
