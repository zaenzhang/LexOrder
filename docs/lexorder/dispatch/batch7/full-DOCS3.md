# LW-DOCS-3 · 中文手册补新功能章节

## 通用规则（必读）
- 仓库 zaenzhang/Lexorder-lw，直接在 `main` 上提交推送；不建分支、不开 PR。
- 先读 `AGENTS.md`、`docs/lexorder/registration-points.md`。
- **只新增文件**。不得修改共享文件：`apps/server/src/routes/lexorder.ts`、`lexorder-tools.ts`、project-home、settings、i18n zh/en/de、`main.mjs`、`electron-builder.lexorder.yml`、`registration-points.md`、`docs/lexorder/integration/INT4-REPORT.md`，以及 `docs/user-guide-zh/` 与 `lexorder-help/references/` 的已有文件。需要改共享文件的，写进 `docs/lexorder/integration/INTEGRATION-<ID>.md` 交给集成对话「执行LW INT4」。
- 防长度上限：只读需要的文件片段，不取整个仓库快照；对话里不贴大段内容；每完成一个小节就提交推送一次，并在自己的报告文件末尾追加进度行；中断后接替者从报告最后一行继续。
- 不设任何门禁、确认弹窗或白名单；不上传真实案件材料（只用合成数据）。
- 完成后回复以「【Codex 完成】<ID>」开头，列出提交 SHA 和结论。

## 范围
为已接入但手册缺章节的功能写中文用户手册新章节：核引工作屏、引擎状态、WPS 加载项、OA 同步、企业应用（企业微信/钉钉/飞书等）、收费与账单、邮箱与微信、群通知、仲裁机构、多法域。先对照 `docs/user-guide-zh/` 现有目录确认哪些确实缺。
## 要求
- 每章新建文件 `docs/user-guide-zh/<序号>-<名>.md`（序号接现有最大号往后排），并在 `lexorder-help/references/` 新建同名副本（内容逐字一致）。不改已有章节。
- 写法照现有章节：面向律师，步骤式，说明入口在哪、能做什么、数据存在哪、常见问题。按代码真实行为写，不夸大；未接通的功能写明"尚未开放"。
- 导航、目录、帮助索引的修改写进 `docs/lexorder/integration/INTEGRATION-DOCS3.md`。
## 交付
新章节 + 副本 + INTEGRATION-DOCS3.md + `docs/lexorder/review/DOCS3-REPORT.md`。
