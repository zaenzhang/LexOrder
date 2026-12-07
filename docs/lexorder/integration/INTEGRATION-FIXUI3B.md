# LW-FIX-UI3B · UI-REVIEW-3 修复交接

日期：2026-12-07。仓库：`zaenzhang/Lexorder-lw`，分支：`main`。依据 [full-FIXUI3B.md](../dispatch/batch8/full-FIXUI3B.md) 和 [UI-REVIEW-3.md](../review/UI-REVIEW-3.md)。

## 执行边界与接入方式

任务通用规则要求“只新增文件”；因此本执行包新增业务修复模块，**没有修改任何任务开始前已存在的文件**。既有业务组件与入口的接线也交给集成者，下面给出逐处修改位置与代码。新增模块尚未被旧入口引用，不把补丁交付写成运行界面已经修复。需要改共享入口、`components/ui`、客户端或 i18n 的事项均在本文登记，未越权修改。

集成时读取当时的目标片段，按上下文接线，保留并行提交；不要整文件覆盖旧版本。没有新增门禁、确认弹窗、白名单或业务步骤。未运行测试、类型检查、构建、浏览器或宿主验收，也没有使用真实案件材料。

## CW-01：核引详情与筛选、分页上下文

状态：新增实现已准备；既有 `workbench.tsx` 的接线由集成者执行。本组不修改既有文件，不把新增模块当作入口已经生效。

### 文件与基线

- 新增：`apps/app/src/lexorder/cite-check/workbench-selection-context.tsx`。
- 既有接线文件：`apps/app/src/lexorder/cite-check/workbench.tsx`，读取的 blob SHA 为 `8a154a91dbc29a5a919b6a18cf03fb0b5f1a32b2`；读取范围 1–105、300–490。无需读取或替换整个文件。
- `cite-check/` 目录没有额外 `AGENTS.md`；根规则沿用主任务已读版本。
- 复用共享 Button 的现有接口、主题、焦点和动效，没有改共享组件或 i18n。

### 改法与边界

保留原 `selectedId`，不改按 rowId 保存的 `drafts`、`currentDrafts`、串行 `queueSave` 或冲突处理。当前选中项离开筛选或当前页时，新增组件明确说明下方标记和备注仍属于哪条引用，并提供返回动作。被筛选排除时，返回动作切到“全部”及该条目在全部结果中的页；仅在其他页时，保留当前筛选并返回所在页。

列表回焦只由点击“显示此引用/返回此引用所在页”触发。在该次 React 提交完成后聚焦对应列表按钮，并立即消费焦点请求；普通筛选、翻页、自动保存或后台刷新不抢焦点。提示消失后不会把焦点留在已卸载按钮上。整个方案不改变核引执行、标记保存或导出流程，不增加确认框。

### 精确接线补丁

以下补丁由集成者应用到既有业务文件。若 blob SHA 已变化，按上下文合并，不覆盖并行改动。

```diff
--- a/apps/app/src/lexorder/cite-check/workbench.tsx
+++ b/apps/app/src/lexorder/cite-check/workbench.tsx
@@
 import { referenceTitle, workbenchLocation, WorkbenchReader } from "./workbench-reader";
+import { getWorkbenchSelectionContext, useWorkbenchSelectionRecovery, WorkbenchSelectionNotice } from "./workbench-selection-context";
@@
   const formId = useId();
+  const { registerReference, requestFocus } = useWorkbenchSelectionRecovery();
@@
   const selected = rows.find(row => row.id === selectedId);
+  const selectionContext = getWorkbenchSelectionContext({ selectedId, rows, filtered, visible, rowsPerPage });
@@
             {visible.map(row => <button key={row.id} type="button" aria-pressed={selectedId === row.id}
+              ref={node => { registerReference(row.id, node); }}
@@
-          {selected ? <WorkbenchCitation key={selected.id} row={selected} original={result.originals[selected.id]} saved={selectedSaved}
+          {selected && selectionContext && <WorkbenchSelectionNotice context={selectionContext} reference={referenceTitle(selected)} onReveal={() => {
+            requestFocus(selected.id);
+            if (selectionContext.kind === "outside-filter") setFilter("all");
+            setPage(selectionContext.page);
+            select(selected.id);
+          }} />}
+          {selected ? <WorkbenchCitation key={selected.id} row={selected} original={result.originals[selected.id]} saved={selectedSaved}
```

以上 `@@` 是按上下文定位的精确编辑段，未附固定 hunk 行数，不宣称它是可直接 `git apply` 的统一 diff。新增 hook 必须无条件调用在 `ScopedWorkbench` 顶层；不要放入 `selected` 条件中。现有 `rowsPerPage = 25` 保持不变。

### 合成复核步骤（未执行）

1. 两条合成引用分别为“已确认”和“未标记”；选已确认项、输入未保存备注后切“未标记”。应看到原详情标题、明确的筛选外说明，备注和 rowId 保持不变。点击返回动作后筛选为“全部”，列表中相同条目获得焦点。
2. 选中“未标记”筛选中的最后一条并完成标记；保存后筛选列表为空时仍有准确说明，下方详情仍属同一 rowId，返回动作可恢复对应列表项。
3. 26 条合成引用选中第 26 条后翻回第一页，应提示所选项不在当前页；返回动作保留筛选、返回第二页，并聚焦第 26 条。
4. 只进行筛选、翻页或让保存回执返回时，不应触发自动回焦；已有失败重试、冲突保留、串行保存和导出流程保持原行为。

未运行测试、类型检查、构建、浏览器或辅助技术验证；以上为源码级实现与人工复核步骤。未使用真实案件内容。

### 报告用条目

| 编号 | 处理 | 交付状态 |
| --- | --- | --- |
| CW-01 | 新增筛选/分页外选中项上下文说明、返回到正确页的计算及仅用户动作触发的回焦；保留原 rowId 草稿和保存队列。 | 实现已新增，按本节接线后生效；未运行测试。 |
