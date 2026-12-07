# LW-FIX-SEC01 · 修复报告

## 范围与执行约束

- 依据 `docs/lexorder/dispatch/batch8/full-FIXSEC01.md`，直接分段提交 `main`，不建分支、不建 PR。
- 具体修复条款授权修改证据／导出模块内的非共享文件；不修改任务列出的共享路由、工具注册、设置、翻译、宿主、注册表、INT4 报告或已有用户手册。
- 仅按需读取文件片段；全部样例为合成数据。本轮不运行测试、类型检查、构建、应用或压力复现。
- `SECURITY-REVIEW-1.md` 仅按交付要求在末尾追加修复记录，保留原审查基线与结论。

## 1. SEC-01 证据合订输出预算

在 `apps/server/src/lexorder/evidence/export-budget.ts` 集中定义预算，并接入现有证据非共享模块。

| 预算 | 限额 | 拒绝时点 |
| --- | ---: | --- |
| 证据条目 | 1000 个，重复引用也计数 | 保存清单、快照读取及合订函数入口 |
| 实际输出页／映射行 | 2000 页 | 全部引用预检完成前，不创建输出 PDF、不调用 `copyPages`／`getPageIndices`、不分配逐页映射；每次图片引用计 1 页 |
| 引用材料字节 | 256 MiB，按每次引用累计 | PDF 解析和复制之前；共享同一 bytes 缓存也逐次扣预算 |
| 实际导出文件总字节 | PDF + Word + Excel + UTF-8 映射 JSON 合计 256 MiB | 序列化完成后、创建发布目录及写文件之前 |

- 保留业务合法的重复引用、独立证据 ID、顺序及连续页码，不静默去重或截断。
- 超限为中文 `ApiError(413)`，提示减少重复引用、使用适当副本或分卷导出；不增加权限门禁、确认弹窗或名单。
- Word／Excel 目录入口也检查条目、声明页数及实际 `entry.pages.length` 总和，覆盖从旧 map 再生成目录的路径。
- 超限不发布新的导出、不更新最新 map，不删除或覆盖历史产物。既有超过新预算的目录再生成将被拒绝，原磁盘产物仍可直接使用。
- 256 MiB 实际产物检查位于 `save`／`zipSync`／JSON 序列化之后；这是发布总量限制，不是整个进程或 PDF 解析器的内存硬限额。复制前的页数及引用字节预检负责阻断本次确认的重复引用放大。
- 限额是本次保守处理策略，未通过压力测试标定。取消信号、处理超时和隔离执行仍属后续事项；本轮未修改共享路由。

### 未运行的回归文件

新增 `apps/server/src/lexorder/evidence/export-budget.test.ts`，涵盖普通重复引用、恰好 2000 页、超一页前禁止复制、图片计页、重复 bytes 的累计预算、条目及字节边界、历史 map 目录预算、超限后历史导出及最新 map 保留。

供后续获准执行时使用的命令（本轮未执行）：

```sh
cd apps/server
bun test src/lexorder/evidence/export-budget.test.ts
```

## 2. 金额格式化候选

静态核查确认候选成立：`calc/cn-amount.ts` 对金额字符串无长度限制，`spellWholeYuan` 每个非零四位组追加与其位置相关的“亿”字，长输入的大写输出可能按位数二次增长。文书 `{{cnAmount}}` 和直接计算入口均可调用该模块。后续分段将完成本任务允许的文书导出防护并明确范围外计算入口的交接，不能将仅修导出写成全部入口已关闭。

### 分段 2：已接入文书导出防护

- 新增 `drafting/amount-output-budget.ts`，金额原始字符串最多 128 个字符；在金额转换器的 `trim`、`BigInt` 解析和大写单位展开前拒绝超长值。空值判断仍沿用既有 `isFilled`。
- 每次 `renderDocxTemplate` 独立分配 1 MiB 的大写金额 UTF-8 总预算；正文、页眉、页脚、重复占位符和循环共用，并在把大写内容填回 XML 前扣除预算。
- 超限中文 `RangeError` 经既有 `drafting/service.ts` 映射为 422；渲染失败不会发布新文书或写 receipt。未修改共享路由。
- 新增 `drafting/amount-output-budget.test.ts`，覆盖原始输入边界／空白、中文 UTF-8 精确边界、普通负数、转换前拒绝、跨部件和循环累计、独立导出重置；仅编写，未运行。
- **剩余范围外问题：** `calc/cn-amount.ts` 以及 `/lexorder/calc/court-fee`、`/lexorder/calc/late-interest` 的直接调用路径仍需集成者接入输入与 bigint 输出限制。本任务只允许修改证据／导出模块内的非共享文件，不能将此候选标为所有入口已关闭。精确补丁和验收项见 `docs/lexorder/integration/INTEGRATION-FIXSEC01.md`。

供后续获准执行时使用的命令（本轮未执行）：

```sh
cd apps/server
bun test src/lexorder/drafting/amount-output-budget.test.ts
```

## 进度（只追加）

- 2026-12-07／分段 1：完成 SEC-01 复制前页数／引用字节预算、目录再生成与发布总量检查，新增合成回归用例；静态自审及独立源码复核完成，未运行任何测试或构建。下一步：文书金额导出预算与集成交接。
- 2026-12-07／分段 2：证据修复已推送 `deda2fbb95039f3fb6f64467fdb8846959e919a6`；完成 DOCX 金额输入／累计输出预算、未运行回归及范围外计算入口的具体集成补丁。金额导出补丁经独立静态复核；下一步仅追加原安全审查的修复记录并核对最终推送。
