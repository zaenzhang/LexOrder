# LW-INT5 · 验收集成续做（接替撞长度上限的 LW-INT4）

先读 `docs/lexorder/dispatch/batch6/full-INT4.md`（完整范围和约束不变）与 `docs/lexorder/integration/INT4-REPORT.md`（已完成：P10W 6dfdef7、P10S 6870d02、P10B 165de92）。

LW-INT4 在本地做完但**没推送**就撞了上限，这些成果已丢失，需要重做：P9BW/P9BO/P9BI 接线、上游扫描指出的日历草稿接口缺失修复、23 个相关测试。

## 本对话只做以下 4 项（防止再撞上限）
1. P9BW 接线
2. P9BO 接线
3. P9BI 接线
4. 日历草稿接口缺失修复 + B4-01（日历 MIME 附件误标 original）

**硬规则：每完成一项，立刻提交推送 main，并在 INT4-REPORT.md 追加一行（含该项相关测试结果），然后再做下一项。不得攒多项一起推送。** 对话里不粘贴大段文件内容。

4 项都推送后回复「【Codex 完成】LW-INT5」，列出提交 SHA、相关测试结果。剩余项（CONTENTB、STATUTES、DOCS2、FIXB2、FIXB3E、FIXB3O、UIREVIEW2、B4-02、三端类型检查）由下一个对话接着做。
