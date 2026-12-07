# LW-BRAND-A · 执行品牌残留替换（非共享文件部分）

## 通用规则（必读）
- 仓库 zaenzhang/Lexorder-lw，直接在 `main` 上提交推送；不建分支、不开 PR。
- 先读 `AGENTS.md`、`docs/lexorder/registration-points.md`。
- **只新增文件**。不得修改共享文件：`apps/server/src/routes/lexorder.ts`、`lexorder-tools.ts`、project-home、settings、i18n zh/en/de、`main.mjs`、`electron-builder.lexorder.yml`、`registration-points.md`、`docs/lexorder/integration/INT4-REPORT.md`，以及 `docs/user-guide-zh/` 与 `lexorder-help/references/` 的已有文件。需要改共享文件的，写进 `docs/lexorder/integration/INTEGRATION-<ID>.md` 交给集成对话「执行LW INT4」。
- 防长度上限：只读需要的文件片段，不取整个仓库快照；对话里不贴大段内容；每完成一个小节就提交推送一次，并在自己的报告文件末尾追加进度行；中断后接替者从报告最后一行继续。
- 不设任何门禁、确认弹窗或白名单；不上传真实案件材料（只用合成数据）。
- 完成后回复以「【Codex 完成】<ID>」开头，列出提交 SHA 和结论。
## 要做
按 `docs/lexorder/integration/INTEGRATION-BRAND.md` 与 `docs/lexorder/review/BRAND-RESIDUE.md` 逐条执行 (a) 类用户可见替换，优先级按报告“结论与优先处理项”顺序（下载/更新入口、Office 协议与 manifest、支持/反馈目的地、Berlin 默认时区、其余 UI 与帮助文案）。
- 本任务**允许修改**通用规则里“共享文件清单”以外的已有文件（这是唯一例外）；涉及共享文件清单内文件（含 main.mjs、electron-builder.lexorder.yml、i18n、routes/lexorder.ts、components/ui 等）的条目不要改，汇总写进新文件 `docs/lexorder/integration/INTEGRATION-BRAND-SHARED.md`。
- 保留：(b) 内部标识、(c) 上游许可与版权、真实第三方服务名、历史作者。
- Berlin 时区：只改报告指出的“省略时区默认”路径，改为 Asia/Shanghai 或从用户设置读取；德国专用规则保持原样。
- 每处理完报告中的一组编号就提交推送一次，并在新文件 `docs/lexorder/review/BRAND-A-REPORT.md` 追加进度行（编号、文件、提交 SHA）。不跑测试。
