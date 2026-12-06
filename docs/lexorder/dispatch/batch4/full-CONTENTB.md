# LW-CONTENT-B 内容补全：行政、执行、保全与常用非诉文书，期限覆盖核对（长任务）
先盘点 apps/server/resources/lexorder/templates/（已有民事起诉/答辩/上诉、要素式各案由、仲裁四类、委托合同/收费确认书等）和 apps/server/src/lexorder/deadlines/ 的规则表，再补缺：
1. 文书模板（按现有 JSON+docx 格式与 AIGC 标识约定，docx 用已有 _build 脚本生成）：行政起诉状、行政答辩状、行政上诉状、行政复议申请书；强制执行申请书、执行异议书、执行异议之诉起诉状、恢复执行申请书；财产保全申请书、证据保全申请书、行为保全申请书、担保书；管辖权异议申请书、调查取证申请书、鉴定申请书、延期举证申请书、证人出庭申请书；再审申请书；授权委托书、律师事务所函；律师函、法律意见书若缺则补。
2. 期限规则追加（不改已有条目）：行政诉讼起诉期限与上诉、行政复议申请期限、管辖权异议期间、举证期限、再审申请期限、执行异议、申请执行时效、保全后起诉期限等；先查已有哪些，避免重复。每条带依据（法规全称+条号）和官方链接，status draft。
3. 每个模板在 README 里登记（参考 templates/README-P11ARB.md 的写法，新建 README-CONTENTB.md）。
依据：《行政诉讼法》《行政复议法》（2024 修订）《民事诉讼法》（2023 修正）及其司法解释、最高法相关诉讼文书样式；联网核对条号。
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
