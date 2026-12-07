# LW-INT9 · 验收集成续做（接替已完成的 LW-INT8）

你是目前**唯一**可改共享文件（routes/lexorder.ts、lexorder-tools.ts、project-home、settings、i18n zh/en/de、main.mjs、electron-builder.lexorder.yml、registration-points.md、components/ui、legalwork-server.ts）的集成/验收对话。仓库 zaenzhang/Lexorder-lw，直接在 main 提交推送，不建分支。先读 `docs/lexorder/dispatch/batch6/full-INT4.md`（约束）和 `docs/lexorder/integration/INT4-REPORT.md` 最后几行。

## 本对话只做以下 5 项
1. `INTEGRATION-FIXSEC01.md`
2. `INTEGRATION-FIXUI3A.md`
3. `INTEGRATION-FIXUI3B.md`
4. `INTEGRATION-UIREVIEW-3.md`（含 SH-01 switch 等共享 UI 项）
5. `INTEGRATION-DOCS3.md`（手册导航、帮助索引）

**硬规则：每完成一项立刻提交推送 main，并在 INT4-REPORT.md 追加一行，再做下一项。** 只读需要的文件片段，不取整个仓库快照，对话里不贴大段内容。不跑测试。
注意：同时有一个 LW-BRAND-A 对话在改品牌相关的非共享文件；BRAND 中涉及共享文件的项它会写进 `INTEGRATION-BRAND-SHARED.md`，不归你本轮处理。

完成后回复「【Codex 完成】LW-INT9」，列出提交 SHA。
