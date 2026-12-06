# LW-P7B-R 阶段 7B 上半：个人信息脱敏（长任务）
目标：对一份或一批材料生成脱敏副本，同一个人或公司在多份文件里的代称一致，原件不动。
## 你的范围
1. apps/server/src/lexorder/redaction/detectors.ts：身份证号（含校验位）、手机号、固定电话、银行卡号（Luhn）、统一社会信用代码（校验位）、护照号、车牌、邮箱、详细地址；案号和法院名称默认保留。
2. redaction/names.ts：先用案件信息里的当事人名单做词典；再用本地模型或当前对话模型补充识别人名机构名（用远程模型时界面显示目的地）。
3. redaction/mapping.ts：同一主体整批换成同一代称（张某、甲公司；身份证保留前 6 后 4 等），映射表存 .legalwork/lexorder/redaction-map.json，可还原。
4. redaction/apply-docx.ts、apply-pdf.ts：文本和 docx 直接替换；PDF 同时处理文字层、批注、文档属性，扫描页按 OCR 坐标盖黑块；结果写副本。服务端已有 pdf-lib、pdfjs-dist、@embedpdf/pdfium，先看 apps/server/package.json。
5. apps/app/src/lexorder/redaction/redaction-preview.tsx + client：左右对照，逐项勾选、改代称，生成副本；工具 lexorder_redact 注册写进 INTEGRATION-P7BR.md。
6. 中文手册 docs/user-guide-zh/13-redaction.md：提示保留映射表的脱敏材料仍可还原。
依据：个人信息保护法对个人信息和敏感个人信息的界定；最高人民法院裁判文书公开隐名做法。参考 LexOrder-ref main src/lib/identity-documents/、src/lib/conflicts/name-normalize.ts。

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
