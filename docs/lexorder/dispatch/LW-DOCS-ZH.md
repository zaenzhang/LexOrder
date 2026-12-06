# LW-DOCS-ZH：中文使用说明（汉化上游手册 + 入门 + 左侧导航说明）

你在 ChatGPT 聊天模式里，通过 GitHub 插件直接操作仓库 `zaenzhang/Lexorder-lw` 的 `main` 分支。这是律迹（Lexorder）国内版，基于 eigenweltlabs/legalwork。用户是中国大陆执业律师，第一次打开 App 不知道怎么用：不清楚「项目」和「案件」的关系，不知道「后台 → 案件 / 客户 / 人员 / 机构」干什么，也不知道左侧一列图标各是什么。仓库里没有中文入门说明。

## 目标

在 `docs/user-guide-zh/` 下交付一套完整的中文使用说明：

1. **汉化上游手册**：把 `docs/user-guide/` 下的英文手册（约 29 篇 .md）逐篇译成简体中文，放到 `docs/user-guide-zh/`。
2. **合并我们已有的 9 篇**：`docs/user-guide-zh/01-jurisdiction.md` … `09-ledger-watch.md` 是我们新增的大陆律师功能（法域、模型、期限、证据目录、文书、审阅检索、核引、法院短信、台账动态）。保留文件名和内容，只在需要时补链接，不要重写。
3. **新写 3 篇**（最重要，写给律师看，白话、短句）：
   - `00-index.md`：总目录。上面是「我想做什么 → 看哪篇」的问答表（仿照 `docs/user-guide/index.md`），覆盖汉化篇和我们的 01–09。
   - `00-getting-started.md`：入门。① 安装后第一次打开要做的事（连模型、选文件夹、默认法域）；② **对象关系**（见下文「已确认的事实」）；③ **一个案子从头到尾**：创建项目 → 填案件信息/法域 → 放材料 → 期限进日历 → 聊天起草/核引 → 证据目录导出 Word+PDF → 台账/今日查看动态。每步写清点哪里，链接到对应的 01–09 篇。
   - `00-sidebar.md`：左侧导航逐项说明。左边窄图标栏每个图标、宽侧栏里每一节（置顶、项目、最近会话等）、进入项目后项目内每一项（首页、文件、任务、日历、表格审阅、会话），以及项目首页标题旁我们加的按钮（案件信息、法域标签、证据目录、期限、文书、短信等）。每项一行「它是什么 / 什么时候用 / 详见哪篇」。
4. 汉化篇的文件名：用英文原名加前缀 `lw-`，例如 `lw-getting-started.md`、`lw-back-office.md`、`lw-projects-sharing.md`（避免和 01–09 冲突）。`screens.json`、`i18n.json` 这类生成文件不译，`screens.md` 要译。

## 已确认的事实（Claude 已读代码核对，写入门时以此为准）

- **项目（Project）= 办案工作台**：一个文档文件夹 + 会话 + 任务 + 日历 + 表格审阅 + 证据目录等。日常干活都在项目里。创建项目时可选本地已有文件夹；不选则在本地数据目录建 files 文件夹。
- **后台（左侧公文包图标，中文界面叫「后台」）里的 案件 / 客户 / 人员 / 机构** = 律所的通讯录和案卷登记簿（CRM），可跨项目共用。案件（Matter）有名称、案号（File number）、客户、状态等；客户直接指向一个人员或一个机构；机构包括公司、法院、行政机关、律所等，用「机构类型」区分。
- **两者靠「关联」连接**，且是可选的：创建项目时选模板「法律案件」，用 **添加案件 / 添加客户** 关联；之后在 **项目首页 → 项目详情** 修改。不关联也能正常办案。一个案件记录可以挂到多个项目。关联案件后，它的客户会以「经由 某案件」显示在项目里。
- **我们新增的「案件信息」**（当事人、诉讼地位、案号、受理法院、案由、审级、承办法官、代理律师）存在**项目**上，不在后台案件记录里；后台案件也有自己的「案号」字段，两边**目前不同步**。入门里如实写明：「案件信息」是办案用的，后台案件是登记/通讯录用的，独立律师可以只用项目 + 案件信息，后台按需使用。
- 左侧窄图标栏的项和中文名来自代码：`apps/app/src/react-app/domains/session/sidebar/sidebar-customization.tsx` 的 `SIDEBAR_ITEMS`，以及 `main-action-rail.tsx` 的 `lexorderNavItems`（今日、案件台账、粘贴法院短信）。中文标签以 `apps/app/src/i18n/locales/zh.ts` 和 `apps/app/src/lexorder/p6-copy.ts` 为准，例如 sidebar.backOffice=后台、timesheets.workspace_title=工时跟踪、home.nav_label=主页、assistant.title=你的助手、scheduled.title=定时任务、calendar.title=日历、projects.plural=项目、sidebar.tasks=任务、sidebar.workflows=工作流、recorder.nav_label=录音、wiki.title=Wiki、sidebar.evals=评测。侧栏可以在「自定义」里显示/隐藏和排序，说明里提一句。
- 上游手册在 App 里内置给助手用（`legalwork-help` 技能读取 `docs/user-guide/`，有测试比对文件内容）。所以**不要改 `docs/user-guide/` 下任何文件**，中文只放 `docs/user-guide-zh/`。

## 翻译要求

- 界面按钮、菜单名一律用 `zh.ts` 里的实际中文（用加粗 **…** 标出），不要自己意译；找不到对应键时保留英文并在括号里给中文意思。查找方法：在 `apps/app/src/i18n/locales/en.ts` 找到英文原文对应的键，再到 `zh.ts` 取同键中文。
- 只写 App 里**真的有入口**的功能。上游手册提到但我们已关闭/移除的（订阅、套餐、使用统计上报、Eigenwelt 账户相关），汉化时注明「国内版默认关闭」或略去，参考 `docs/lexorder/isolation.md` 和 `packages/types/src/lexorder-flags.ts`。
- 涉及德国/奥地利/英美的专属内容（如 Austrian RIS、Aktenzeichen、DE 期限规则）照译但标注「境外法域，国内版暂不适用」。
- 链接：汉化篇之间互相链接改成指向 `lw-*.md`；链接到 01–09 和 00-* 用相对路径。
- 术语统一：Project=项目，Matter=案件，Client=客户，People=人员，Organisation=机构，Back Office=后台，Workspace=工作区，Chat/Session=会话，Task=任务，Workflow=工作流，Skill=技能，Connector=连接器，Tabular Review=表格审阅，Wiki=Wiki，Deadline=期限，Calendar=日历。
- 篇幅：汉化忠实但可以删掉明显的重复句；新写的 3 篇每篇控制在 150 行以内，多用编号步骤和表格。

## 约束

- **不跑任何测试**，也不需要 typecheck（只改文档）。
- **只新增 `docs/user-guide-zh/` 下的文件**，外加可选地在 `docs/user-guide-zh/01-09` 里补链接。不改任何代码、不改 `docs/user-guide/`、不改别的目录。目前约 10 个对话同时往 main 加新文件，你的目录不和它们重叠。
- 提交：分 2–4 个提交（如：汉化前半、汉化后半、00 三篇）。每次推送前先拉取最新 main，直接推 main。提交说明用中文或英文普通句子，写清 LW-DOCS-ZH。
- 遇到不确定的地方，自己按上面的原则选一个合理做法，写进交付回复的「我替你做的决定」，继续做完，不要中途停下来问。

## 交付回复

第一行：`【Codex 完成】LW-DOCS-ZH <最后一个提交 sha>`
然后：文件清单（每个一句话）、我替你做的决定、发现的界面/文档不一致之处（例如手册写了但界面找不到的入口）、尚存疑点。
