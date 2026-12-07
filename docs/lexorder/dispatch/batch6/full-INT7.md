# LW-INT7 · 验收集成续做（接替撞长度上限的「执行LW INT4」）

先读 `docs/lexorder/dispatch/batch6/full-INT4.md`（完整范围和约束不变）与 `docs/lexorder/integration/INT4-REPORT.md`。已完成：P10W、P10S、P10B、P9BW、P9BO、P9BI、日历草稿+B4-01、CONTENTB（05b3ac6）、STATUTES（45d7fc6）。

## 本对话只做以下 4 项
1. FIXB2：按 `INTEGRATION-FIXB2.md` 接线
2. FIXB3E：按 `INTEGRATION-FIXB3E.md` 接线
3. FIXB3O：按 `INTEGRATION-FIXB3O.md` 接线
4. B4-02：同步第 01、19 章、FAQ 及对应 `lexorder-help/references/` 副本里过期的“完整保存未接通”说明（见 CODE-REVIEW-B4）

**硬规则：每完成一项立刻提交推送 main，并在 INT4-REPORT.md 追加一行，再做下一项。** 只读需要的文件片段，不取整个仓库快照，对话里不贴大段内容。不建分支。不跑测试（开发期只做类型检查；无法运行时写明给 PC 的命令）。

剩余项（DOCS2、UIREVIEW2、batch7 各 INTEGRATION-*.md、三端类型检查）由下一个对话接着做。完成后回复「【Codex 完成】LW-INT7」，列出提交 SHA。
