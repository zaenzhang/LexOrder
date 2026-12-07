# LW-FIX-UI3A · 新增修正版组件接线

日期：2026-12-07。依据：`docs/lexorder/dispatch/batch8/full-FIXUI3A.md`、`UI-REVIEW-3.md` 的 BIL-01–03、OA-01–02、IM-01–03、AN-01。

## 边界与交付方式

任务单通用规则要求只新增文件，专项允许业务目录实现。因此新增修正版业务组件，保留原文件；共享入口、i18n、components/ui、registration-points 和 INT4-REPORT 均未修改。下列接线交集成对话「执行 LW INT4」（或当前接任的唯一共享文件集成者）。**在入口替换前，已有界面仍使用原组件；本包不声称修复已在现有入口生效。** 不增加确认弹窗、门禁或白名单，不更改服务端合同和业务流程。

只运行源码/差异静态审阅；未运行测试、类型检查、构建、浏览器或真实业务请求。以下合成复核步骤均未执行，不构成新增门禁。

## OA-01 / OA-02（已交付）

在 `apps/app/src/react-app/domains/settings/pages/shell-view.tsx` 把现有导入改为：

```ts
import { OaSettings } from "@/lexorder/oa/oa-settings-fixui3a";
```

原 `<OaSettings client={client} />` 保持不变。新模块依赖同目录 `field-display-fixui3a.ts`，沿用原 `client.ts`。

- 冲突的律迹值、OA 值、上次一致值，以及待关联案件字段，按字段名格式化；已知程序类型中文显示，未知程序保留原值，比较/存储/提交值不变。
- 点击冲突处理时记录用户焦点意图，保存并刷新后转到下一条待处理冲突；无下一条或刷新失败时转到冲突标题。用户等待期间移到其他控件则不抢焦点，后台刷新不产生意图。通知和按钮名含案件与字段。
- 合成复核：准备两条程序类型冲突，连续键盘处理；第二条消失后回到标题；等待期间移到其他字段，完成后仍保留用户焦点；另核对刷新失败及未知程序值。

源码基线：`oa/oa-settings.tsx` blob `c7240468ac50497f3e4ac0d0f6bbff10e225d767`。只替换该 import，保留集成者对共享文件的其他并行改动。

## 后续小节

BIL、IM、AN 的接线随各组提交补充。进度与实际代码提交 SHA 见 [FIXUI3A-REPORT.md](../review/FIXUI3A-REPORT.md)。
