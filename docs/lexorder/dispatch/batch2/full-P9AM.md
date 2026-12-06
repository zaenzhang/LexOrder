# LW-P9A-M 阶段 9A 上半：国内邮箱与微信聊天记录导入（长任务）
## 你的范围
1. packages/lexorder-mail-mcp/（新包）：本地 MCP，IMAP/SMTP，支持 163、QQ、阿里企业邮、腾讯企业邮等，授权码登录；搜索、读信、下载附件到案件、写草稿、发送；预置常见邮箱服务器地址；按需拉取不常驻。先看 actaport 本地 MCP 随包分发的先例（apps/desktop/electron-builder.yml 的 extraResources、apps/desktop/electron/main.mjs 约 131–140 行、packages/actaport-mcp）。
2. apps/desktop/electron/lexorder-mcp.mjs：注册 fork 的本地 MCP；main.mjs 一行、叠加打包配置（apps/desktop/electron-builder.lexorder.yml）的资源写进 INTEGRATION-P9AM.md。不改 packages/types/src/connectors.ts。
3. apps/server/src/lexorder/mail/import.ts：一封邮件和附件存进案件材料，记录发件人、时间、主题，可进证据清单和大事记。
4. apps/server/src/lexorder/wechat/import.ts + resources/lexorder/skills/cn-wechat-evidence/SKILL.md：导入微信导出的文本、截图、合并转发消息文件，识别发言人和时间，生成带原图页码的聊天记录整理稿，可进证据清单（证据清单接口见 apps/server/src/lexorder/evidence/）。
5. 界面：apps/app/src/lexorder/mail/mail-settings.tsx（添加邮箱账号）、mail-import-dialog.tsx、apps/app/src/lexorder/wechat/wechat-import.tsx，各配 client。
6. 邮箱通道的「数据去向」条目：另一个对话在写 apps/server/src/lexorder/destinations.ts，你不要建它，把要追加的条目写进 INTEGRATION。
7. docs/user-guide-zh/16-mail-wechat.md。
依据：各邮箱服务商公布的 IMAP/SMTP 地址和授权码说明（给链接）。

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
