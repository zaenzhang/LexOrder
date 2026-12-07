# LW-UIREVIEW-3 · 新接入界面审查（只读）

## 通用规则（必读）
- 仓库 zaenzhang/Lexorder-lw，直接在 `main` 上提交推送；不建分支、不开 PR。
- 先读 `AGENTS.md`、`docs/lexorder/registration-points.md`。
- **只新增文件**。不得修改共享文件：`apps/server/src/routes/lexorder.ts`、`lexorder-tools.ts`、project-home、settings、i18n zh/en/de、`main.mjs`、`electron-builder.lexorder.yml`、`registration-points.md`、`docs/lexorder/integration/INT4-REPORT.md`，以及 `docs/user-guide-zh/` 与 `lexorder-help/references/` 的已有文件。需要改共享文件的，写进 `docs/lexorder/integration/INTEGRATION-<ID>.md` 交给集成对话「执行LW INT4」。
- 防长度上限：只读需要的文件片段，不取整个仓库快照；对话里不贴大段内容；每完成一个小节就提交推送一次，并在自己的报告文件末尾追加进度行；中断后接替者从报告最后一行继续。
- 不设任何门禁、确认弹窗或白名单；不上传真实案件材料（只用合成数据）。
- 完成后回复以「【Codex 完成】<ID>」开头，列出提交 SHA 和结论。

## 范围
本轮新接入的界面：核引工作屏（P10W）、引擎状态面板（P10B）、WPS 加载项（P9BW）、OA 同步（P9BO）、企业应用（P9BI）、收费/账单（P8）、邮箱/微信（P9AM）、通知（P9AN）、仲裁机构（P11ARB）、多法域（P11MJ）相关组件。
## 标准
对照 `docs/lexorder/review/UI-REVIEW-2.md` 的标准与上游 legalwork 组件规范：是否复用 components/ui（Select、DropdownMenu、Dialog 等）而非原生控件，是否使用 --lw-* token 与动效 token，空/加载/错误三态，中文文案是否自然、无英文残留，键盘可达与 aria。
## 交付
新增 `docs/lexorder/review/UI-REVIEW-3.md`：按页面列问题（文件:行、现象、建议改法、严重度）。只写报告，不改代码。
