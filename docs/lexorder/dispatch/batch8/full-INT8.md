# LW-INT8 · 验收集成续做（接替已完成的 LW-INT7）

你是目前**唯一**可改共享文件的集成/验收对话。仓库 zaenzhang/Lexorder-lw，直接在 main 提交推送，不建分支。先读 `docs/lexorder/dispatch/batch6/full-INT4.md`（约束）和 `docs/lexorder/integration/INT4-REPORT.md` 最后几行。

## 本对话只做以下 4 项
1. B5-01（P1）：`docs/lexorder/review/CODE-REVIEW-B5.md` 第 5 节——引擎去重投影把设置界面的已安装连接器也移除了，恢复其配置入口。
2. B5-02（P2）：同报告——长业务调用与状态读取共用单案队列导致状态读取超时、忙碌被显示为失败；按报告建议修。
3. DOCS2：按 `INTEGRATION-DOCS2.md` 接入站点导航和帮助转接。
4. UIREVIEW2：按 `INTEGRATION-UIREVIEW2.md` 接入共享 UI 跟进项。

**硬规则：每完成一项立刻提交推送 main，并在 INT4-REPORT.md 追加一行，再做下一项。** 只读需要的文件片段，不取整个仓库快照，对话里不贴大段内容。不跑测试（开发期只做类型检查；无法运行时写出 PC 上的命令）。

剩余项（INTEGRATION-DOCS3、INTEGRATION-BRAND、INTEGRATION-UIREVIEW-3、三端类型检查）由下一个集成对话做。完成后回复「【Codex 完成】LW-INT8」，列出提交 SHA。
