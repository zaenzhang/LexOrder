# LW-P9A-N 阶段 9A 下半：群机器人推送、日历订阅、用 WPS 打开（长任务）
## 你的范围
1. apps/server/src/lexorder/notify/index.ts（统一推送模块）+ feishu.ts、dingtalk.ts、wecom.ts：向用户填的群机器人 webhook 发消息（含签名校验方式，按各平台文档）；内容是期限临近、开庭提醒、案件动态摘要，可选是否带案件名称。
2. 接入阶段 6 每日检查：apps/server/src/lexorder/watch/daily-check.ts 已存在，不改它，把要追加的调用写进 INTEGRATION-P9AN.md。
3. apps/app/src/lexorder/notify-section.tsx + client：设置里填 webhook、选推送内容、发测试消息。
4. docs/user-guide-zh/15-integrations.md：飞书、钉钉、企业微信日历怎么订阅 Lexorder 的日历地址（上游已有 apps/server/src/calendar/ical.ts、subscriptions.ts，先读），核对中文和时区（默认时区问题一并写清）；群机器人配置步骤。
5. apps/desktop/electron/lexorder-wps.mjs：把「用 WPS 打开」登记进文件打开方式（上游 apps/desktop/electron/file-applications.mjs，注册 1–2 行写进 INTEGRATION）；Windows 上探测 WPS 安装路径。
6. 推送通道的「数据去向」条目：另一个对话在写 apps/server/src/lexorder/destinations.ts，你不要建它，把条目写进 INTEGRATION。
依据：飞书开放平台、钉钉开放平台、企业微信开发者中心群机器人文档（给链接）。参考 LexOrder-ref main src/lib/notifications/、src/server/reports/push-weekly.ts。

## 共同约定（本批 9 个并行对话都适用）
1. 环境：你在 ChatGPT 聊天模式，用你自己的云端环境 + GitHub 插件操作私有仓库 zaenzhang/Lexorder-lw（分支 main）。先把仓库拉下来，用相对路径读写；不要引用任何 D: 盘路径。这是律迹国内版，基于 eigenweltlabs/legalwork（Electron + Vite React 前端 apps/app + Node 服务 apps/server + 共享类型 packages/types）。老仓库 zaenzhang/LexOrder（下文 LexOrder-ref）是参考代码，能读就读，纯函数可以直接搬（许可证不用管）；读不到就按计划自己实现，并在交付里写明。
2. 先读：docs/lexorder/registration-points.md、docs/lexorder/integration/INTEGRATION-P2/P4/P5/P5C/P6.md、apps/server/src/lexorder/、apps/app/src/lexorder/、packages/types/src/lexorder-*.ts，学已有写法，复用已有接口（期限 deadlines/service.ts 的 calculateCnDeadline、cn-periods.ts、lexorder-dates.ts、calc/cn-amount.ts 的 toChineseUppercaseAmount、案件信息 matter/store.ts、法域 legal-context-store.ts），别重定义。
3. 长任务：把「你的范围」每一项都做完再交付，不要做一小段就停下来问。不确定处自己按计划原则选合理做法，写进「我替你做的决定」。做完自己通读复查两轮（类型自洽、导入路径真实存在、严格模式能过）。
4. 只新增文件（除非「你的范围」明确允许改某个已有文件）。需要改已有文件的地方（routes/lexorder.ts 路由、opencode-plugins/lexorder-tools.ts 工具注册、project-home.tsx 等入口、设置页、i18n apps/app/src/i18n/*、main.mjs、registration-points.md），不要改，而是写进 docs/lexorder/integration/INTEGRATION-<编号>.md：逐个文件给出完整代码块和插入位置。之后由一个集成对话统一接入。fork 代码放 apps/server/src/lexorder/、apps/server/resources/lexorder/、apps/app/src/lexorder/、packages/types/src/lexorder-*.ts、docs/user-guide-zh/。
5. 不跑测试（单个测试也不跑）。只能跑 typecheck 检查自己的新文件。
6. 法律数据一律标 "status": "draft"，每条带依据（法规全称+条号）和官方来源链接；可联网核对；不确定写进 notes，不要编。
7. 界面文字中文；沿用 apps/app/src/components/ui/ 组件和 --lw-* 样式变量，不自创样式。不加审批、确认弹窗、白名单之类的门槛；数据外发只显示、不拦。
8. 不建分支、不开 PR。提交直接进 main：先 git pull --rebase origin main（其它 8 个对话也在往 main 加新文件，文件不重叠），再 git push origin main。不能 git push 就用 GitHub 插件把文件直接提交到 main。实在推不上，立刻在回复里说清卡在哪一步。
9. 交付回复：第一行「【Codex 完成】<编号> <提交 sha>」；然后文件清单（每个一句话）、核对过的来源、我替你做的决定、尚存疑点、集成者要做的事摘要。
