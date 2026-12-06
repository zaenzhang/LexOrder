# LW-P5 接入说明

本阶段交付新增文件。下文代码在集成时加入原有文件，位置按 `c041d76f` 的函数名和相邻语句定位。现有 `registerLexorderRoutes`、`lexorder.tools` 插件入口与桌面版 `extraResources` 已接好。

## 共享类型和发布资源

在 `packages/types/package.json` 的 `exports` 内，紧接 `./lexorder-model-source` 追加这一项。

```jsonc
"./lexorder-review-pack": "./src/lexorder-review-pack.ts",
```

在 `apps/server/package.json` 的 `files` 中，紧接 `resources/licenses` 追加这一项。桌面版 `apps/desktop/electron-builder.lexorder.yml` 已递归复制整个 `resources/lexorder`。

```jsonc
"resources/lexorder",
```

## 服务端路由

在 `apps/server/src/routes/lexorder.ts` 的 import 区加入下列代码。

```ts
import { LexorderReviewPackImportSchema } from "@legalwork/types/lexorder-review-pack";
import { importReviewPacks, listReviewPacks } from "../lexorder/review-packs.js";
import { readLexorderResearchSources, ResearchSourcesFilterSchema } from "../lexorder/research-sources.js";
```

在 `registerLexorderRoutes` 内替换 `workspaceRoute`。沿用上游审阅库的查看与写入权限及只读保护。

```ts
const workspaceRoute = (
  method: "GET" | "PUT" | "POST",
  path: string,
  action: (ctx: RequestContext, workspace: WorkspaceInfo) => Promise<unknown>,
) => {
  addRoute(routes, method, "/lexorder/workspaces/:id/" + path, "client", async ctx => {
    requireClientScope(ctx, method === "GET" ? "viewer" : "collaborator");
    if (method !== "GET") ensureWritable(config);
    const workspace = await resolveWorkspace(config, ctx.params.id);
    const response = jsonResponse(await action(ctx, workspace));
    response.headers.set("Cache-Control", "no-store");
    return response;
  });
};
```

在 `matter-facts` 两个路由后加入下列代码。导入 POST 的请求体用 `{}` 导入全部，或用 `{ "packId": "…" }` 选择一集。检索来源 GET 省略参数时返回完整登记表，支持 `scope`、`kind`、`region` 和 `query`。

```ts
workspaceRoute("GET", "review-packs", async () => listReviewPacks(config));
workspaceRoute("POST", "review-packs/import", async ctx =>
  importReviewPacks(config, await input(ctx, LexorderReviewPackImportSchema)));

addRoute(routes, "GET", "/lexorder/research-sources", "client", async ctx => {
  requireClientScope(ctx, "viewer");
  const parsed = ResearchSourcesFilterSchema.safeParse(Object.fromEntries(ctx.url.searchParams));
  if (!parsed.success) {
    throw new ApiError(400, "lexorder_input", "请检查检索来源筛选条件。", { issues: parsed.error.issues });
  }
  const response = jsonResponse(await readLexorderResearchSources(parsed.data));
  response.headers.set("Cache-Control", "no-store");
  return response;
});
```

在 `apps/server/src/request-resource-change.ts` 中，紧接跳过 `GET`、`HEAD` 和 `OPTIONS` 的判断加入这一行。客户端按现有审阅资源通知刷新。

```ts
if (method === "POST" && /^\/lexorder\/workspaces\/[^/]+\/review-packs\/import$/.test(path)) return "reviews";
```

在 `apps/app/src/react-app/kernel/sync-events.ts` 的 `roots` 数组中替换审阅资源分支，并补上资料包的刷新分支。原生工具导入后会刷新审阅库，插件变更后会刷新安装清单。

```ts
...(poke.reviews || poke.resync ? ["project-reviews", "review-library", "lexorder-review-packs"] : []),
...(poke.reload || poke.resync ? ["lexorder-installed-packs"] : []),
```

## 原生工具

在 `apps/server/src/opencode-plugins/lexorder-tools.ts` 的 import 区加入下列代码。

```ts
import { LexorderReviewPackImportSchema } from "@legalwork/types/lexorder-review-pack";
import { ResearchSourcesFilterSchema } from "../lexorder/research-sources.js";
```

在 `ctx.tool.transform` 内，紧接 `lexorder_matter_facts` 的 `editor.add` 后加入下列代码。`region` 使用登记表中的省级行政区全称。无筛选参数时工具返回国家级和全国性入口。

```ts
editor.add(nativeTool(ctx, {
  name: "lexorder_research_sources",
  description: "Find registered mainland Chinese legislation, cases, fee guidance and commercial research portals. Returns URLs and dated evidence for entry, search and access to official text. Omit filters for nationwide entries. Use region with the full Chinese name for provincial entries.",
  schema: ResearchSourcesFilterSchema,
  permission: "domain",
  execute: (input, context) => toolResult(() => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(input)) {
      if (typeof value === "string") params.set(key, value);
    }
    if (!params.size) params.set("scope", "national");
    return request("GET", "research-sources?" + params, undefined, context);
  }),
}));
editor.add(nativeTool(ctx, {
  name: "lexorder_review_pack_import",
  description: "Import mainland Chinese document-extraction review packs into the personal library at the user's request. Omit packId to import all bundled packs.",
  schema: LexorderReviewPackImportSchema,
  permission: "domain",
  execute: (input, context) => toolResult(async () =>
    request("POST", await casePath(context) + "/review-packs/import", input, context)),
}));
```

## 审阅库入口

在 `apps/app/src/react-app/domains/reviews/review-prompt-library.tsx` 加入 import。在 `ReviewPromptLibrary` 的 `<section>` 内，把导入组件放到标题或 `IntegrationLibraryActions` 之后、`HubTabs` 所在的 `<div>` 之前。

```tsx
import { ReviewPackImport } from "@/lexorder/review-pack-import";
```

```tsx
<ReviewPackImport client={client} workspaceId={workspaceId} />
```

个人库沿用上游保存路径。稳定包编号定位原有副本，`lexorder@<版本>` 记录已导入的包版本，`zh-Hans` 和 `cn-mainland` 分别标记实际语言和适用法域。上游 `language` 字段保存 `en`。每列的文字提取、三个候选状态及条文依据都进入上游列的可读提示。

## 设置入口

在 `apps/app/src/react-app/domains/settings/pages/shell-view.tsx` 的 import 区加入下列代码。

```tsx
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { McpStatusMap } from "@/app/types";
import { ResearchSourcesSection } from "@/lexorder/research-sources-section";
import { PacksSection } from "@/lexorder/packs-section";
```

替换 `ShellCustomizationView` 的函数签名。在现有 `<ModelSourceSection>` 后、`<ProjectDefaultsSection>` 前插入两个区块。

```tsx
export function ShellCustomizationView({ client = null, workspaceId, connectorStatuses }: {
  client?: LegalworkServerClient | null;
  workspaceId?: string | null;
  connectorStatuses?: Readonly<McpStatusMap>;
}) {
```

```tsx
{client && <ResearchSourcesSection client={client} />}
{client && workspaceId && <PacksSection client={client} workspaceId={workspaceId} connectorStatuses={connectorStatuses} />}
```

在 `apps/app/src/react-app/shell/settings-route.tsx` 的设置标签分支中，替换 `case "shell"`。

```tsx
case "shell":
  return <ShellCustomizationView
    client={legalworkClient ?? legalworkServerSnapshot.legalworkServerClient}
    workspaceId={hubWorkspaceId}
    connectorStatuses={connectionsSnapshot.mcpStatuses}
  />;
```

资料源包安装情况读取现有 `listCloudPlugins(workspaceId)`，其中包含该服务器的全局与工作区登记。当前资料源包仅含技能，状态为 **已安装**。包有连接器时，上游连接器状态用于判断 **待配置** 或 **已连接**。`successfulQueries` 只接收当前工作区及当前配置的真实成功查询回执，以安装后的连接器名称为键，以成功时间为值。首批资料源包没有连接器，因此本次挂载不需要传入回执。打开网站、保存凭据及连接成功各自只对应其观测到的状态。

上游的自定义检索连接表单在 `research-connection-dialog.tsx` 已写入 `country: "OTHER"`。首次设置页的 `research-databases.tsx` 提供 **其他国家 → 添加其他网站**。国内检索来源区块指引用户使用这两个已有入口。

## 内容语言接入

`resolveContentLocale` 按内容类型查可用语言。项目模板、内置审阅库和检索百科继续使用上游的 `en` / `de`；Lexorder 问题集为 `zh-Hans`。法域沿用独立字段，按项目配置。

### 项目模板选择

在 `apps/app/src/react-app/domains/workspace/project-template-select.tsx` 加入下列 import。在 `const selected = ...` 后加入语言查表语句。将 `projectTemplateName(selected)` 和两处 `projectTemplateName(template)` 调用都传入第二参数 `contentLanguage`。将现有返回值包在 JSX 片段中，在 `</Select>` 后插入提示。

```tsx
import { ContentLanguageNote } from "@/lexorder/content-language-note";
import { resolveContentLocale } from "@/lexorder/content-locale";
import { useLocale } from "@/i18n/use-locale";
```

```tsx
const interfaceLanguage = useLocale();
const { contentLanguage } = resolveContentLocale("project-template", { interfaceLanguage });
const hasPresetContent = selected?.nameSource === "suggested" || selected?.fields.some(field => field.labelSource === "suggested");
```

```tsx
{hasPresetContent && <ContentLanguageNote contentLanguage={contentLanguage} className="block" />}
```

在同目录 `create-project-modal.tsx` 将 `@/i18n` 的 import 改为只导入 `t`，并加入下列 import。在 `const forum = ...` 后加入查表语句。`localizedTemplateFields(selectedTemplate?.fields ?? [])` 调用传入第二参数 `templateLanguage`，创建请求中用 `templateLanguage,` 替换 `templateLanguage: contentLocale(),`。

```tsx
import { useLocale } from "@/i18n/use-locale";
import { resolveContentLocale } from "@/lexorder/content-locale";
```

```tsx
const interfaceLanguage = useLocale();
const { contentLanguage: templateLanguage } = resolveContentLocale("project-template", { interfaceLanguage, jurisdiction: forum });
```

### 内置审阅库和项目中的提示词库

在 `review-prompt-library.tsx` 和同目录 `review-library-picker.tsx` 将 `@/i18n` 的 import 改为只导入 `t`，并在两个文件的 import 区加入下列代码。

```tsx
import { useLocale } from "@/i18n/use-locale";
import { ContentLanguageNote } from "@/lexorder/content-language-note";
import { resolveContentLocale } from "@/lexorder/content-locale";
```

两个组件顶部各加入下列代码，替换原来从 `contentLocale()` 取 `language` 的声明。保留各自的 `const queryClient = useQueryClient();` 或 `const cache = useQueryClient();`，`queryKey` 和 `client.reviewLibrary` 继续使用 `language`。

```tsx
const interfaceLanguage = useLocale();
const { contentLanguage: language } = resolveContentLocale("builtin-review", { interfaceLanguage });
```

在 `ReviewPromptLibrary` 的问题集行和提示词行的标题单元格中，各在标题按钮之后添加相应提示。只把上游内置条目的 `language` 当作实际内容语言。

```tsx
{entry.source === "builtin" && <ContentLanguageNote contentLanguage={entry.language} className="block" />}
```

```tsx
{item.entry.source === "builtin" && <ContentLanguageNote contentLanguage={item.entry.language} className="block" />}
```

在 `ReviewLibraryDialog` 的 `choices.map` 条目标题之后加入下列代码。这样从项目选择内置提示词时也能看到实际语言。

```tsx
{item.entry.source === "builtin" && <ContentLanguageNote contentLanguage={item.entry.language} className="block" />}
```

### 法律检索百科

在 `apps/app/src/react-app/domains/wiki/use-research-wiki.ts` 和 `wiki-dialogs.tsx` 的 import 区加入下列 import。分别在 `useResearchWiki` 和 `CreateWikiDialog` 中用下列查表代码替换 `const language = useLocale() === "de" ? "de" : "en";`。请求中的 `country` 继续沿用用户的检索设置。

```tsx
import { resolveContentLocale } from "@/lexorder/content-locale";
```

```tsx
const interfaceLanguage = useLocale();
const { contentLanguage: language } = resolveContentLocale("research-wiki", { interfaceLanguage });
```

在同目录 `wiki-pane.tsx` 加入下列 import。在 `WikiContentPane` 的 `const draft = ...` 后读取已渲染页面的 `research_language`。在现有 `<WikiPageHeader ... />` 前插入提示。这个字段随启动页保存，界面语言切换时仍能正确识别已有英文百科。

```tsx
import { ContentLanguageNote } from "@/lexorder/content-language-note";
import { wikiPropertyFields } from "./wiki-properties";
```

```tsx
const researchWikiLanguage = wiki?.purpose === "legal-research" && draft
  ? wikiPropertyFields(writable ? draft.content : draft.baseline).fields.find(field => field.key === "research_language")?.value
  : null;
```

```tsx
{researchWikiLanguage === "en" && <ContentLanguageNote contentLanguage={researchWikiLanguage} className="mb-1 block" />}
```

## 启动时安装资料源包

`apps/server/src/lexorder/skills-install.ts` 保留独立技能的复制与标记逻辑。在导入区补充下列导入，并把 `workspace-files` 的现有导入替换为同时导入两个路径函数。

```ts
import { readInstalledCloudPlugins } from "../cloud-plugins.js";
import { installPluginImport } from "../plugin-import-install.js";
import { planCreatedPlugin, readPluginFolder, withPluginImportLock } from "../plugin-imports.js";
import { GLOBAL_MCP_ID } from "../runtime-opencode-config-store.js";
import type { ServerConfig } from "../types.js";
import { globalOpencodeConfigDir, globalSkillsDir } from "../workspace-files.js";
```

在现有 `exists()` 后，替换 `installSkills()` 和 `ensureLexorderSkills()` 并加上包安装函数。

```ts
async function installSourcePack(config: ServerConfig, target: string): Promise<void> {
  if (config.readOnly) return;
  const source = join(lexorderResources(), "plugins", "cn-sources");
  const stamp = join(target, ".lexorder-installed-plugin-cn-sources");
  await withPluginImportLock(async () => {
    if (await exists(stamp) || !await exists(join(source, "plugin.json"))) return;
    const id = "lexorder:cn-sources:global";
    const { plugins } = await readInstalledCloudPlugins(config, GLOBAL_MCP_ID);
    if (!plugins[id]) {
      const root = globalOpencodeConfigDir();
      const plan = planCreatedPlugin(await readPluginFolder(source), root, id);
      await installPluginImport(config, GLOBAL_MCP_ID, root, plan, true);
    }
    await writeFile(stamp, "1\n");
  });
}

async function installSkills(config: ServerConfig): Promise<void> {
  const bundled = join(lexorderResources(), "skills");
  const target = globalSkillsDir();
  await mkdir(target, { recursive: true });
  for (const entry of await readdir(bundled, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const source = join(bundled, entry.name);
    const stamp = join(target, ".lexorder-installed-" + entry.name);
    if (await exists(stamp) || !await exists(join(source, "SKILL.md"))) continue;
    await cp(source, join(target, entry.name), { recursive: true, force: false });
    await writeFile(stamp, "1\n");
  }
  await installSourcePack(config, target);
}

export function ensureLexorderSkills(config: ServerConfig): Promise<void> {
  installing ??= installSkills(config).catch(error => {
    installing = undefined;
    throw error;
  });
  return installing;
}
```

在 `apps/server/src/server.ts` 的 `createRoutes` 中删除 `registerLexorderRoutes(...)` 后原有的 `void ensureLexorderSkills()` 调用。在同文件异步启动函数的 `const routes = createRoutes(...)` 前添加下列代码，使设置页首次读取时已能看到安装记录。

```ts
await ensureLexorderSkills(config).catch(error => console.warn("[lexorder] Skill installation failed", error));
```

资料源包采用上游支持的 Agent Plugins 1.0.0 目录格式，清单名为 `plugin.json`。上游也可从 `cn-sources` 目录手工导入。内置安装走相同的全局登记和技能写入路径。成功登记后写首装标记，方便用户之后通过现有入口卸载。已安装版本来自上游的来源记录或安装历史。技能附带的登记表是同版本 `cn-sources.json` 的快照，更新登记时同步包版本、核实日期及该快照。

## i18n

将对应代码块插入 `apps/app/src/i18n/locales/` 的翻译对象。`zh.ts` 和 `en.ts` 插在 `export default {` 后，`de.ts` 插在 `const de = {` 后。现有 `common.loading`、`common.refresh` 和 `review.loading` 继续复用。

### `zh.ts`

```ts
"lexorder.content_language_english": "此内容为英文",
"lexorder.research_sources_title": "国内检索来源",
"lexorder.research_sources_commercial_hint": "在上游「自定义数据库」（添加其他网站）配置北大法宝、威科先行或元典，国家选「其他国家」。",
"lexorder.research_sources_registry": "草稿 · 版本 {version} · 核实日期 {date}",
"lexorder.research_sources_filter": "按来源名称或地区筛选",
"lexorder.research_sources_empty": "没有符合筛选条件的来源。",
"lexorder.research_sources_load_error": "国内检索来源加载失败。",
"lexorder.research_sources_checked_on": "核实日期 {date}",
"lexorder.research_sources_login": "部分或全部功能需登录",
"lexorder.research_sources_open": "打开官网",
"lexorder.research_sources_open_named": "打开{name}官网",
"lexorder.research_sources_open_error": "打开官网失败。",
"lexorder.research_sources_category.official-free": "官方免费",
"lexorder.research_sources_category.official-login": "官方需登录",
"lexorder.research_sources_category.commercial": "商业",
"lexorder.research_sources_cap_open": "打开",
"lexorder.research_sources_cap_search": "查询",
"lexorder.research_sources_cap_full_text": "取原文",
"lexorder.research_sources_check.verified": "已核实",
"lexorder.research_sources_check.documented": "来源说明",
"lexorder.research_sources_check.unverified": "待核实",
"lexorder.research_sources_check.unavailable": "不提供",
"lexorder.research_sources_check.login-required": "需登录",
"lexorder.packs_title": "Lexorder 包",
"lexorder.packs_empty": "尚未安装 Lexorder 包。",
"lexorder.packs_load_error": "Lexorder 包安装记录加载失败。",
"lexorder.packs_version": "版本 {version}",
"lexorder.packs_status.installed": "已安装",
"lexorder.packs_status.needs-configuration": "待配置",
"lexorder.packs_status.connected": "已连接",
"lexorder.packs_status.query-succeeded": "实际查询成功",
"lexorder.review_pack_title": "中文问题集",
"lexorder.review_pack_import": "导入 Lexorder 中文问题集",
"lexorder.review_pack_importing": "正在导入…",
"lexorder.review_pack_draft": "草稿 · 仅提取文件内容",
"lexorder.review_pack_load_error": "无法读取中文问题集的版本",
"lexorder.review_pack_import_error": "中文问题集导入失败",
"lexorder.review_pack_installed_version": "已导入版本 {version}",
"lexorder.review_pack_not_installed": "尚未导入",
"lexorder.review_pack_bundled_version": "随附版本 {version}",
```

### `en.ts`

```ts
"lexorder.content_language_english": "This content is in English",
"lexorder.research_sources_title": "Mainland China research sources",
"lexorder.research_sources_commercial_hint": "Set up PKULaw, Wolters Kluwer or Yuandian through the custom database option (Add another website) and choose Another country.",
"lexorder.research_sources_registry": "Draft · Version {version} · Checked {date}",
"lexorder.research_sources_filter": "Filter by source name or region",
"lexorder.research_sources_empty": "No matching sources.",
"lexorder.research_sources_load_error": "Could not load Mainland China research sources.",
"lexorder.research_sources_checked_on": "Checked {date}",
"lexorder.research_sources_login": "Sign-in required for some or all features",
"lexorder.research_sources_open": "Open official website",
"lexorder.research_sources_open_named": "Open the official website of {name}",
"lexorder.research_sources_open_error": "Could not open the official website.",
"lexorder.research_sources_category.official-free": "Official, free",
"lexorder.research_sources_category.official-login": "Official, sign-in required",
"lexorder.research_sources_category.commercial": "Commercial",
"lexorder.research_sources_cap_open": "Open",
"lexorder.research_sources_cap_search": "Search",
"lexorder.research_sources_cap_full_text": "Get full text",
"lexorder.research_sources_check.verified": "Verified",
"lexorder.research_sources_check.documented": "Documented by source",
"lexorder.research_sources_check.unverified": "Unverified",
"lexorder.research_sources_check.unavailable": "Unavailable",
"lexorder.research_sources_check.login-required": "Sign-in required",
"lexorder.packs_title": "Lexorder packages",
"lexorder.packs_empty": "No Lexorder packages installed.",
"lexorder.packs_load_error": "Could not load installed Lexorder packages.",
"lexorder.packs_version": "Version {version}",
"lexorder.packs_status.installed": "Installed",
"lexorder.packs_status.needs-configuration": "Needs configuration",
"lexorder.packs_status.connected": "Connected",
"lexorder.packs_status.query-succeeded": "Query succeeded",
"lexorder.review_pack_title": "Chinese review sets",
"lexorder.review_pack_import": "Import Lexorder Chinese review sets",
"lexorder.review_pack_importing": "Importing…",
"lexorder.review_pack_draft": "Draft · Document extraction only",
"lexorder.review_pack_load_error": "Could not load Chinese review set versions",
"lexorder.review_pack_import_error": "Could not import Chinese review sets",
"lexorder.review_pack_installed_version": "Imported version {version}",
"lexorder.review_pack_not_installed": "Not imported yet",
"lexorder.review_pack_bundled_version": "Bundled version {version}",
```

### `de.ts`

```ts
"lexorder.content_language_english": "Dieser Inhalt ist auf Englisch",
"lexorder.research_sources_title": "Recherchequellen für Festlandchina",
"lexorder.research_sources_commercial_hint": "Richten Sie PKULaw, Wolters Kluwer oder Yuandian über die benutzerdefinierte Datenbank (Weitere Website hinzufügen) ein und wählen Sie Anderes Land.",
"lexorder.research_sources_registry": "Entwurf · Version {version} · Geprüft am {date}",
"lexorder.research_sources_filter": "Nach Name oder Region filtern",
"lexorder.research_sources_empty": "Keine passenden Quellen.",
"lexorder.research_sources_load_error": "Recherchequellen für Festlandchina konnten nicht geladen werden.",
"lexorder.research_sources_checked_on": "Geprüft am {date}",
"lexorder.research_sources_login": "Anmeldung für einige oder alle Funktionen erforderlich",
"lexorder.research_sources_open": "Offizielle Website öffnen",
"lexorder.research_sources_open_named": "Offizielle Website von {name} öffnen",
"lexorder.research_sources_open_error": "Die offizielle Website konnte nicht geöffnet werden.",
"lexorder.research_sources_category.official-free": "Offiziell, kostenlos",
"lexorder.research_sources_category.official-login": "Offiziell, Anmeldung erforderlich",
"lexorder.research_sources_category.commercial": "Kommerziell",
"lexorder.research_sources_cap_open": "Öffnen",
"lexorder.research_sources_cap_search": "Suchen",
"lexorder.research_sources_cap_full_text": "Volltext abrufen",
"lexorder.research_sources_check.verified": "Geprüft",
"lexorder.research_sources_check.documented": "Von der Quelle dokumentiert",
"lexorder.research_sources_check.unverified": "Ungeprüft",
"lexorder.research_sources_check.unavailable": "Nicht verfügbar",
"lexorder.research_sources_check.login-required": "Anmeldung erforderlich",
"lexorder.packs_title": "Lexorder-Pakete",
"lexorder.packs_empty": "Keine Lexorder-Pakete installiert.",
"lexorder.packs_load_error": "Installierte Lexorder-Pakete konnten nicht geladen werden.",
"lexorder.packs_version": "Version {version}",
"lexorder.packs_status.installed": "Installiert",
"lexorder.packs_status.needs-configuration": "Konfiguration erforderlich",
"lexorder.packs_status.connected": "Verbunden",
"lexorder.packs_status.query-succeeded": "Abfrage erfolgreich",
"lexorder.review_pack_title": "Chinesische Prüffragensätze",
"lexorder.review_pack_import": "Chinesische Lexorder-Prüffragensätze importieren",
"lexorder.review_pack_importing": "Wird importiert…",
"lexorder.review_pack_draft": "Entwurf · Nur Dokumentinhalte extrahieren",
"lexorder.review_pack_load_error": "Versionen chinesischer Prüffragensätze konnten nicht geladen werden",
"lexorder.review_pack_import_error": "Chinesische Prüffragensätze konnten nicht importiert werden",
"lexorder.review_pack_installed_version": "Importierte Version {version}",
"lexorder.review_pack_not_installed": "Noch nicht importiert",
"lexorder.review_pack_bundled_version": "Mitgelieferte Version {version}",
```
