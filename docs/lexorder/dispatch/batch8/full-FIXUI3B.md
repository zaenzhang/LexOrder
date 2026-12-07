# LW-FIX-UI3B · 修 UI-REVIEW-3 问题（邮箱、微信、核引、WPS、仲裁、多法域）

## 通用规则（必读）
- 仓库 zaenzhang/Lexorder-lw，直接在 `main` 上提交推送；不建分支、不开 PR。
- 先读 `AGENTS.md`、`docs/lexorder/registration-points.md`。
- **只新增文件**。不得修改共享文件：`apps/server/src/routes/lexorder.ts`、`lexorder-tools.ts`、project-home、settings、i18n zh/en/de、`main.mjs`、`electron-builder.lexorder.yml`、`registration-points.md`、`docs/lexorder/integration/INT4-REPORT.md`，以及 `docs/user-guide-zh/` 与 `lexorder-help/references/` 的已有文件。需要改共享文件的，写进 `docs/lexorder/integration/INTEGRATION-<ID>.md` 交给集成对话「执行LW INT4」。
- 防长度上限：只读需要的文件片段，不取整个仓库快照；对话里不贴大段内容；每完成一个小节就提交推送一次，并在自己的报告文件末尾追加进度行；中断后接替者从报告最后一行继续。
- 不设任何门禁、确认弹窗或白名单；不上传真实案件材料（只用合成数据）。
- 完成后回复以「【Codex 完成】<ID>」开头，列出提交 SHA 和结论。
## 要做
修 `docs/lexorder/review/UI-REVIEW-3.md` 中这些编号：AM-01～AM-05、CW-01、WPS-01、WPS-02、ARB-01、ARB-02、MJ-01、MJ-02。只改各业务目录（mail/、wechat/、cite-check/、wps-addin/、arbitration/、matter/ 等）内的文件；涉及 `components/ui`（如 dialog.tsx、switch.tsx / SH-01）、`legalwork-server.ts`、i18n 等共享文件的部分写进 `docs/lexorder/integration/INTEGRATION-FIXUI3B.md`。保持业务流程不变。不跑测试。
## 交付
每修完一组提交推送一次；新增 `docs/lexorder/review/FIXUI3B-REPORT.md` 逐条记录改法与提交 SHA。
