# LW-DOCS-3 · 新章导航与既有状态说明接入

## 一、交付边界与接手位置

任务单：`docs/lexorder/dispatch/batch7/full-DOCS3.md`。本轮只新增手册、同名帮助副本、本说明及 `docs/lexorder/review/DOCS3-REPORT.md`；报告分段追加。没有改共享代码、旧手册、旧帮助副本、现有索引或导航。

接手方：任务单指定的集成对话 **执行 LW INT4**；若已由后续集成者承接，则由该承接者应用本清单。此处都是具体的既有文件修改点，不需要重新实现功能或新建路由。

开始盘点时，中文主线最大号为 23。任务所列十类主题已有正文，部分早期编号只是兼容跳转。本轮保留已有章节，新增两个针对实际缺口的补充章：

| 编号 | 新文件 | 补充内容 | 继续沿用的详细正文 |
| --- | --- | --- | --- |
| 24 | `24-im-apps-connected.md` | 企业应用已接入版入口、首次同步、结果恢复、飞书按页入卷与存储；纠正旧首部状态造成的使用困惑 | `22-im-apps.md` 的三平台配置教程 |
| 25 | `25-billing-data-and-exports.md` | 账务记录、律所设置和下载副本的保存位置；真实下载按钮、当次留档与换机核对 | `14-billing.md` 的收费与票款业务步骤 |

正文前缀为 `docs/user-guide-zh/`；发布副本前缀为 `apps/server/resources/lexorder/skills/lexorder-help/references/`。两套文件同名且逐字一致。仓库根没有独立的 `lexorder-help/references/`，不要另建脱离现有加载链的目录。

## 二、总索引、阅读顺序与正文互链

### 1. `docs/user-guide-zh/00-index.md`

在“我想做什么 → 看哪篇”表的第 23 章后追加两行：

| 我想做什么 | 章节 | 从哪里开始 |
| --- | --- | --- |
| 使用已接入的企业应用入口，首次同步事项或保存飞书群消息 | [24 · 企业自建应用：已接入版入口与首次同步](../../user-guide-zh/24-im-apps-connected.md) | 设置 → 自定义 → 企业自建应用；案件首页 → 企业自建应用 |
| 找到收费记录与下载账单，留存对账文件并核对换机数据 | [25 · 收费数据、下载账单与换机核对](../../user-guide-zh/25-billing-data-and-exports.md) | 收费与发票 → 应收与账单；后台 → 收费台账；设置 → 自定义 |

上表链接供本接入说明点击；写回 `00-index.md` 时改用同目录相对路径 `24-im-apps-connected.md`、`25-billing-data-and-exports.md`。把“完整 01–23 篇”之类的范围说明更新为包含 24、25 的补充篇，保留旧文件名跳转对照，不重新编号 01–23。

现有主索引的第 18–22 章入口文字也应与已接入页面统一：

| 既有章 | 建议入口文字 |
| --- | --- |
| 18 仲裁 | 案件首页 → 受理机关；案件信息 → 程序类型 |
| 19 多法域 | 标题旁法域摘要 → 编辑案件法域；案件卡 |
| 20 WPS | 目标电脑完成加载项部署后，WPS 文字 → 律迹 → 律迹侧边栏 |
| 21 OA | 设置 → 自定义 → 律所 OA |
| 22 企业应用 | 设置 → 自定义 → 企业自建应用；案件首页 → 企业自建应用；首次操作补充见第 24 章 |

### 2. 阅读顺序和相关链接

| 既有文件 | 具体修改 |
| --- | --- |
| `README.md` | 阅读顺序最后增加第 24、25 章的用途；更新章节总数说明。 |
| `23-faq.md` | 增加企业应用实际入口/结果待核对指向第 24 章；账单已请求下载、文件保存及换机问题指向第 25 章。连续阅读的下一章指向 24。 |
| `22-im-apps.md` | 在配置教程前链接第 24 章，先统一本说明第三节的旧状态。 |
| `14-billing.md` | 在导出和常见问题附近加入第 25 章的“保存位置、下载留档与换机核对”链接，不改现有金额/票据业务规则。 |
| `10-destinations.md` | 保存位置区域可增加第 25 章的收费数据说明链接。 |
| `24-im-apps-connected.md` | 第 25 章已存在后，在页尾连续阅读导航增加“下一章：收费数据、下载账单与换机核对”；保留第 22 章详细配置链接。 |

所有旧正文的文案/链接修改，在同一提交同步其同名帮助副本。不要只修帮助副本或批量改变旧编号。

## 三、需要集成者统一的旧可用状态

### 企业应用：已确认的过期描述

| 既有文件与片段 | 当前问题 | 建议改法 |
| --- | --- | --- |
| `docs/user-guide-zh/22-im-apps.md:7,11` | 首部写“尚待集成”“当前版本未接入时”，与已挂载入口冲突。 | 改为本章设置和案件面板已接入；保留安装版、凭据、权限及真实平台条件，先读第 24 章完成首次操作。 |
| `docs/user-guide-zh/lw-screens.md:123–130` | 企业应用仍列在“已有组件但尚待接入”，称设置和首页未挂载。 | 将该行移到已挂载、依条件可用的分类，列出现有设置、案件面板及服务端动作；仅更新本次实际复核的行和来源范围，不宣称整表重新实测。 |
| `docs/user-guide-zh/00-index.md:31–32` | OA、企业应用入口仍写“接入后的”。 | 改成第二节给出的当前菜单路径。 |
| `docs/user-guide-zh/15-integrations.md:117,137` | 旧链接指向 `21-im-apps.md`；“本版未实现把律迹日程写入钉钉账户的 API 连接”易被理解为整个产品未实现。 | 使用唯一正文 `22-im-apps.md`；把边界限定为第 15 章的群 Webhook/ICS 路径不直接写平台日程。企业应用手动同步按第 24/22 章说明。 |

上述改动的直接依据是 `shell-view.tsx:68–71` 已挂 `OaSettings`、`NotifyAppsSection`，`project-home.tsx:310–314` 已挂 `NotifyAppsMatterPanel`，`routes/lexorder.ts:663–678` 已调用 `registerLexorderImAppRoutes`。对应代码 blob 在本轮读取期间分别为 `0f663914cba6bc4d8fa1e5d78afbf356fd725420`、`8ebbba53ac94064ea3a1a459c34b47bdd744203f`、`8060bc0863aa51caabfe2707f3ad5430f25e91a1`。企业自建应用的接线提交为 `e6394824660f7f0876c32fb8c033fe42c14ab048`，本轮没有替其追加真实租户联调结论。

### 仲裁：需要统一但不能扩大结论的条件句

`docs/user-guide-zh/18-arbitration.md` 开头已经说明机构入口接入，第 44 行仍有“机构期间适配需完成集成说明中的接线后生效”。集成者应对照当前机构期限服务的实际接线统一此句与开头；确认入口可见本身不足以宣称每个机构的期间规则已经验收。保留草稿规则、版本、地区日历和人工核对范围，不在这次手册接入中扩展法律结论。

本轮不会因为新增章节就改变原有能力限制：独立引擎尚未替换核引工作屏结果；扫描 PDF 仍不自动 OCR；WPS 需要目标电脑部署；多法域资料中的占位与待核状态继续保留。企业应用也没有因此获得自动定时同步、平台双向回写或不支持平台的群历史权限。

## 四、站点导航的精确新增项

在 `docs/user-guide-zh/navigation.json` 的 `sidebar` 数组中，保留现有 17–23 分组，在其后加入：

```json
{
  "text": "24–25 · 当前操作补充",
  "items": [
    {
      "text": "24 · 企业自建应用：已接入版入口与首次同步",
      "link": "/24-im-apps-connected"
    },
    {
      "text": "25 · 收费数据、下载账单与换机核对",
      "link": "/25-billing-data-and-exports"
    }
  ]
}
```

当前 `docs-site/.vitepress/config.mts` 仍使用手写 `themeConfig.nav/sidebar`，没有读取上述导航数据。应先按 [INTEGRATION-DOCS2](INTEGRATION-DOCS2.md) 第四节接入其数据读取方案，再包含本次两项。保留现有 `srcDir`、README 重写、站点 base 和搜索配置。只修改 `navigation.json` 不等于站点侧栏已经生效；本轮未构建或发布站点。

## 五、帮助主题和屏幕索引

### `apps/server/resources/lexorder/skills/lexorder-help/SKILL.md`

在“国内版问题路由”增加或细分下列主题，路径始终相对于该技能包：

| 用户的问题或关键词 | 优先读取 | 后续详情 |
| --- | --- | --- |
| 企业应用入口、首次同步、同步本案期限与开庭、结果待核对、飞书消息保存 | `references/24-im-apps-connected.md` | 三平台凭据和平台配置继续读 `references/22-im-apps.md`。 |
| 收费数据在哪里、下载中文账单、已请求下载、账单留档、换机账务 | `references/25-billing-data-and-exports.md` | 收费、应收、票据及收付款业务继续读 `references/14-billing.md`。 |

保留原第 15 章群 Webhook 路由与第 22 章企业应用配置路由的区别。调整路由后，企业应用入口问题应先读取第 24 章，避免技能现有“首部当前状态优先”规则继续把旧的“尚待集成”当成当前事实。

应用内读取示例：

```json
{"name":"lexorder-help","path":"references/24-im-apps-connected.md"}
```

```json
{"name":"lexorder-help","path":"references/25-billing-data-and-exports.md"}
```

这些是帮助资源读取参数，不表示本次已经在某个用户安装环境加载或调用过该技能。

### `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md`

上游通用帮助技能的企业应用主题行仍读取 `references/21-im-apps.md`（本轮读取位于第 49 行）。这张主题表也要同步更新：企业应用入口、首次同步和结果恢复优先读 `references/24-im-apps-connected.md`，完整配置读 `references/22-im-apps.md`；收费数据、下载留档、换机核对读 `references/25-billing-data-and-exports.md`，保留第 14 章的业务路由。

按已有中文优先路由使用安装版实际提供的帮助包，不把文件收集完成当作主题表也已更新。若当前安装包含 `lexorder-help`，沿用中文技能读取约定；若沿用 `legalwork-help` 中的中文副本，则以该包实际返回的资源清单为准。

### `scripts/help-docs.mjs` 与生成库存

既有 `helpDocFiles()` 已收集 `docs/user-guide-zh/*.md`，本次新文件不需要另写收集逻辑。企业应用的 `lexorder-im-apps-settings`、`lexorder-im-apps-matter` 映射目前仍指向兼容页 `21-im-apps.md`，集成时可统一为 `24-im-apps-connected.md`，由补充章链接第 22 章配置详情。收费现有业务面板映射保持原来用途；仅将收费数据和下载问题路由到第 25 章，避免用数据说明替代业务操作教程。

## 六、接入后的核对步骤

1. 更新上述既有正文、索引、导航和帮助主题，并将每个实际改动的中文 Markdown 同步到其同名发布副本；保留旧兼容跳转页。
2. 在完整工作副本执行仓库约定的 `pnpm docs:generate`、`pnpm docs:check`，检查生成的 `docs/user-guide/screens.json` 等变化；按实际改动提交，不把新增章当成新 UI 页面。
3. 确认第 23 → 24 → 25 章连续阅读、总索引两行、站点侧栏和帮助关键词都能到达对应正文；正文/副本必须逐字一致。
4. 按第 24 章检查应用入口、按钮标签、平台能力说明和结果恢复提示；按第 25 章检查真实下载按钮、文件去向说明与台账三张表名称。要执行联调时另用合成数据和测试环境，源码核对不替代运行验收。

本轮已完成的静态校验、十主题盘点、提交进度及文件范围见 [DOCS3-REPORT](../review/DOCS3-REPORT.md)。未运行 `docs:generate` / `docs:check`：本任务按只读片段方式工作，没有获取完整检出和依赖；生成流程还会写既有共享库存。依任务单，这些共享修改和生成后的核对交集成者处理。本轮不把交接项标成已经上线。

## LW-INT9 接入完成（2026-12-07）

- 总索引/README/FAQ及第14、22、10章已链接24/25，连续阅读23→24→25完整；18–22入口改为当前菜单。第24章去掉对第22章旧首部状态的过期解释，补现有材料打开及预览失效；第25章明确刷新与表单重载区别；第14章使用实际“下载中文账单”按钮。
- 企业应用从覆盖表的待接入区移至已接入、依配置可用的分类，仅新增该组源码依据I与增量范围；第15章改用22正文，Webhook/ICS的边界与企业应用API分开说明。第18章按现有calculateCnDeadline→computeArbitrationAwareCnPeriod调用链纠正待接状态，保留draft、机构规则版本、实际送达地和人工核对范围。
- DOCS2导航读取已在LW-INT8完成：当前VitePress配置使用navigation.json，本项无需重复改config.mts；新增24–25组后为9组、60个侧栏项，顶部/侧栏共64次链接均有对应正文。
- 两份帮助技能增加24入口/首次同步/结果恢复及25数据/下载/换机主题，22配置、14业务和15群Webhook路由分别保留；原登录动作优先、中文包读取约定及缺包回退保持。
- help-docs.mjs与screens.json同步两个既有企业应用面板到24章，案件面板来源指向当前apps-section-fixui3a；不新增屏幕，库存仍为23 dialogs / 39 panels / 30 routes / 18 settings。helpDocFiles沿用既有自动收集，无新收集逻辑。
- 本项11组实际修改的中文Markdown与同名发布副本逐字一致；新旧同目录Markdown链接静态核对无缺失。未运行测试、类型检查、构建、docs:generate/docs:check、站点发布或真实平台操作。screens.json是按现有生成器映射手动同步，不声称已运行生成器；完整checkout后可按下列命令复核。

后续完整PC命令（本轮未执行）：`pnpm docs:generate`、`pnpm docs:check`、`pnpm --dir docs-site build`。安装环境已有帮助副本仍依现有安装/更新策略处理，仓库同步不代表已替换用户已安装副本。
