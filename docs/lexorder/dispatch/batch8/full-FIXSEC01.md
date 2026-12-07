# LW-FIX-SEC01 · 修复证据合订重复引用放大输出（中危）

## 通用规则（必读）
- 仓库 zaenzhang/Lexorder-lw，直接在 `main` 上提交推送；不建分支、不开 PR。
- 先读 `AGENTS.md`、`docs/lexorder/registration-points.md`。
- **只新增文件**。不得修改共享文件：`apps/server/src/routes/lexorder.ts`、`lexorder-tools.ts`、project-home、settings、i18n zh/en/de、`main.mjs`、`electron-builder.lexorder.yml`、`registration-points.md`、`docs/lexorder/integration/INT4-REPORT.md`，以及 `docs/user-guide-zh/` 与 `lexorder-help/references/` 的已有文件。需要改共享文件的，写进 `docs/lexorder/integration/INTEGRATION-<ID>.md` 交给集成对话「执行LW INT4」。
- 防长度上限：只读需要的文件片段，不取整个仓库快照；对话里不贴大段内容；每完成一个小节就提交推送一次，并在自己的报告文件末尾追加进度行；中断后接替者从报告最后一行继续。
- 不设任何门禁、确认弹窗或白名单；不上传真实案件材料（只用合成数据）。
- 完成后回复以「【Codex 完成】<ID>」开头，列出提交 SHA 和结论。
## 要做
读 `docs/lexorder/review/SECURITY-REVIEW-1.md` 第 5 节 SEC-01 及收尾提到的“金额格式化预算候选”。在证据合订/导出模块内修复：对重复引用去重或设置输出总量预算（页数/字节），超出时返回清楚的中文错误，不加确认弹窗或门禁。金额格式化候选若核实成立一并修，不成立在报告说明。只改证据/导出模块内的非共享文件；不跑测试，可新增测试文件（只写不跑）。
## 交付
修复提交 + 在 SECURITY-REVIEW-1.md 末尾追加“修复记录”一节（新增段落即可）。需要共享文件改动写进 `docs/lexorder/integration/INTEGRATION-FIXSEC01.md`。
