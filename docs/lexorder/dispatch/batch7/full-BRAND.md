# LW-BRAND · 品牌残留盘点（只读 + 方案）

## 通用规则（必读）
- 仓库 zaenzhang/Lexorder-lw，直接在 `main` 上提交推送；不建分支、不开 PR。
- 先读 `AGENTS.md`、`docs/lexorder/registration-points.md`。
- **只新增文件**。不得修改共享文件：`apps/server/src/routes/lexorder.ts`、`lexorder-tools.ts`、project-home、settings、i18n zh/en/de、`main.mjs`、`electron-builder.lexorder.yml`、`registration-points.md`、`docs/lexorder/integration/INT4-REPORT.md`，以及 `docs/user-guide-zh/` 与 `lexorder-help/references/` 的已有文件。需要改共享文件的，写进 `docs/lexorder/integration/INTEGRATION-<ID>.md` 交给集成对话「执行LW INT4」。
- 防长度上限：只读需要的文件片段，不取整个仓库快照；对话里不贴大段内容；每完成一个小节就提交推送一次，并在自己的报告文件末尾追加进度行；中断后接替者从报告最后一行继续。
- 不设任何门禁、确认弹窗或白名单；不上传真实案件材料（只用合成数据）。
- 完成后回复以「【Codex 完成】<ID>」开头，列出提交 SHA 和结论。

## 范围
全仓搜索 legalwork / Eigenwelt / eigenweltlabs / com.eigenweltlabs / 默认 Berlin 时区 / 上游下载地址 / 上游官网与反馈链接等残留，区分：(a) 用户可见（界面文案、窗口标题、关于页、安装包元数据、更新源、帮助链接）；(b) 内部标识（包名、代码标识符，保留以减少与上游的合并冲突）；(c) 上游许可/版权声明（必须保留）。
## 交付
新增 `docs/lexorder/review/BRAND-RESIDUE.md`（清单：文件:行、类别、建议）以及 `docs/lexorder/integration/INTEGRATION-BRAND.md`（只针对 (a) 类的逐条替换方案，优先走已有 lexorder-flags / 配置覆盖而不是改上游文件）。不改代码。
