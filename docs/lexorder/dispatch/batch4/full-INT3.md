# LW-INT3 集成第三轮：接完剩下的包 + 修审查 B2-06/B2-08（长任务）
上一轮集成对话 LW-INT2 只接了 P3R、P7A、P7BR、P7BO（提交 d7a2442、3a93345、f4e0f39、9b9f02b）就中断了，没写报告。你接着做，共享文件只有你能改。
## 要接的（docs/lexorder/integration/ 下各自的 INTEGRATION 文档）
- 第二批剩下的：P8、P9AM、P9AN、P11ARB、P11MJ
- 第三批：P10W、P10S、P10B、P9BW、P9BO、P9BI
- 先快速核对 INT2 已接的 4 个包是否完整（路由、工具、入口、i18n 三语、registration-points.md），缺的补上。
## 同时修（审查报告 docs/lexorder/review/CODE-REVIEW-B2.md）
- B2-06：仲裁和多法域的 legal-context 输入、存储、接线统一成一套：一个 schema、一个 writer（legal-context-store.ts 保存并比较 forumDetails），P11ARB 与 P11MJ 的 PUT legal-context 不要各自整段替换。按报告给的路径修。
- B2-08：数据去向 destinations.ts 并入邮箱（P9AM）、群机器人推送（P9AN）、自建应用（P9BI）、OA（P9BO）的条目。
## 做法
1. 每接完一个包提交一次（主题：Wire LW-<编号> into the app），先 pull 再 push；用 GitHub 插件提交时，每次提交前重新读取目标文件最新内容再改，绝不能用旧内容覆盖别人刚提交的改动（其它对话本轮在改各自模块文件）。
2. i18n 三份（zh、en、de）都加；registration-points.md 每个包补登记。
3. 只做类型检查（app、server、desktop），不跑测试。环境装不了依赖就写清没跑，不要假装通过。
4. 交付 docs/lexorder/integration/INT3-REPORT.md：每个包接了哪些点、没接的及原因、类型检查结果、发现的问题。
回复第一行「【Codex 完成】LW-INT3 <最后提交 sha>」。整个任务做完再回复；如果中途必须停，先把已完成部分写进报告并提交，再回复说明停在哪。
规则：不建分支、不开 PR；不加门禁、确认弹窗、白名单；界面中文，沿用 components/ui 和 --lw-* 变量。
