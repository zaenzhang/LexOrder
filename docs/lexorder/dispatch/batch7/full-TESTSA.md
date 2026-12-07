# LW-TESTS-A · 补测试：收费、邮箱、通知、仲裁、多法域

## 通用规则（必读）
- 仓库 zaenzhang/Lexorder-lw，直接在 `main` 上提交推送；不建分支、不开 PR。
- 先读 `AGENTS.md`、`docs/lexorder/registration-points.md`。
- **只新增文件**。不得修改共享文件：`apps/server/src/routes/lexorder.ts`、`lexorder-tools.ts`、project-home、settings、i18n zh/en/de、`main.mjs`、`electron-builder.lexorder.yml`、`registration-points.md`、`docs/lexorder/integration/INT4-REPORT.md`，以及 `docs/user-guide-zh/` 与 `lexorder-help/references/` 的已有文件。需要改共享文件的，写进 `docs/lexorder/integration/INTEGRATION-<ID>.md` 交给集成对话「执行LW INT4」。
- 防长度上限：只读需要的文件片段，不取整个仓库快照；对话里不贴大段内容；每完成一个小节就提交推送一次，并在自己的报告文件末尾追加进度行；中断后接替者从报告最后一行继续。
- 不设任何门禁、确认弹窗或白名单；不上传真实案件材料（只用合成数据）。
- 完成后回复以「【Codex 完成】<ID>」开头，列出提交 SHA 和结论。

## 范围
P8 收费账单、P9AM 邮箱/微信、P9AN 通知、P11ARB 仲裁机构、P11MJ 多法域核引与法律环境保存（B2-06 统一 writer）。
## 要做
1. 先盘点这些模块已有的测试文件，列出未覆盖的关键路径。
2. 只新增测试文件（与被测文件同目录的 `*.test.ts`，沿用仓库现有测试框架与写法），覆盖：正常路径、边界、错误路径、并发写入/冲突、跨案件隔离。用合成数据。
3. **不要运行任何测试**（开发期只写不跑；测试在最后统一由 Zhang 批准后执行）。只做静态核对：导入路径、类型、断言与被测代码一致。如果发现被测代码的 bug，不改源码，写进报告。
## 交付
新增测试文件 + `docs/lexorder/review/TESTS-A-REPORT.md`（覆盖清单、以后统一运行时用的精确命令、静态核对中发现的疑似 bug）。
