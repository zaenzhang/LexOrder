# LW-ACCEPT-LOCAL · 本机按大计划核对业务完成度并走流程留证据

执行环境：Zhang 电脑本机 `D:\Projects\Lexorder-lw`（Codex 本地，此计算机）。

## 规则
- 不建分支、不建 worktree，就在当前 `main` 上工作。先 `git fetch origin main && git merge --ff-only origin/main`。工作区里如有别人未提交的改动，不要丢弃。
- **不跑全量测试**（需 Zhang 另行批准）；可以跑类型检查。
- **不改业务代码**。发现没做完或有 bug，只记录为缺口，不修。
- 只用合成或演示数据：`D:\Projects\Lexorder-demo-cases\` 下的虚构案件可以用；**不得使用任何真实案件材料**。
- 用开发模式启动应用（不打包、不出安装包）。启动方法见 `docs/lexorder/first-trial-guide.md`、`docs/lexorder/isolation.md`；已知要点：vite 端口 5184，然后跑桌面 dev 命令；设置了 LEGALWORK_ELECTRON_SKIP_SHARED_PREPARE=1 时要先执行 `pnpm --filter @legalwork/actaport-mcp build`，否则窗口不会出现。
- 依赖安装若因 `pnpm-lock.yaml` 中 xlsx-0.20.3 缺 integrity 失败：停下来在对话里说明，等 Zhang 处理，不要自己改锁文件。

## 要做
1. **对照大计划逐项核对**：读 `docs/lexorder/plan/PHASE-PLAN-v3.md`（分阶段详细实施计划 v3），把每个阶段（0A、0B、1、1B、2、3、4、5、6、7A、7B、8、9A、9B、10、11）的任务清单和验收项列成表，对照代码与 `docs/lexorder/registration-points.md`、`docs/lexorder/integration/INT4-REPORT.md`、`docs/lexorder/review/*` 判定：已完成 / 部分完成 / 未完成 / 计划内明确延后，每条给出代码位置或提交作为依据。
2. **走一遍流程留证据**：在开发模式下打开应用，用虚构案件按律师日常顺序实际操作，至少覆盖：新建案件与法域设置、法条查引、期限计算（含节假日调休）、证据目录与合订本、大事记、文书模板生成、审阅库/核引工作屏、短信与台账、收费与账单、邮箱/微信导入、通知、OA/企业应用设置页、WPS 加载项入口、引擎状态面板、中文帮助。每一步截图。外部真实服务（真实邮箱、企业微信、OA 等）不要真连，只截设置页和空状态并注明。
3. **写证据文档**：新建 `docs/lexorder/acceptance/ACCEPTANCE-20261207.md`（中文），结构：
   - 总结论（完成度一句话 + 数字）
   - 阶段核对表（第 1 步的表）
   - 流程走查：每一步一小节，写做了什么、看到什么、是否符合计划验收项，并插入截图 `![说明](img/xx-名称.png)`
   - 缺口清单：按严重度排序，每条给出现象、截图、对应计划条目
   截图放 `docs/lexorder/acceptance/img/`，PNG，文件名带两位序号。截图里不能出现真实客户信息。
4. 文档和截图提交到 main 并推送（提交信息：`docs(lexorder): local acceptance walkthrough with evidence`）。只提交 `docs/lexorder/acceptance/` 下的文件。

完成后在对话里回复「【Codex 完成】LW-ACCEPT-LOCAL」，给出提交 SHA、完成度数字和前 5 个最重要的缺口。
