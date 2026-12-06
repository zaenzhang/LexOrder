# LW-P8 阶段 8：人民币计费、发票、风险代理、按件（长任务）
目标：律所后台用人民币记工时和收费，出中文账单；支持按件收费、风险代理；登记开票并与收款对账；收费台账。
代码现状：两处写死欧元：apps/server/src/back-office/import.ts 约 142 行、back-office/invoice-word.ts 约 249 行；账单按模板 locale 格式化金额（invoice-word.ts 约 126 行），现有模板是奥地利德语和英国英语；工时和费率带币种字段。
## 你的范围
1. apps/server/src/lexorder/billing/settings.ts：律所默认币种（默认人民币）；两处写死欧元改读这个设置——本对话允许改这两行，改动登记进 INTEGRATION-P8.md 的「已改上游」一节。
2. apps/server/resources/lexorder/invoice-templates/zh-CN.docx（用脚本生成，附脚本）：律所抬头、委托人、案件、服务明细、金额大写（用 calc/cn-amount.ts）、收款账户；zh-CN 格式化；模板注册写进 INTEGRATION。
3. packages/types/src/lexorder-billing.ts、billing/fee-arrangements.ts：计时、按件（整案或分阶段）、风险代理（基础费用+按结果比例，记录比例、基数、触发条件）、混合。
4. billing/contingency.ts：按回款或判决金额算应收，支持分段比例，返回计算过程；界面并排显示约定比例和所在地收费指引参考数字（只显示）。
5. billing/fapiao.ts、reconciliation.ts：开票申请（抬头、税号、金额、税率、项目名称）、号码和日期回填、状态（待开、已开、作废、红冲）；与收款对账。只登记对账，不连税务接口。
6. apps/server/src/lexorder/ledger/finance.ts、apps/app/src/lexorder/ledger/finance-ledger-page.tsx + client：按案件汇总应收、已开票、已收、未收、账龄，导出 Excel（参考已有 ledger/export-xlsx.ts）。
7. 工具 lexorder_fee_arrangement、lexorder_fapiao_record、lexorder_finance_ledger，路由，后台页面入口写进 INTEGRATION。
8. resources/lexorder/templates/ 追加委托代理合同、收费确认书模板（按阶段 4 的模板格式，先读该目录）。
9. docs/user-guide-zh/14-billing.md。
依据：《律师服务收费管理办法》、关于规范律师服务收费的意见（含风险代理限制），各省收费指引给链接；发票字段按增值税发票（含数电发票）票面。参考 LexOrder-ref main src/lib/finance/、src/server/finance/。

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
