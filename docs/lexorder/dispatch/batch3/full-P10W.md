# LW-P10W 核引工作屏 + 清单导出 + 手册（长任务）
已有：阶段 5C 的核引（apps/server/src/lexorder/cite-check/ service/extract/verify/export/multi-jurisdiction，apps/app/src/lexorder/cite-check/ panel/client），先通读。Rust 引擎还没接，本任务只用 TS 核对结果，留好引擎结果的接入位（接口里一个可选 source: "ts" | "engine"）。
## 你的范围
1. apps/app/src/lexorder/cite-check/workbench.tsx（+ 需要的子组件和 client 追加）：左边文书（docx/文本/PDF，PDF 先转文本并记住页码），右边引用列表；每条显示确定性核对结果和库内原文（法条库 apps/server/resources/lexorder/statutes/）；律师逐条标「确认无误 / 需修改 / 存疑」并可写备注；标记直接保存到 .legalwork/lexorder/cite-check-marks.json，每次修改留一条修订（时间、发起人：律师点击或助手按律师指示）；点引用定位到文书原文位置。不弹审批。
2. 服务端：apps/server/src/lexorder/cite-check/marks.ts（读写标记和修订），本对话允许追加 cite-check/export.ts：在清单上加「律师标记」「备注」两列，出 Word 和 Excel 两种。
3. 路由、入口（案件首页或核引面板里「打开工作屏」）、i18n 写进 docs/lexorder/integration/INTEGRATION-P10W.md。
4. docs/user-guide-zh/16-engine-workbench.md：核引工作屏怎么用；引擎部分写「接入中」。
验收口径：一份含 10 条引用的起诉状，逐条标记后导出 Word/Excel，标记列正确；重开后标记还在；PDF 输入能定位页码。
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
