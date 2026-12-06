# LW-P9B-IM 飞书、钉钉、企业微信应用级接入（长任务）
已有：P9A-N 的群机器人推送 apps/server/src/lexorder/notify/（index/feishu/dingtalk/wecom），先读，在同一套结构下加「自建应用」能力，不改群机器人已有行为。
## 你的范围
1. apps/server/src/lexorder/notify/apps/：统一接口 AppConnector { sendTodo, syncEvent, readGroupMessages }，三个适配器 feishu-app.ts、dingtalk-app.ts、wecom-app.ts：用户在平台上自建应用后填凭证（App ID/Secret、CorpId 等），获取和缓存 access token；发待办、同步日程（期限、开庭）、读指定群消息（可存入案件材料）。三家按同一结构都做，官方接口不支持的能力返回明确说明。
2. 凭证存储沿用现有保管库方式（先读 apps/server/src/file-storage/oauth/vault.ts 与 P7A 的 lexorder-vault-key.mjs）。
3. apps/app/src/lexorder/notify/apps-section.tsx + client：填凭证、测试连接、选同步内容。
4. 路由、设置入口、i18n、数据去向条目写进 docs/lexorder/integration/INTEGRATION-P9BI.md；不要改 notify/index.ts 等已有文件，需要的改动也写进 INTEGRATION。
5. docs/user-guide-zh/21-im-apps.md：三家各自的建应用步骤和所需权限。
依据：飞书开放平台、钉钉开放平台、企业微信开发者中心的官方接口文档（给链接，核对接口路径和权限名）。
## 共同约定（本批并行对话都适用）
1. 环境：你在 ChatGPT 聊天模式，用你自己的云端环境 + GitHub 插件操作私有仓库 zaenzhang/Lexorder-lw（分支 main）。先把仓库拉下来，用相对路径读写；不要引用任何 D: 盘路径。这是律迹国内版，基于 eigenweltlabs/legalwork（Electron + Vite React 前端 apps/app + Node 服务 apps/server + 共享类型 packages/types）。老仓库 zaenzhang/LexOrder（下文 LexOrder-ref）是参考代码，能读就读，纯函数可以直接搬（许可证不用管）；读不到就按计划自己实现，并在交付里写明。
2. 先读：docs/lexorder/registration-points.md、docs/lexorder/integration/INTEGRATION-P2/P4/P5/P5C/P6.md、apps/server/src/lexorder/、apps/app/src/lexorder/、packages/types/src/lexorder-*.ts，学已有写法，复用已有接口（期限 deadlines/service.ts 的 calculateCnDeadline、cn-periods.ts、lexorder-dates.ts、calc/cn-amount.ts 的 toChineseUppercaseAmount、案件信息 matter/store.ts、法域 legal-context-store.ts），别重定义。
3. 长任务：把「你的范围」每一项都做完再交付，不要做一小段就停下来问。不确定处自己按计划原则选合理做法，写进「我替你做的决定」。做完自己通读复查两轮（类型自洽、导入路径真实存在、严格模式能过）。
4. 只新增文件（除非「你的范围」明确允许改某个已有文件）。需要改已有文件的地方（routes/lexorder.ts 路由、opencode-plugins/lexorder-tools.ts 工具注册、project-home.tsx 等入口、设置页、i18n apps/app/src/i18n/*、main.mjs、registration-points.md），不要改，而是写进 docs/lexorder/integration/INTEGRATION-<编号>.md：逐个文件给出完整代码块和插入位置。之后由下一轮集成对话统一接入（本轮的集成对话 LW-INT2 正在改这些共享文件，你千万不要动它们）。fork 代码放 apps/server/src/lexorder/、apps/server/resources/lexorder/、apps/app/src/lexorder/、packages/types/src/lexorder-*.ts、docs/user-guide-zh/。
5. 不跑测试（单个测试也不跑）。只能跑 typecheck 检查自己的新文件。
6. 法律数据一律标 "status": "draft"，每条带依据（法规全称+条号）和官方来源链接；可联网核对；不确定写进 notes，不要编。
7. 界面文字中文；沿用 apps/app/src/components/ui/ 组件和 --lw-* 样式变量，不自创样式。不加审批、确认弹窗、白名单之类的门槛；数据外发只显示、不拦。
8. 不建分支、不开 PR。提交直接进 main：先 git pull --rebase origin main（其它对话也在往 main 提交，文件不重叠），再 git push origin main。不能 git push 就用 GitHub 插件把文件直接提交到 main。实在推不上，立刻在回复里说清卡在哪一步。
9. 交付回复：第一行「【Codex 完成】<编号> <提交 sha>」；然后文件清单（每个一句话）、核对过的来源、我替你做的决定、尚存疑点、集成者要做的事摘要。
