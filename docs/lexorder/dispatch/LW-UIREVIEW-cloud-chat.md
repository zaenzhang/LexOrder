# 任务：Lexorder-lw 云端界面复查（ChatGPT 聊天模式，通过 GitHub 操作仓库）

仓库：github.com/zaenzhang/Lexorder-lw，分支 main（当前 dfbfcac）。请用你的 GitHub 连接/自己的云端环境拉取仓库，用相对路径读文件；不要引用任何 D: 盘路径。

## 范围（这次新进 main 的界面）
1. 证据目录 + Word 清单 + 分页 PDF 合订（apps/app/src/lexorder/evidence/*，apps/server/src/routes/lexorder.ts 相关路由）
2. LW-P2 中国期限计算（deadlines，日历导入，candidates）
3. LW-P4 文书起草 + AIGC 隐式标识（apps/app/src/lexorder/drafting/*）
4. LW-P5 / P5C 审查包、检索来源、核引、法条库（review-library-picker、statute-library-section、cite-check）
5. LW-P6 法院短信、送达、台账、案件监控（watch-settings、sms、ledger）
6. 下拉/动效统一（components/ui/select.tsx 与动效 token）
各阶段说明见 docs/lexorder/integration/INTEGRATION-*.md，登记点见 docs/lexorder/registration-points.md。

## 要做的
- 能跑就在你的云端起 app 的 vite 预览（pnpm --filter @legalwork/app exec vite；/design-system.html 等不需要后端），截图检查；跑不起来就逐文件读代码复查。
- 查：中文文案（zh.ts 是否缺键/仍是英文）、空/加载/错误状态、布局溢出、与现有 legalwork 组件和 --lw-* token 是否一致、弹层与下拉动效、可访问性（键盘、焦点、aria）、入口是否能找到。
- 小问题直接修：只改界面层，最小改动，不破坏业务流程；每类问题一个提交，主题用平实英文句子；直接 push 到 main。拉取冲突就先 merge 再 push，不要 force。
- 大问题或涉及业务逻辑/后端的，只记录不改。

## 规则
- 不跑测试（单个测试也不跑），只做类型检查（app、server）。
- 不建分支、不开 PR。
- 不加任何门禁、确认框、白名单。
- 不上传真实案件材料；示例案件是虚构的。

## 交付
在仓库写 docs/lexorder/review/UI-REVIEW-20261206.md（问题清单：位置、截图或代码行、严重度、已修/未修），push 到 main。最后在对话里回复以「【Codex 完成】LW-UIREVIEW」开头的总结，列出提交 sha。
任务要做完整，不要做一小段就停。
