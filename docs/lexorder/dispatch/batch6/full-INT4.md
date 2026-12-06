# LW-INT4 · 验收、合并、审查与测试（接替 LW-INT3）

你是 Lexorder-lw 的**唯一集成/验收者**。仓库 zaenzhang/Lexorder-lw，直接在 `main` 上提交并推送（不建分支、不开 PR）。LW-INT3 因对话长度上限中断，你接着做。

## 先读
1. `AGENTS.md`、`docs/lexorder/registration-points.md`
2. `docs/lexorder/integration/INT3-REPORT.md`（已完成：INT2 复核、P8、P9AM、P9AN、P11ARB、P11MJ）
3. `docs/lexorder/review/CODE-REVIEW-B3.md`、`CODE-REVIEW-B4.md`、`UI-REVIEW-2.md`、`VERIFY-DL.md`、`VERIFY-CT.md`、`UPSTREAM-SCAN.md`

## 要做（按顺序，每完成一项单独提交并推送 main）
1. **接入剩余包**：按各自 `docs/lexorder/integration/INTEGRATION-<ID>.md` 接线：P10W、P10S、P10B、P9BW、P9BO、P9BI、CONTENTB（含 `cn-rules-contentb.json` 接入 deadlines/service.ts）、STATUTES、DOCS2（站点导航/帮助转接）、FIXB2、FIXB3E、FIXB3O、UIREVIEW2。已接过的跳过，只核对。
2. **修审查问题**：CODE-REVIEW-B4 的 B4-01（P1，text/calendar、application/ics 附件转码却标 original）和 B4-02（P2，第 01、19 章、FAQ 及帮助副本的保存状态说明过期）；CODE-REVIEW-B3 中仍未关闭的 P1。
3. **审查**：对本轮所有接线提交做一次只读自审（路由、工具注册、三语 i18n 键齐全、registration-points 登记）。
4. **测试**：执行三端类型检查（app / server / desktop）；再运行与本轮改动相关的测试文件（只跑相关的，不跑全量）。若你的环境无法安装依赖或运行，写清楚失败原因，并在报告里列出需要在 PC 上执行的精确命令。
5. **报告**：新建 `docs/lexorder/integration/INT4-REPORT.md`，表格列：包/事项 · 已接入与结果 · 未接入/原因 · 类型检查 · 测试。

## 防止再次撞长度上限
- 不粘贴大段文件内容到对话里；每完成一项，先在 INT4-REPORT.md 追加一行进度并推送，再做下一项。
- 若中断，接替者从 INT4-REPORT.md 最后一行继续。

## 约束
- 不建分支/worktree；不设任何门禁、确认弹窗或白名单；不上传任何真实案件材料。
- 完成后回复以「【Codex 完成】LW-INT4」开头，列出提交 SHA、类型检查与测试结果、剩余问题。
