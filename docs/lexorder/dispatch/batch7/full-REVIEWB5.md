# LW-REVIEW-B5 · 第五轮代码审查（只读）

## 通用规则（必读）
- 仓库 zaenzhang/Lexorder-lw，直接在 `main` 上提交推送；不建分支、不开 PR。
- 先读 `AGENTS.md`、`docs/lexorder/registration-points.md`。
- **只新增文件**。不得修改共享文件：`apps/server/src/routes/lexorder.ts`、`lexorder-tools.ts`、project-home、settings、i18n zh/en/de、`main.mjs`、`electron-builder.lexorder.yml`、`registration-points.md`、`docs/lexorder/integration/INT4-REPORT.md`，以及 `docs/user-guide-zh/` 与 `lexorder-help/references/` 的已有文件。需要改共享文件的，写进 `docs/lexorder/integration/INTEGRATION-<ID>.md` 交给集成对话「执行LW INT4」。
- 防长度上限：只读需要的文件片段，不取整个仓库快照；对话里不贴大段内容；每完成一个小节就提交推送一次，并在自己的报告文件末尾追加进度行；中断后接替者从报告最后一行继续。
- 不设任何门禁、确认弹窗或白名单；不上传真实案件材料（只用合成数据）。
- 完成后回复以「【Codex 完成】<ID>」开头，列出提交 SHA 和结论。

## 范围
审查 main 上 `c686b91..HEAD` 的所有集成与修复提交：P10W(6dfdef7)、P10S(6870d02)、P10B(165de92)、P9BW(7c1828d)、P9BO(34b75f2)、P9BI(e639482)、日历草稿+B4-01(46c32ca)、CONTENTB(05b3ac6)、STATUTES(45d7fc6)，以及审查期间新到的集成提交。
## 关注
正确性 bug、路由与工具注册遗漏、三语词条缺失、并发/文件锁、错误被吞、跨案件数据串用、长请求超时、与 INTEGRATION-*.md 约定不符之处。复核 CODE-REVIEW-B4 的 B4-01 是否真正关闭。
## 交付
新增 `docs/lexorder/review/CODE-REVIEW-B5.md`：按 P0/P1/P2 分级，每条给文件:行（固定到提交 SHA）、问题、建议修法、归属（哪个包/提交）。只写报告，不改代码。
