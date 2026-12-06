# LW-P3R 阶段 3 补齐：大事记、主张与证据关系、页码映射、目录 Excel、Word 转 PDF（长任务）
计划：仓库 .planning 不在 main，按下面写。证据目录、Word 清单、分页 PDF 合订已经在 main（apps/server/src/lexorder/evidence/、apps/app/src/lexorder/evidence/、packages/types/src/lexorder-evidence.ts），先通读，再补齐下面缺的。本对话允许改这三个证据目录下的已有文件。
## 你的范围
1. 页码映射 evidence/bundle-map.ts：合订时记每份材料 sha256、原文件第几页对应合订本第几页、生成时间，存 .legalwork/lexorder/evidence-bundle-map.json；目录导出只读这份映射，不另算页码；材料之后被改或删时面板显示「来源已变化」，只显示不阻止导出。已有就核对补全。
2. 证据目录导出补 Excel 版（已有 Word 就保留），表头取案件信息，页码范围取自映射。
3. 主张与证据关系 evidence/claims.ts + 类型追加：一张关系表（主张、证据、证明目的、原件页或段），存 .legalwork/lexorder/claim-evidence.json；「按证据看」「按主张看」两个视图都从它生成；没证据的主张、没挂主张的证据各给一条提示（只提示）。面板加两个视图切换。
4. 大事记：apps/server/src/lexorder/chronology/extract.ts、export.ts（导出 Word）、apps/app/src/lexorder/chronology/chronology-panel.tsx + client、resources/lexorder/skills/cn-chronology/SKILL.md。从材料抽「日期、事件、出处文件和页码」，日期保留原文精度（只有年月的不补日），律师逐条取舍。可参考 LexOrder-ref main src/lib/evidence/event-date.ts、chronology-assessment.ts、src/server/evidence/chronology-word.ts。
5. Word 转 PDF：apps/desktop/electron/lexorder-office-convert.mjs，本机有 Word 或 WPS 时调用本机程序转 PDF，没装时返回提示；main.mjs 注册写进 INTEGRATION。
6. 工具 lexorder_chronology、lexorder_claim_evidence 的注册、路由、入口写进 INTEGRATION-P3R.md。
7. 中文手册 docs/user-guide-zh/04-evidence.md（证据目录、合订本、主张与证据、大事记）。
验收口径：调换两份证据顺序重新生成，目录页码和合订本同步变化；只有年月的日期没被补日；两个视图内容一致。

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
