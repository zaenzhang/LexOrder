# 法域档案（jurisdiction profile）

法域档案写在 `apps/server/resources/lexorder/jurisdictions/index.json` 每个 profile 的 `practice` 字段里。它只登记“这个法域默认用哪些现成内容”，不存放内容本身：模板、审阅问题集、技能、检索来源等仍在各自目录里，档案只引用它们的 ID。Schema 见 `packages/types/src/lexorder-jurisdiction-profile.ts`（`JurisdictionPracticeSchema`），服务端在 `jurisdiction-provider.ts` 读取注册表时一并校验。

## 字段

| 字段 | 内容 | 引用的 ID 来自 |
| --- | --- | --- |
| `matterTemplate` | 新建案件默认选中的案件模板 | 项目模板目录（`lexorder_civil_commercial`、上游 `legal_matter`） |
| `reviewPacks` | 该法域的审阅问题集 | `resources/lexorder/review-packs/*.json` 的文件名 |
| `deadlineSkills` | 期限技能 | 内地 `cn-civil-deadlines`；上游 `apps/server/src/calendar/deadline-rules.ts` 的 `name` |
| `skills` | 技能和工作流 | `resources/lexorder/skills/` 目录名、`content-applicability.ts` 的登记 ID |
| `researchSources` | 检索来源预设 | `research-sources/*.json` 的 `id`；上游连接器 `providerId`（如 `beck-online`、`juris`） |
| `documentStyles` | 文书样式 | `resources/lexorder/doc-styles/*.json` 的文件名 |
| `homeStarters` | 首页起手卡 | `apps/app/src/lexorder/case-tools.ts` 的工具 ID |
| `projectEntries` | 项目首页的法域专用入口 | `sms`（法院短信）、`deadline-candidates`（期限候选）、`fee-reference`（收费参考） |

默认时区不另立字段，沿用 profile 已有的 `timeZone`。

所有字段都可省略。空档案写成 `"practice": {}`，表示该法域可以被选中，但没有任何默认内容。

## 生效法域

服务端只有一个入口决定“现在按哪个法域”：`apps/server/src/lexorder/effective-jurisdiction.ts` 的 `effectiveJurisdiction(config, actor, workspace?)`。

1. 有案件：用案件的法院地（`forum`）。
2. 没有案件或案件未设法院地：用当前成员的常用办案地区。
3. 成员没有自己的设置：用机构默认。
4. 都没有：`cn-mainland`。

接口：

- `GET /lexorder/jurisdiction-profile`：无案件时的生效档案。加 `?jurisdiction=DE` 读指定法域的档案（`source` 为 `selected`）。
- `GET /lexorder/workspaces/:id/jurisdiction-profile`：案件内的生效档案。

返回 `{ jurisdiction, source, timeZone, practice, hidden }`。`hidden` 列出其他法域档案登记了、当前法域没有登记的项目。它们只隐藏，不删除；切回原法域即恢复显示。已有案件始终按自己的法院地，不随常用办案地区变化。

新增功能读取法域时应调用这个入口，不要在各处重复“案件 → 个人 → 机构 → 内地”的判断。

## 新增一个法域要做什么

1. 在 `packages/types` 的法域清单（`lexorder-jurisdictions.generated.ts` 的来源）登记法域代码和显示名，界面文案加 `lexorder.jurisdiction.<代码>`（zh、en、de）。
2. 在 `index.json` 加 profile：`family`、`defaultLanguage`、`timeZone`、`resources`，以及 `practice`。先写空档案 `{}` 也可以。
3. 准备内容并登记 ID：期限规则写进 `deadline-rules.ts` 或法域资源目录，再把技能名加到 `deadlineSkills`；审阅问题集放进 `review-packs/` 后加到 `reviewPacks`；技能在 `content-applicability.ts` 标出适用法域后加到 `skills`；检索来源写进 `research-sources/` 后加到 `researchSources`。
4. 需要新建案件默认模板时，先在项目模板目录提供该模板，再写 `matterTemplate`。
5. 用户手册：在 `docs/user-guide/` 和 `docs/user-guide-zh/` 说明该法域可用的内容和缺口，运行 `pnpm docs:generate` 与 `pnpm docs:check`。

## 常用办案地区按成员保存

本机所有者的常用办案地区仍存在 `personal-preferences/<配置名>/local-owner.json`。远程连接的成员按请求头 `X-LegalWork-Client-Id` 各存一份（`member-<ID 的哈希>.json`）；桌面应用在用应用凭证连接远程服务器时，自动发送一个本机生成并保存的 ID。没有这个请求头时按机构默认，再按 `cn-mainland`。成员键是客户端自报的，只用来区分地区偏好，不作为安全边界。
