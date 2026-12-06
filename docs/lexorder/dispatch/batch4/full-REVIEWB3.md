# LW-REVIEW-B3 第三批代码只读审查（长任务）
只读审查，不改代码，只新增报告。对象：
- Lexorder-lw main 上 LW-P10W（06d183c）、P10S（3cea28e）、P10B（f4125d9）、P9B-W（3150281）、P9B-OA（f41695a）、P9B-IM（8f2c181）新增的文件和各自 INTEGRATION 文档；
- 老仓库 zaenzhang/LexOrder 分支 lexorder/electron-main 的 LW-P10E 提交 76f0d4b4（宿主动作入口、草稿档案）。
查：正确性（类型、导入路径、和已有模块接口：cite-check、engine、notify、matter、ledger、destinations）；安全（SSRF：OA 与自建应用地址；凭证落盘；路径穿越：引擎案卷目录、WPS 文档；命令注入：引擎进程启动参数；引擎 stdio 进程泄漏和每案隔离）；P10E 是否还有返回 HUMAN_ACTION_REQUIRED 或指向旧工作台的路径、草稿档案缺规则时是否优雅返回；样本集预期结果的法律依据是否可信（抽查官方原文）；有没有加门禁/确认弹窗/白名单。
交付 docs/lexorder/review/CODE-REVIEW-B3.md（P0/P1/P2，每条文件:行、证据、建议代码），提交到 Lexorder-lw main。回复第一行「【Codex 完成】LW-REVIEW-B3 <sha>」。
## 共同约定（本批并行对话都适用）
1. 环境：你在 ChatGPT 聊天模式，用你自己的云端环境 + GitHub 插件操作私有仓库 zaenzhang/Lexorder-lw（分支 main）。先把仓库拉下来，用相对路径读写；不要引用任何 D: 盘路径。这是律迹国内版，基于 eigenweltlabs/legalwork（Electron + Vite React 前端 apps/app + Node 服务 apps/server + 共享类型 packages/types）。老仓库 zaenzhang/LexOrder（下文 LexOrder-ref）是参考代码，能读就读，纯函数可以直接搬（许可证不用管）；读不到就按计划自己实现，并在交付里写明。
2. 先读：docs/lexorder/registration-points.md、docs/lexorder/integration/INTEGRATION-P2/P4/P5/P5C/P6.md、apps/server/src/lexorder/、apps/app/src/lexorder/、packages/types/src/lexorder-*.ts，学已有写法，复用已有接口（期限 deadlines/service.ts 的 calculateCnDeadline、cn-periods.ts、lexorder-dates.ts、calc/cn-amount.ts 的 toChineseUppercaseAmount、案件信息 matter/store.ts、法域 legal-context-store.ts），别重定义。
3. 长任务：把「你的范围」每一项都做完再交付，不要做一小段就停下来问。不确定处自己按计划原则选合理做法，写进「我替你做的决定」。做完自己通读复查两轮（类型自洽、导入路径真实存在、严格模式能过）。
4. 只新增文件（除非「你的范围」明确允许改某个已有文件）。需要改已有文件的地方（routes/lexorder.ts 路由、opencode-plugins/lexorder-tools.ts 工具注册、project-home.tsx 等入口、设置页、i18n apps/app/src/i18n/*、main.mjs、registration-points.md），不要改，而是写进 docs/lexorder/integration/INTEGRATION-<编号>.md：逐个文件给出完整代码块和插入位置。之后由下一轮集成对话统一接入（本轮的集成对话 LW-INT3 正在改这些共享文件，你千万不要动它们）。fork 代码放 apps/server/src/lexorder/、apps/server/resources/lexorder/、apps/app/src/lexorder/、packages/types/src/lexorder-*.ts、docs/user-guide-zh/。
5. 不跑测试（单个测试也不跑）。只能跑 typecheck 检查自己的新文件。
6. 法律数据一律标 "status": "draft"，每条带依据（法规全称+条号）和官方来源链接；可联网核对；不确定写进 notes，不要编。
7. 界面文字中文；沿用 apps/app/src/components/ui/ 组件和 --lw-* 样式变量，不自创样式。不加审批、确认弹窗、白名单之类的门槛；数据外发只显示、不拦。
8. 不建分支、不开 PR。提交直接进 main：先 git pull --rebase origin main（其它对话也在往 main 提交，文件不重叠），再 git push origin main。不能 git push 就用 GitHub 插件把文件直接提交到 main。实在推不上，立刻在回复里说清卡在哪一步。
9. 交付回复：第一行「【Codex 完成】<编号> <提交 sha>」；然后文件清单（每个一句话）、核对过的来源、我替你做的决定、尚存疑点、集成者要做的事摘要。
