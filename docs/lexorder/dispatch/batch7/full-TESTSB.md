# LW-TESTS-B · 补测试：核引工作屏、引擎、WPS、OA、企业应用、期限

## 通用规则（必读）
- 仓库 zaenzhang/Lexorder-lw，直接在 `main` 上提交推送；不建分支、不开 PR。
- 先读 `AGENTS.md`、`docs/lexorder/registration-points.md`。
- **只新增文件**。不得修改共享文件：`apps/server/src/routes/lexorder.ts`、`lexorder-tools.ts`、project-home、settings、i18n zh/en/de、`main.mjs`、`electron-builder.lexorder.yml`、`registration-points.md`、`docs/lexorder/integration/INT4-REPORT.md`，以及 `docs/user-guide-zh/` 与 `lexorder-help/references/` 的已有文件。需要改共享文件的，写进 `docs/lexorder/integration/INTEGRATION-<ID>.md` 交给集成对话「执行LW INT4」。
- 防长度上限：只读需要的文件片段，不取整个仓库快照；对话里不贴大段内容；每完成一个小节就提交推送一次，并在自己的报告文件末尾追加进度行；中断后接替者从报告最后一行继续。
- 不设任何门禁、确认弹窗或白名单；不上传真实案件材料（只用合成数据）。
- 完成后回复以「【Codex 完成】<ID>」开头，列出提交 SHA 和结论。

## 范围
P10W 核引工作屏、P10B 引擎运行与案件生命周期、P9BW WPS、P9BO OA 同步、P9BI 企业应用、期限计算（cn-rules + CONTENTB 增量、2027 节假日调休）、STATUTES 部分废止原款号映射。
## 要做
1. 先盘点已有测试（例如 contentb.test.ts、statutes.test.ts），列出未覆盖的关键路径。
2. 只新增测试文件，覆盖正常/边界/错误/取消/超时/跨案件隔离；期限部分要覆盖跨年、调休、节假日顺延、到达日/届满日边界。用合成数据。
3. **不要运行任何测试**（开发期只写不跑；测试在最后统一由 Zhang 批准后执行）。只做静态核对：导入路径、类型、断言与被测代码一致。发现被测代码 bug 不改源码，写进报告。
## 交付
新增测试文件 + `docs/lexorder/review/TESTS-B-REPORT.md`。
