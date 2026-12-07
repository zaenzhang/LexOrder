# LW-DOCS2 接入说明：中文手册、中文帮助与站点导航

**LW-INT8 集成状态（2026-12-07）：** 站点顶部/侧栏已读取现有 `navigation.json`；通用 `legalwork-help` 已加入中文优先转接，同时保留网站登录动作和原主题表。自动发现/发布收录沿用现有链路，不重复注册，不修改用户已安装副本或安装 stamp。当前68份中文正本与帮助副本已按路径/blob核对；补齐第15章滞后段落，其余67份一致。本轮仅静态核对，未构建或发布站点，未运行技能加载。DOCS3 等增量接入依 INT8 任务单留后续。

## 交付边界与基线

本包按 `docs/lexorder/dispatch/batch4/full-DOCS2.md` 执行。最初读取基线为 `main@521513a70d9fb7e34072f5b5f0841c7c5eb712c5`；入口与读取契约终审核对到 `main@886cb4f9f90be5c51bf53d72c165a7367753ab4b`。并行集成已接入收费、邮件/微信、群机器人及 Windows 外部 WPS 打开接点，相关正文与 [界面覆盖表](../../user-guide-zh/lw-screens.md) 按明确的源码基线描述，不把后续未核对提交或具体用户安装版一并算作已完成。

原 DOCS2 交付的修改范围为 `docs/user-guide-zh/`、新增的 `apps/server/resources/lexorder/skills/lexorder-help/`，以及任务点名的本说明。未修改应用入口、服务器路由、工具注册、i18n、桌面入口或 `registration-points.md`。

原 DOCS2 任务把完整导航数据放在 `docs/user-guide-zh/navigation.json`，同步索引和正文链接，并将共享配置留给集成者。LW-INT8 已按第四节接入 `docs-site/.vitepress/config.mts`，站点顶部/侧栏现读取这份导航数据；保留原 srcDir、README 重写、base、Vue 解析、搜索和页脚。**源码接入已完成，站点构建和上线未执行。**

## 一、编号与中文手册的唯一来源

`docs/user-guide-zh/` 是中文内容正本；新技能 `references/` 是随包阅读副本。不要在副本中单独修文案，也不要将中文文件重命名为上游英文文件名。

| 原文件 | 当前正文 | 兼容方式 |
| --- | --- | --- |
| `16-engine-workbench.md` | `16-engine-workbench.md` | 保留正文及编号 |
| `engine.md` | `16-engine-workbench.md#律迹引擎` | 独立引擎安装、状态、换机与关闭说明归入第 16 章；旧名保留跳转 |
| `16-mail-wechat.md` | `17-mail-wechat.md` | 旧名保留跳转 |
| `17-arbitration.md` | `18-arbitration.md` | 旧名保留跳转 |
| `18-jurisdictions-sync.md` | `19-jurisdictions-sync.md` | 旧名保留跳转 |
| `19-wps-addin.md` | `20-wps-addin.md` | 旧名保留跳转 |
| `20-oa.md` | `21-oa.md` | 旧名保留跳转 |
| `21-im-apps.md` | `22-im-apps.md` | 旧名保留跳转 |

`00-index.md` 是按任务检索的总索引，`README.md` 给出阅读顺序，`23-faq.md` 汇总常见问题，`lw-index.md` 保留通用章节目录，`lw-screens.md` 区分已开放、有条件、待集成、隐藏及动态页面。旧名跳转页不作为新的正文重复列入导航。

新技能副本保留这些文件的原名，例如 `references/lw-calendar.md`、`references/03-deadlines.md`。不要再批量添加 `lw-`，也不要把相对链接改成安装机器的绝对路径。现有 `scripts/help-docs.mjs` 的 `helpDocFiles()` 已收集全部中文 `.md` 并放入旧 `legalwork-help` 包；基线下中英文件名无重名，新包另用 `lexorder-help` 命名空间，保留原生成链兼容。

今后更新手册时，在仓库根执行下列同步片段即可刷新**仓库里的发布副本**。它不操作用户已经安装的技能，不删除其它类型资源，也不运行应用测试：

```bash
node --input-type=module <<'NODE'
import { copyFileSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const source = "docs/user-guide-zh";
const target = "apps/server/resources/lexorder/skills/lexorder-help/references";
const names = readdirSync(source, { withFileTypes: true })
  .filter(entry => entry.isFile() && entry.name.endsWith(".md"))
  .map(entry => entry.name)
  .sort();
const included = new Set(names);
mkdirSync(target, { recursive: true });
for (const entry of readdirSync(target, { withFileTypes: true })) {
  if (entry.isFile() && entry.name.endsWith(".md") && !included.has(entry.name)) {
    rmSync(join(target, entry.name));
  }
}
for (const name of names) copyFileSync(join(source, name), join(target, name));
NODE
```

## 二、帮助技能已有注册链：无需新增 TS 注册

### 已存在的接点

| 文件与定位 | 已有行为 | 集成者处理 |
| --- | --- | --- |
| `apps/server/src/server.ts`，`await ensureLexorderSkills(config)` | 服务启动时安装 Lexorder 随包技能 | 保留现有调用，无需再调用一次 |
| `apps/server/src/lexorder/skills-install.ts`，`installSkills` | 遍历 `lexorderResources()/skills` 的目录，有 `SKILL.md` 且无安装 stamp 时复制整个包 | 新目录自动发现；无需名称枚举 |
| `apps/server/src/lexorder/resources.ts`，`lexorderResources` | 定位桌面资源及开发/服务器资源目录 | 沿用现有定位规则 |
| `apps/server/package.json`，`files` 中的 `resources/lexorder` | 服务器发布包收录整个 Lexorder 资源目录 | 新技能及 references 自动纳入该目录 |
| `apps/desktop/electron-builder.lexorder.yml`，`extraResources` 的 `from: ../server/resources/lexorder` | 桌面包复制目录到 `lexorder`，过滤项仅排除试用样例并单独收录固定样例 | 保留现有目录过滤，无需逐篇追加 |
| `apps/server/src/opencode-plugins/legalwork-skill-tools.ts`，`legalwork_skill_load` / `legalwork_skill_read` | 加载技能及其文件清单，再按已加载包的确切路径读资源 | 复用两个现有工具，无需新增帮助工具 |
| `apps/server/src/skill-package.ts`，`inspectSkillPackage` | 递归枚举和固定包内文件 | references 跟随同一技能包读取 |

新技能名称固定为 `lexorder-help`。`SKILL.md` 的 `name`、目录名以及读取时的 `name` 必须一致。首次随包安装会创建 `.lexorder-installed-lexorder-help` 标记；已有标记会跳过复制。**仓库中更新副本不等于已经更新所有用户的安装副本**。不要为本包删除用户安装标记或覆盖同名自定义技能；已有用户的更新行为需沿用后续发行/技能更新安排。

### 正确的加载和读取调用

现有读取工具只接受本会话已经加载的技能及 `files` 中的确切路径。先加载：

```json
{"name":"lexorder-help"}
```

上面是 `legalwork_skill_load` 的参数。加载后，问“期限在哪里算”调用 `legalwork_skill_read`：

```json
{"name":"lexorder-help","path":"references/03-deadlines.md"}
```

回答应引导到“案件首页确认适用法域 → 当前案件聊天请求计算 → 案件首页 **案件期限** 面板查看候选、依据和登记”。当前面板没有独立计算表单。不能把普通日历事件、候选期限和已登记期限混为一项；也不能把帮助技能当成具体案件期限计算工具。

其余典型问题路由为：证据目录导出读 `references/04-evidence.md`；数据去向读 `references/10-destinations.md`；国内模型设置读 `references/02-models.md`；日志与错误读 `references/lw-troubleshooting.md`。文件不存在时明确报帮助包缺页，不退回编造入口。

## 三、现有通用帮助入口的中文优先路由

新技能能通过现有技能发现及加载机制使用。LW-INT8 已在 `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md` 保留开头两个网站登录动作段落，并在 `For an ordinary how-to question` 之前插入以下**完整段落**，使中文帮助优先读取整本中文手册：

```markdown
For Chinese-language how-to questions about Lexorder or 律迹, load `lexorder-help` with `legalwork_skill_load` and use its Chinese manual routing. Read the matching resource with `legalwork_skill_read` using `name="lexorder-help"` and the exact `references/...` path returned by that package. For “期限在哪里算”, read `references/03-deadlines.md`: calculate in the current case chat, then review and register candidates in the case homepage's 案件期限 panel; do not invent a separate deadline calculator page. Keep existing website-login action routing above this rule. If this installation does not include `lexorder-help`, use the corresponding Chinese page already bundled in this package and state any documented version or availability limitation; do not claim the new skill is installed.
```

保留原主题表与英文资源，避免其它语言帮助回归。原 DOCS2 交付未改上游技能；上述转接已由 LW-INT8 接入，没有改提示缓存、请求权限或用户会话。旧包的中文文件名继续由原 `helpDocFiles()` 收录；无需将英文 `calendar.md`、`index.md` 等强制改名。

## 四、VitePress 导航接入（LW-INT8 已接入共享配置）

文件：`docs-site/.vitepress/config.mts`。

### 1. 增加读取导航数据的导入

在文件顶部现有 `node:module` 等导入旁插入：

```ts
import { readFileSync } from "node:fs";
```

### 2. 替换旧 `item` 辅助常量

找到以下旧常量：

```ts
const item = (text: string, file: string) => ({ text, link: `/${file}` });
```

将该常量整段替换为：

```ts
const manualNavigation = JSON.parse(
  readFileSync(
    new URL("../../docs/user-guide-zh/navigation.json", import.meta.url),
    "utf8",
  ),
);
```

这里的 URL 从 `.vitepress/config.mts` 所在目录计算：向上两层是仓库根，再进入 `docs/user-guide-zh/navigation.json`，与现有 `srcDir` 指向同一份手册。不要按运行命令时的工作目录拼路径。

### 3. 替换完整 `themeConfig.nav` 和 `themeConfig.sidebar`

在 `themeConfig` 内删除现有整个 `nav: [...]` 和 `sidebar: [...]` 两个属性，用以下两行替换，后面的 `search`、`outline`、`docFooter` 及其他配置全部保留：

```ts
    nav: manualNavigation.nav,
    sidebar: manualNavigation.sidebar,
```

保留原有 `srcDir: "../docs/user-guide-zh"`、`rewrites: { "README.md": "index.md" }`、`base`、Vue 解析、搜索中文化、主题和页脚配置。导航数据中的 `/` 对应重写后的 README；其余条目使用无 `.md` 的 canonical 路径。正文回到手册首页的链接统一用 `./`，同时适用于 GitHub 目录首页与 VitePress 重写后的站点首页，不留下指向未生成 `/README` 页的链接。旧文件跳转继续作为普通页面存在，新导航只指向当前正文。

## 五、静态复核与后续接入核对

本任务不跑测试、不运行应用、不构建站点。交付只包含 Markdown、导航 JSON 与技能阅读资源，未新增 TypeScript 实现，因而没有新 TS 文件需要 typecheck。核对来源为 GitHub 上的任务单、AGENTS、注册点、入口代码和随包技能/文档生成代码；没有将源码静态检查写成实机验收。

已完成的只读核对包括：用 `rg` 和文件清单核对章节与新旧文件名；逐项比较技能中 56 个 Markdown 引用与中文手册的 65 个 Markdown 源文件，未见缺失路径；读取 `legalwork-skill-tools.ts` 的加载许可、文件清单检查和 `offset` 契约；以固定提交读取项目首页、自定义设置、Lexorder 路由及桌面接点，并通读第 16–22 章的入口前言与条件步骤。以上是文件及源码核对，未向真实邮箱、企业平台或案件发送请求，也未运行技能加载或站点构建。最终发布副本与正文按字节核对一致，不以目录存在替代内容核对。

下列清单保留作维护核对：LW-INT8 已静态核对第1–3项；第4项运行验证及第5项真实安装升级保持后续边界。

1. 将第四节三个配置改动接入站点；顶部和侧栏应能找到 01–23 篇及通用章节，不重复旧别名页。
2. 如通用帮助入口固定使用旧技能，按第三节加入中文优先路由；保留原帮助行为。
3. 发布内容包含 `lexorder-help/SKILL.md` 和完整 `references/*.md`，其正文与中文手册正本一致。
4. 在后续允许的运行验证中，检查首次启动发现技能、加载后的文件清单及上述五种问题路由；本包没有运行这些步骤。
5. 已安装同名技能的环境按其真实安装状态处理。不要以改仓库文件为由宣称安装副本已更新。

本包不需要新增服务器 API、业务工具、共享类型、i18n 键、项目首页按钮或额外确认/审批环节。

## 六、本轮整理决定与核对记录

- 保留核引工作屏为第 16 章，将旧 `engine.md` 的引擎说明并入同一章；邮件至企业应用顺排为 17–22，常见问题为 23。七个旧文件名保留跳转，代码形式的旧名映射不改写。
- 以正文文件为唯一来源，完整复制到中文帮助技能，保留原名与相对链接；不从上游英文页猜测中文功能已开放。
- 已按初始基线、P8 接入及邮件/群机器人/FIX-B2 后的源码分别复核。页面映射写明最后静态核对基线；未连接真实邮箱、群、OA、企业应用或 WPS。
- 第一轮逐章核对入口、保存边界、中文标签与当前状态；第二轮复核编号、旧链接、正文互链、导航、帮助主题及正文副本。未运行测试、构建、`docs:generate` 或 `docs:check`；纯文档交付无新增 TS 文件需 typecheck。
- Git HTTPS 克隆因缺少登录凭据未成功，文件由已授权 GitHub 插件读取；提交按任务允许的插件方式直接写入 `main`，不新建分支、不建 PR。
- VitePress 路由与侧栏格式对照[官方路由说明](https://vitepress.dev/guide/routing#route-rewrites)、[官方侧栏说明](https://vitepress.dev/reference/default-theme-sidebar)；应用内快捷链接对照 `app-link.ts`、Markdown 点击处理和 `app-menu.tsx`，保留 `legalwork://app/`，不误换协议。

### 尚存边界

站点全局配置与上游帮助路由已由 LW-INT8 按第三、四节接入；未构建或发布站点。工作屏、独立引擎、多法域完整保存及其他待接入页面的状态，只反映覆盖表注明的源码快照。后续集成应同步对应正文和覆盖表，不能把本次静态核对当作每个平台、每个安装包的运行验收。

### 并行内容包合流

推送前已读取 `baaacfbd239126aadc545d613f13c6eff613c93a` 新增的 `contentb-procedure-templates.md` 及 `INTEGRATION-CONTENTB.md`，保留其正文原样，并纳入本包总索引、起草交叉链接、站点导航和中文帮助主题。模板可被既有扫描读取；新增期限增量仍需该包规定的加载接点，本包没有将其写成已启用。该次变化未修改 UI 挂载代码，页面覆盖基线随之更新。

随后逐一读取 `886cb4f9f90be5c51bf53d72c165a7367753ab4b` 的 25 个 UI 文件差异及 B3 审查报告；加载、空态、币种字段、保存下载反馈与重试提示发生调整，路由、入口挂载、功能开关和正常态主操作未变。覆盖表已记入该最终基线，未把反馈文案修改视为新页面接入。

## 七、逐文件交付清单

下表每行的文件名对应 `docs/user-guide-zh/<文件名>` 正文及 `apps/server/resources/lexorder/skills/lexorder-help/references/<文件名>` 副本；两个完整路径由本段固定前缀与该行文件名组成。所有65份副本均随本包新增；未改的正文明确标为沿用。

| 文件名 | 正文处理 | 每文件说明 |
| --- | --- | --- |
| `00-index.md` | 新增 | 补齐01–23篇、通用主题与旧文件名映射。 |
| `00-quick-start.md` | 修改 | 校准期限和三格式证据导出流程，使用相对示例目录并接入连续阅读。 |
| `00-sidebar.md` | 修改 | 区分全局和案件导航，补收费、邮件、微信等实际入口。 |
| `01-jurisdiction.md` | 修改 | 对齐法域摘要和编辑器，明确多法域完整保存边界。 |
| `02-models.md` | 修改 | 保留模型与下载源说明，加入编号和前后章导航。 |
| `03-deadlines.md` | 修改 | 明确在案件聊天计算、首页查看候选并登记日历。 |
| `04-evidence.md` | 修改 | 统一三格式出件及大事记，补独立Office转换实例的实际处理。 |
| `05-drafting.md` | 修改 | 补动态模板覆盖和CONTENT-B交叉链接，区分文书生成与账务登记。 |
| `06-reviews-research.md` | 修改 | 说明审阅包、检索来源和Lexorder包的案件上下文条件。 |
| `07-cite-check.md` | 修改 | 校准案件对话核引入口和可用输入，区分待接入工作屏。 |
| `08-sms-service.md` | 修改 | 明确全局及案件短信入口，补物流和识别的数据发送范围。 |
| `09-ledger-watch.md` | 修改 | 补后台收费台账入口并与案件台账区分。 |
| `10-destinations.md` | 修改 | 同步机器人、邮件的数据去向与正文链接。 |
| `11-transcription.md` | 修改 | 保留转写条件与操作，加入编号和连续阅读。 |
| `12-ocr.md` | 修改 | 按实际AI提供商设置页说明OCR，更新高精度识别的接入状态。 |
| `13-redaction.md` | 修改 | 更新DOCX附加文字逐项处理及恢复映射状态不确定时的操作。 |
| `14-billing.md` | 修改 | 按已接入版本说明收费、开票、收款、收费台账及律所设置。 |
| `15-integrations.md` | 修改 | 更新群机器人和Windows WPS已接入状态及加密凭据处理。 |
| `16-engine-workbench.md` | 修改 | 合并工作屏和独立引擎说明，明确各自尚待接入的边界。 |
| `16-mail-wechat.md` | 修改 | 保留旧文件名跳转，正文位于 `17-mail-wechat.md`。 |
| `17-arbitration.md` | 修改 | 保留旧文件名跳转，正文位于 `18-arbitration.md`。 |
| `17-mail-wechat.md` | 新增 | 顺排邮件微信正文，更新已接入入口并补原EML重新提取。 |
| `18-arbitration.md` | 新增 | 顺排仲裁正文，区分可见模板和待接入程序、机构与期限适配。 |
| `18-jurisdictions-sync.md` | 修改 | 保留旧文件名跳转，正文位于 `19-jurisdictions-sync.md`。 |
| `19-jurisdictions-sync.md` | 新增 | 顺排多法域正文，区分可打开编辑器和未接通的完整保存与同步。 |
| `19-wps-addin.md` | 修改 | 保留旧文件名跳转，正文位于 `20-wps-addin.md`。 |
| `20-oa.md` | 修改 | 保留旧文件名跳转，正文位于 `21-oa.md`。 |
| `20-wps-addin.md` | 新增 | 顺排独立WPS侧边栏说明，明确部署条件及与外部打开的区别。 |
| `21-im-apps.md` | 修改 | 保留旧文件名跳转，正文位于 `22-im-apps.md`。 |
| `21-oa.md` | 新增 | 顺排OA正文，保留完整流程并明确设置入口待接入。 |
| `22-im-apps.md` | 新增 | 顺排企业自建应用正文，明确待接入状态和真实平台能力范围。 |
| `23-faq.md` | 新增 | 新增19个常见问题的准确入口与正文链接。 |
| `README.md` | 修改 | 给出整本手册的阅读顺序、入口状态与应用内快捷链接说明。 |
| `contentb-procedure-templates.md` | 沿用并行提交原文 | 沿用并行CONTENT-B正文，纳入本包索引、导航、主题路由和参考副本。 |
| `engine.md` | 修改 | 保留旧文件名跳转，正文位于 `16-engine-workbench.md#律迹引擎`。 |
| `lw-assistant.md` | 沿用原文 | 保留该通用主题正文，新增与原文一致的技能阅读副本。 |
| `lw-audio.md` | 修改 | 补充应用内快捷入口使用范围，正文原名随中文帮助包提供。 |
| `lw-back-office.md` | 沿用原文 | 保留该通用主题正文，新增与原文一致的技能阅读副本。 |
| `lw-calendar.md` | 修改 | 补充应用内快捷入口使用范围，正文原名随中文帮助包提供。 |
| `lw-connected-storage.md` | 修改 | 补充应用内快捷入口使用范围，正文原名随中文帮助包提供。 |
| `lw-dashboards.md` | 沿用原文 | 保留该通用主题正文，新增与原文一致的技能阅读副本。 |
| `lw-email.md` | 修改 | 补充应用内快捷入口使用范围，正文原名随中文帮助包提供。 |
| `lw-evaluations.md` | 修改 | 补充应用内快捷入口使用范围，正文原名随中文帮助包提供。 |
| `lw-evidence-catalog.md` | 修改 | 将重复且过时的证据说明合流到第04章，保留兼容入口。 |
| `lw-feature-availability.md` | 修改 | 区分具体发行开关与平台条件，修正语言和主题设置位置。 |
| `lw-files-documents.md` | 沿用原文 | 保留该通用主题正文，新增与原文一致的技能阅读副本。 |
| `lw-getting-started.md` | 修改 | 补充应用内快捷入口使用范围，正文原名随中文帮助包提供。 |
| `lw-index.md` | 修改 | 保留通用目录入口并链接完整中文主线与新版帮助包。 |
| `lw-integrations.md` | 修改 | 补应用内链接说明及可定位的研究网站经验章节。 |
| `lw-lexorder-mainland.md` | 修改 | 校准国内版工具总览的按钮名、入口和出件格式。 |
| `lw-localization.md` | 修改 | 解释界面与资源内容语言，限定快捷链接和上游标签脚本范围。 |
| `lw-models-fusion.md` | 修改 | 补充应用内快捷入口使用范围，正文原名随中文帮助包提供。 |
| `lw-office-addins.md` | 修改 | 补充应用内快捷入口使用范围，正文原名随中文帮助包提供。 |
| `lw-projects-sharing.md` | 修改 | 补充应用内快捷入口使用范围，正文原名随中文帮助包提供。 |
| `lw-recorder-settings.md` | 修改 | 补充应用内快捷入口使用范围，正文原名随中文帮助包提供。 |
| `lw-reviews.md` | 修改 | 补充应用内快捷入口使用范围，正文原名随中文帮助包提供。 |
| `lw-scheduled-tasks.md` | 修改 | 补充应用内快捷入口使用范围，正文原名随中文帮助包提供。 |
| `lw-screens.md` | 修改 | 以实际消费者、路由和设置作页面映射，单列待接入、隐藏及动态页面。 |
| `lw-settings-privacy.md` | 修改 | 补充应用内快捷入口使用范围，正文原名随中文帮助包提供。 |
| `lw-skills-workflows.md` | 修改 | 补充应用内快捷入口使用范围，正文原名随中文帮助包提供。 |
| `lw-tasks-intake.md` | 修改 | 补充应用内快捷入口使用范围，正文原名随中文帮助包提供。 |
| `lw-time-tracking.md` | 沿用原文 | 保留该通用主题正文，新增与原文一致的技能阅读副本。 |
| `lw-troubleshooting.md` | 修改 | 补充应用内快捷入口使用范围，正文原名随中文帮助包提供。 |
| `lw-wiki.md` | 修改 | 修复研究网站经验链接并保留知识库正文。 |
| `lw-workspaces-chats.md` | 修改 | 补充应用内快捷入口使用范围，正文原名随中文帮助包提供。 |

其他交付文件：

| 路径 | 说明 |
| --- | --- |
| `docs/user-guide-zh/navigation.json` | 新增8组58项完整站点导航，供第四节配置接入使用。 |
| `apps/server/resources/lexorder/skills/lexorder-help/SKILL.md` | 新增中文帮助问题路由、准确读取契约及入口状态处理。 |
| `docs/lexorder/integration/INTEGRATION-DOCS2.md` | 记录自动注册、共享配置接入、编号映射、复核限制与完整文件清单。 |
