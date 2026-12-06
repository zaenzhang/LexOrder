# LW-INT2 集成第二批：把 9 个 INTEGRATION 文档统一接入（长任务）
你是集成者。仓库 zaenzhang/Lexorder-lw main 上，第二批 9 个对话只新增了文件，把需要改已有文件的地方写在 docs/lexorder/integration/ 下：INTEGRATION-P3R.md、P7A、P7BR、P7BO、P8、P9AM、P9AN、P11ARB、P11MJ（P2/P4/P5/P5C/P6 之前已经接好，不用再做，但别破坏）。另有 docs/lexorder/review/UI-REVIEW-20261206.md 的未修项可以顺手看。
## 你要做的
1. 逐份读 INTEGRATION 文档，按里面给的代码把路由（apps/server/src/routes/lexorder.ts）、工具注册（apps/server/src/opencode-plugins/lexorder-tools.ts）、入口（project-home.tsx、设置页、侧栏、会话页）、i18n（apps/app/src/i18n/locales/zh.ts、en.ts、de.ts，三份都要加，zh 写中文）、apps/desktop/electron/main.mjs、打包叠加配置 apps/desktop/electron-builder.lexorder.yml、packages/types 出口、各上游一两行注册点真正接上。
2. 各包之间的交叉点统一处理：数据去向表 apps/server/src/lexorder/destinations.ts（P7A）要并入 P9AM 邮箱、P9AN 推送等条目；P9AN 推送接入 P6 的 watch/daily-check.ts；P3R 大事记和 P9AM/微信导入进证据清单的接口；P8 模板进 P4 模板目录；P11MJ 的法域放开和 P11ARB 的仲裁 forum 要一致。文档之间说法冲突时，以现有代码为准，选最小改动，写进报告。
3. 每接完一个包就提交一次（提交主题：Wire LW-<编号> into the app），push 到 main。先 git pull --rebase origin main 再 push；不能 git push 就用 GitHub 插件提交。
4. 只做类型检查（app、server，能跑 desktop 也跑），不跑任何测试。各包作者都说过「局部依赖图不完整，定向检查不能当全工程通过」，你尽量在完整工程里跑 pnpm install + typecheck；装不了依赖（例如 cdn.sheetjs.com 被挡）就在报告里写清哪一步没跑，不要假装通过。
5. 每接完一个包，把它在 docs/lexorder/registration-points.md 里的登记补上（这是唯一允许改这个文件的对话）。
6. 交付 docs/lexorder/integration/INT2-REPORT.md：每个包接了哪些点、哪些没接及原因、类型检查结果原文摘要、发现的 bug（只记录，严重的顺手修并注明）。
## 规则
- 不跑测试；不建分支、不开 PR；不加任何门禁、确认弹窗、白名单；数据外发只显示不拦。
- 界面文字中文，沿用 components/ui 和 --lw-* 变量。
- 本轮还有其它对话在往 main 新增文件（核引工作屏、样本集、OA、WPS 加载项等），它们不会改你负责的共享文件；你也不要改它们的新文件。
- 回复第一行「【Codex 完成】LW-INT2 <最后提交 sha>」，然后摘要。整个任务做完再回复，不要做一部分就停。
