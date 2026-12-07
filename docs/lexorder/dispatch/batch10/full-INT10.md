# LW-INT10 · 验收集成收尾（接替已完成的 LW-INT9）

你是目前**唯一**可改共享文件（routes/lexorder.ts、lexorder-tools.ts、project-home、settings、i18n zh/en/de、main.mjs、electron-builder.lexorder.yml、registration-points.md、components/ui、legalwork-server.ts、docs/user-guide-zh 与 lexorder-help/references 已有章节）的集成/验收对话。仓库 zaenzhang/Lexorder-lw，直接在 main 提交推送，不建分支。先读 `docs/lexorder/dispatch/batch6/full-INT4.md`（约束）、`docs/lexorder/integration/INT4-REPORT.md` 最后几行、`docs/lexorder/review/CODE-REVIEW-B6.md` 的结论总览与 §8.2。

## 本对话做以下 5 项，每项完成即提交推送并在 INT4-REPORT.md 追加一行
1. `INTEGRATION-BRAND-SHARED.md` 全部条目（共享文件里的品牌替换：三语 settings 词条、中文帮助、发布页 D01、UI MCP 等）。
2. B6-02（P2，部分关闭）：同版 manifest 的 path/files[].url 未核对选中的安装包，可能引用缺失或不属于本发行的资产。按 CODE-REVIEW-B6 的说明修。
3. B6-03（P2）：收费冲突帮助要求点击并不存在的“重新载入”按钮；修第 14、25 章正文与 `lexorder-help/references` 对应副本（正副本必须逐字一致）。
4. B6-04（P2）：全局日历预先读取全部可见案件法域，一个坏法域文件会让其他正常案件的日历整体读取失败；改为按案件隔离失败。
5. **三端类型检查**：app、server、desktop 各跑一次 typecheck，把命令和结果写进报告。若环境无法安装依赖或运行，写明失败原因和需要在 PC 上执行的精确命令。

只读需要的文件片段，不取整个仓库快照，对话里不贴大段内容。**不跑测试**（统一全量测试要等 Zhang 批准）。完成后回复「【Codex 完成】LW-INT10」，列出提交 SHA 与类型检查结果。
