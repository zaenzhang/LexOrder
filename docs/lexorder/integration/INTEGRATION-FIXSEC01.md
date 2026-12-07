# INTEGRATION-FIXSEC01 · 导出预算修复与金额计算交接

执行者：LW-FIX-SEC01。仓库：`zaenzhang/Lexorder-lw`，分支：`main`。本文件交给任务单指定的集成对话「执行 LW INT4」或其当前继任者。

## 1. 已接入，无须重复改共享文件

- SEC-01 已在证据非共享模块内接入：1000 条目、2000 实际输出页／映射行、256 MiB 按引用累计材料字节，以及 PDF／Word／Excel／map 合计 256 MiB 发布预算。
- 合法重复引用保留。页数全量预检位于输出 PDF 创建及页面复制前；图片每引用计一页。Word／Excel 从旧 map 再生成目录同样检查预算。
- 文书 `{{cnAmount}}` 已接入原始输入 128 字符、每次文书金额大写输出 1 MiB UTF-8 限制。
- 全部代码改动均在 `apps/server/src/lexorder/evidence/`、`apps/server/src/lexorder/drafting/` 内；本执行者未修改共享路由、工具注册、注册表、INT4 报告或已有用户手册。
- 原始安全报告只追加本轮修复记录，历史结论保留。完整过程见 `../review/FIXSEC01-REPORT.md`。

## 2. 必须继续处理：金额直接计算路径仍未闭环

金额候选静态确认成立，并非“不成立”。当前 `calc/cn-amount.ts` 的 `CnMoneyInputSchema`／`yuanToFen` 未限原始字符串长度；`spellWholeYuan` 对每个非零四位组追加随位置增加的“亿”字，长输入可造成二次输出放大。`formatCnAmount(bigint)` 还允许计算结果绕开字符串入口。

除了已修的文书导出，下列调用链继续可达该模块：

| 调用链 | 现有边界 | 本轮状态 |
| --- | --- | --- |
| `routes/lexorder.ts` → `/lexorder/calc/court-fee` → `calc/court-fee.ts` | viewer、512 KiB JSON 请求限制，`RangeError` 映射为中文 400 | 未接入金额预算 |
| `routes/lexorder.ts` → `/lexorder/calc/late-interest` → `calc/late-interest.ts` | 同上 | 未接入金额预算 |
| `drafting/service.ts` → `renderDocxTemplate` → `{{cnAmount}}` | collaborator、案件范围；渲染异常映射中文 422 | 本轮已接入 |

`calc/` 不属于本任务指定的证据／导出修改范围，因此本执行者未修改该目录。请集成者在核对最新文件后应用以下最小修法；无需新增任何门禁、名单或确认界面，也无需为错误改共享路由。

### 建议补丁：`apps/server/src/lexorder/calc/cn-amount.ts`

核查基线 blob：`839d56e39550e7c86df3f66f6f1df6a11ed63e68`。以下是待应用的源码补丁，**未在本轮应用或运行**。

```diff
 import { z } from "zod"

-export const CnMoneyInputSchema = z.union([z.string().trim().min(1), z.number().finite()])
+const MAX_CN_AMOUNT_CHARACTERS = 128
+const MAX_CN_AMOUNT_FEN = 10n ** 130n
+const amountLimitMessage = "人民币金额文本过长，最多支持 128 个字符，请检查金额后重试。"
+export const CnMoneyInputSchema = z.union([
+  z.string().max(MAX_CN_AMOUNT_CHARACTERS, amountLimitMessage).trim().min(1),
+  z.number().finite(),
+])
@@
 export function yuanToFen(yuan: string | number): bigint {
+  const input = String(yuan)
+  if (input.length > MAX_CN_AMOUNT_CHARACTERS) throw new RangeError(amountLimitMessage)
   if (typeof yuan === "number" && Math.abs(yuan) >= 2 ** 46) {
@@
-  const match = /^([+-]?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(yuan).trim())
+  const match = /^([+-]?)(\d+)(?:\.(\d{1,2}))?$/.exec(input.trim())
@@
 export function formatCnAmount(fen: bigint): CnAmount {
   const negative = fen < 0n
   const absolute = negative ? -fen : fen
+  if (absolute >= MAX_CN_AMOUNT_FEN) {
+    throw new RangeError("人民币金额计算结果超出格式化范围，请检查金额、利率及期限后重试。")
+  }
   const whole = (absolute / 100n).toString()
```

128 字符预算限制原始输入（含符号、小数点与空白）；130 位分值预算允许所有合法的 128 位整数元转换，并在大写拼接及十进制输出之前限制直接传入／计算生成的 bigint。输入合法但计算结果超限时也应返回既有中文错误，不截断数值、不进行有损舍入。

建议补充并在获准后执行的回归：正常零／负数／分位金额；128 字符边界及超一字符；超长前后空白；两个直接计算接口的超长输入；直接 `formatCnAmount` 的 bigint 边界；合法输入计算出超范围结果。不能只测文书入口后关闭整个金额候选。

## 3. 用户手册与其他集成事项

任务禁止本执行者修改已有中文手册、help references 和共享注册表。请集成者在既有证据导出帮助及文书帮助相应段落补入：

> 证据单卷最多 1000 个条目、2000 页。重复选择同一材料仍会按实际份数和页数累计；图片每次选择计 1 页。按引用累计的材料大小、以及一次导出文件总大小各不超过 256 MiB。超限时请减少重复引用、使用适当副本或分卷处理，原材料和历史导出保留。旧目录超过新限额时无法重新生成，但原有磁盘导出文件仍保留。

> 文书金额字段最多 128 个字符；正文、页眉、页脚及循环产生的大写金额合计不超过 1 MiB。超限时请检查金额或拆分文书；已有文书保留。

原审查提出的请求取消／处理超时／隔离执行建议，本轮未接入，也未声称通过取消回归。若另行接入 request AbortSignal，需要由可改共享路由的集成者把信号传入证据调用链。本次输出预算修复不依赖该后续改动。

## 进度（只追加）

- 2026-12-07：SEC-01 已在 `deda2fbb95039f3fb6f64467fdb8846959e919a6` 推送；本段接入文书金额预算，交接 calc 原始输入／bigint 输出的具体未应用补丁、已有手册更新与取消建议。全程未运行测试、构建或复现。
- 2026-12-07／LW-INT9：已将第2节建议补丁接入共用金额模块：schema 与直接转换均限制原始128字符，格式化在十进制输出及大写拼接前限制绝对分值小于10^130。诉讼费、迟延履行利息沿用现有中文400映射；第03/04/05章及帮助副本补齐金额、证据和文书预算。既有导出实现沿用，取消/超时/隔离执行仍属后续事项；本轮未运行测试、构建、类型检查或帮助生成器。
