# LW-INT11 · 修复 PC 类型检查发现的真实类型错误

你是目前唯一可改共享文件的集成对话。仓库 zaenzhang/Lexorder-lw，直接在 main 提交推送，不建分支，不跑测试。

背景：在 Zhang 电脑上对 f376951 跑三端类型检查，因 pnpm-lock.yaml 中 `xlsx@https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` 缺 integrity 导致依赖未装全，大量 TS2307（ai、zod、@lexorder/mail-mcp）是环境问题，**不要为它们改代码**。以下是与依赖无关、需要修的真实错误：

1. `apps/server/src/lexorder/mail/destinations.ts` 约 249–254 行：`account` 类型为 unknown。
2. `apps/desktop/src/lexorder/model-mirrors.ts(30,48)`：`mirror` 可选，但 `ModelSourceSettings` 要求必填。
3. 新增测试文件的严格模式错误（只改测试文件本身的类型写法，不改被测代码，不运行）：
   - `apps/server/src/lexorder/deadlines/contentb.test.ts`
   - `apps/server/src/lexorder/deadlines/service-tests-b`（*.test.ts）
   - `apps/server/src/lexorder/engine/binding.tests-b`（*.test.ts）
   - `apps/server/src/lexorder/engine/status-config.tests-b`（*.test.ts）
   - `apps/server/src/lexorder/notify/index.test.ts`：fetch mock 缺 `preconnect`
   - `apps/server/src/lexorder/oa/transport.tests-b`（*.test.ts）：setTimeout 类型
4. 检查 `apps/desktop` 的 `typecheck:electron` 脚本里 `pnpm --dir ../server exec tsc` 在 Windows 上找不到 tsc 的问题；若脚本可改为更稳妥的调用（例如 `pnpm --filter legalwork-server exec tsc` 或 node 直接调用 typescript/bin/tsc），就修。

每项修完立刻提交推送 main，并在 `docs/lexorder/integration/INT4-REPORT.md` 追加一行。只读需要的文件片段。完成后回复「【Codex 完成】LW-INT11」，列出提交 SHA。
