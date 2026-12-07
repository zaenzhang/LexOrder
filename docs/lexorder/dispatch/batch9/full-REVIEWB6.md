# LW-REVIEW-B6 · 第六轮代码审查（只读）

## 通用规则（必读）
- 仓库 zaenzhang/Lexorder-lw，直接在 `main` 上提交推送；不建分支、不开 PR。
- 先读 `AGENTS.md`、`docs/lexorder/registration-points.md`。
- **只新增文件**。不得修改共享文件：`apps/server/src/routes/lexorder.ts`、`lexorder-tools.ts`、project-home、settings、i18n zh/en/de、`main.mjs`、`electron-builder.lexorder.yml`、`registration-points.md`、`docs/lexorder/integration/INT4-REPORT.md`，以及 `docs/user-guide-zh/` 与 `lexorder-help/references/` 的已有文件。需要改共享文件的，写进 `docs/lexorder/integration/INTEGRATION-<ID>.md` 交给集成对话「执行LW INT4」。
- 防长度上限：只读需要的文件片段，不取整个仓库快照；对话里不贴大段内容；每完成一个小节就提交推送一次，并在自己的报告文件末尾追加进度行；中断后接替者从报告最后一行继续。
- 不设任何门禁、确认弹窗或白名单；不上传真实案件材料（只用合成数据）。
- 完成后回复以「【Codex 完成】<ID>」开头，列出提交 SHA 和结论。
## 范围
审查 main 上 `4b978b9..HEAD` 的修复与集成提交：B5-01(bbf6df1)、B5-02(32ad7e8)、DOCS2(480b428)、UIREVIEW2(f274a8c)、FIX-SEC01(deda2fb、22a4e5a)、FIX-UI3A、FIX-UI3B 各提交，以及审查期间新到的 INT9 / BRAND-A 提交。
## 关注
修复是否真正关闭原问题（对照 CODE-REVIEW-B5、SECURITY-REVIEW-1、UI-REVIEW-3 的编号），是否引入回归、状态残留、跨案件串用、错误被吞、三语词条缺失；BRAND-A 是否误改了内部标识或上游版权。
## 交付
新增 `docs/lexorder/review/CODE-REVIEW-B6.md`：逐条“原编号 → 已关闭/未关闭/部分关闭”，新问题按 P0/P1/P2 分级（文件:行固定 SHA）。只写报告，不改代码。
