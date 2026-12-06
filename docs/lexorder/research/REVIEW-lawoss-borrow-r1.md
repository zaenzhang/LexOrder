# 审查任务：lawoss 借鉴方案（第 1 轮）

你是之前做「中国大陆本地化缺口分析」的审查 agent。这一轮还是**只读审查**：不改代码，不建分支，不跑测试。张要求你用 GPT-6.2 Astra Ultra 来审。

## 背景

我们的仓库是 D:\Projects\Lexorder-lw，在 eigenweltlabs/legalwork 上面做中国大陆本地化，`main` 是我们的开发线，`upstream` 分支保持上游原样。

另有一个项目 Omni-Legal-Products/lawoss，走的是同一条路，做的是斯洛伐克和捷克的本地化，基于 legalwork，MIT 许可。Claude 读了它，写了两份报告。张的态度是：**插件库这个做法可以采纳，但我们要更进一步**。我们的插件核心是 Rust 引擎（老仓库的 `lexorder mcp`），不是只写说明的技能。

许可证不用考虑，张明确说过不在乎。

## 要读的材料

先执行 `git fetch origin main`，**不要 pull，也不要切分支**。下面 1、2 两份文件从 origin/main 读取，命令是 `git show origin/main:<路径>`。

1. Claude 的借鉴清单：`docs/lexorder/research/lawoss-borrow-list-20261206.md`
2. Claude 的综合复核（对照我们自己和国内参考项目）：`docs/lexorder/research/lawoss-review-cn-20261206.md`
3. 我们的阶段计划 v2：本机 `.planning/plan/LEXORDER-LW-PHASE-PLAN-20261205.md`
4. 你上次的缺口分析：本机 `.planning/analysis/CN-LOCALIZATION-GAPS-ASTRA.md`
5. 原始仓库，用来核对报告里的说法：
   - lawoss：https://github.com/Omni-Legal-Products/lawoss （dev 分支；重点看 AGENTS.md、PATCHES.md、docs/upstream-sync-checklist.md、docs/marketplace.md、docs/lawoss-ai-oznacovanie-obsahu.md、lawoss/okf/、lawoss/user-guide/、apps/app/src/lawoss/、apps/server/src/lawoss/）
   - 插件仓库：https://github.com/Omni-Legal-Products/lawoss-marketplace （重点看 plugins/slovlex 的 .mcp.json、scripts/run.mjs、runtime/provenance.json）
   - 老仓库 Rust 引擎：zaenzhang/LexOrder 的 `lexorder/electron-main` 分支（本机 D:\Projects\Lexorder-Goose-Desktop）：`crates/lexorder-mcp`、`crates/lexorder-vault`、`lexorder/plugins/lexorder-casework`、`lexorder/jurisdictions/cn-mainland`
   - 国内参考：sunyifeisb-art/legalwork（skills/court-sms、evidence-catalog、chinese_law_verifier），wesky820/rmfy-case-reader（citations.js）
   - 上游现状：本仓库 `upstream` 分支和当前 `main`（阶段 0A、0B、1、1B 已经完成，提交到 95e3d18，台账在 docs/lexorder/registration-points.md）

## 请重点审这几件事

1. **Rust 引擎能不能作为 legalwork 插件接入。** 复核报告说，计划 §15.2 认为“不能靠装插件接入，要由 fork 代码注册”，这个判断可能不对。lawoss 的写法是 `"command":"node","args":["scripts/run.mjs","mcp"],"cwd":"."`，不带变量，上游 `plugin-imports.ts:396` 还会注入 `CLAUDE_PLUGIN_ROOT`。请对照上游代码核实：
   - 这种写法在 portable 导入、cloud 插件、marketplace 三条安装路径上分别能不能通过？
   - legalwork 运行环境里有没有可用的 node？
   - 能不能直接启动按平台区分的 exe？
   - 技能名会被加上哈希前缀，这有什么影响？
   - 一个引擎怎么对应多个工作区（多个案件）？
2. **案件存储是不是有两套。** 阶段 1 已经实现了 `.legalwork/lexorder/` 下的案件信息存储，引擎的 vault 用的是 `.lexorder/case.json`。复核报告建议以 vault 为准。请看已经提交的阶段 1 代码，判断：
   - 现在改还来得及吗？
   - 应该怎么统一？
   - 还是有更好的办法？
3. **引擎里的门槛。** `lexorder-casework` 和 `lexorder-mcp` 的 README 里还写着服务商白名单、未知厂商阻断、所在地声明、HUMAN_ACTION_REQUIRED 等限制，张 12-04 要求全部删除。请到代码里查清楚：哪些还在，在哪些文件，接入前必须改哪些。
4. **借鉴清单里的每一条**（合并上游的做法、插件库、案件文件夹和记忆、今日页、AI 生成内容标识 GB 45438-2025、手册、安装包、功能开关），请判断：
   - 事实对不对；
   - 对我们值不值得做；
   - 放进哪个阶段；
   - 有没有漏掉更值得学的东西。
5. **复核报告最后“建议修改计划的地方”那 6 处，** 逐条给出：同意、修改或反对，并说明理由。
6. 如果你认为我们“更进一步”的方向（引擎插件 + vault + 固定出处 + 人审）里有**过度设计、会拖慢进度的地方**，请直接指出来。

## 输出

在 `.planning/analysis/REVIEW-LAWOSS-BORROW-ASTRA-20261206.md` 写一份中文报告：

- 先写一页结论；
- 然后按上面 6 点逐条写，每条都要带出处（仓库、文件、行号）；
- 最后一节写“必须改的计划条目”，每条一行。

报告要写得直白，不要堆术语。写完后在对话里回复，开头写「【Codex 完成】REVIEW-LAWOSS」，再附 5 行以内的摘要。
