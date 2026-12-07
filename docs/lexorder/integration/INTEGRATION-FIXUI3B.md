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


## 仲裁机构：ARB-01、ARB-02

### 已新增文件

- `apps/app/src/lexorder/arbitration/forum-picker-ui3b.tsx`：保留原 `LegalForumPicker({ client, workspaceId })` 接口、查询 key、保存契约、自由输入和规则说明。

实现差异：
- ARB-01：弹层打开状态与编辑快照使用同一个状态对象。每次打开会创建独立的 `structuredClone` 编辑对象；保存回调只能关闭仍持有该对象的编辑会话。旧保存依旧执行原查询缓存更新和失效，不会关闭后开的会话，不新增关闭门槛。
- ARB-02：读取失败、带缓存的刷新失败、成功但无可选机构分别说明；目录区常驻共享 Button 的“重新读取目录”，只调用 `institutions.refetch()`，读取中显示进度并防止重复读取。按钮在失败、重读、恢复成功之间保持同一节点，避免状态转换卸载聚焦按钮；机构/规则手填内容均不重置，目录外机构继续可保存。

### 待集成接线（未改）

在 `apps/app/src/react-app/domains/workspace/project-home.tsx` 的已有 import 中替换以下一行，调用点和 props 不变：

```diff
-import { LegalForumPicker } from "@/lexorder/arbitration/forum-picker";
+import { LegalForumPicker } from "@/lexorder/arbitration/forum-picker-ui3b";
```

这一个入口切换同时接入 ARB-01/ARB-02。原 `forum-picker.tsx` 不在本包修改；切换前应用仍执行旧实现。新实现完全保留原有关闭按钮在保存期间的 disabled 状态，也没有新增对 Dialog 的 X/Escape 关闭限制。

### 人工复核步骤（未执行）

1. 使用合成案件，将第一次保存响应延后；保存后经 X/Escape 关闭，重新打开并输入第二轮机构名称；完成第一轮响应，第二轮编辑仍打开，文字不变。
2. 同一轮正常保存成功后应关闭弹层；缓存照常更新。改换服务器、凭据 scope、案件，原外层 key 仍隔离各上下文。
3. 机构目录首次失败，手填机构与规则，点击“重新读取目录”；请求成功/失败均不覆盖手填内容，按钮在请求及结果切换时不卸载。成功空数组和仅 guidance 项均显示“目录中暂无可选机构”及重读按钮。
4. 缓存目录背景刷新失败，显示上次目录说明；重读中按钮说明进度，保存流程不额外设确认。



## 多法域与案件卡：MJ-01、MJ-02

### 已新增文件

- `apps/app/src/lexorder/matter/laws-field-ui3b.tsx`：导出与原局部函数同签名的 `LawsField`，保留规范化、多选、添加、Enter/输入法组合状态、disabled 与说明文本。自定义项取消时仅在用户事件回调中将焦点给“其他法域”输入框；预设项取消及后台变更不移动焦点。选项控件 ID 由法域值生成，避免删除自定义项时其后控件 ID 因 index 移动。
- `apps/app/src/lexorder/matter/case-card-reading-region.tsx`：导出 `CaseCardReadingRegion({ busy, children })`；实际 `overflow-y-auto` 元素提供 `tabIndex=0`、命名 `region`、原 `aria-busy` 和共享 ring token 焦点样式，不改内部 article。

### 待集成接线（未改）

**MJ-01：** 在 `apps/app/src/lexorder/multi-jurisdiction-editor.tsx`：

1. 加入：
   ```ts
   import { LawsField } from "./matter/laws-field-ui3b";
   ```
2. 删除原局部 `function LawsField(...)` 完整定义（基线 37–80 行），保持两个 JSX 调用及全部编辑/保存逻辑原样。
3. 删除该文件不再使用的 Checkbox import；把 multi-jurisdiction 的 import 改为：
   ```ts
   import { normalizeJurisdictionCode } from "@legalwork/types/lexorder-multi-jurisdiction";
   ```
   原来的 `uniqueLaws`、`editableContext` 和 `withEnteredLaw` 必须保留，保存时仍会合入尚未点击“添加”的输入。

**MJ-02：** 在 `apps/app/src/lexorder/matter/case-card.tsx`：

1. 加入：
   ```ts
   import { CaseCardReadingRegion } from "./case-card-reading-region";
   ```
2. 用以下组件**替换** `CaseCardContent` 里现有实际滚动 div 的开/闭标签（基线 47–51 行）；内部加载/错误/有名称的 article 三种分支原样保留：
   ```tsx
   <CaseCardReadingRegion busy={query.isFetching}>
     {query.isFetching || query.isPending ? <p role="status" className="text-[var(--lw-text-secondary)]">正在读取案件卡…</p>
       : query.isError ? <p role="alert" className="text-destructive">无法读取案件卡，请重试。</p>
       : card && <article aria-label="只读案件卡内容"><MarkdownBlock text={card.content} /></article>}
   </CaseCardReadingRegion>
   ```
   不要将新组件套在旧 overflow div 外面；焦点和 region 必须处于实际滚动层。

### 人工复核步骤（未执行）

1. 使用合成自定义法域，以 Tab 和 Space 取消；控件移除后焦点转到同一字段组“其他法域”输入框，可继续输入。准据法和比较法分别验证；预设项取消不回焦。
2. 改变父组件传入 selected（模拟后台变化）不应触发自动 focus；disabled 与 Enter 添加行为保持原样。
3. 打开没有链接的合成长案件卡，Tab 可到达命名阅读区，有可见焦点；方向键/PageDown 滚动正文。内层 article 的“只读案件卡内容”语义及下载/重试流程保持。
4. 加载、读取失败和重新读取时，滚动区仍携带原 busy 状态，不把请求下载标作已落盘。

## 阅读基线与交付边界

| 路径 | 已读范围 | 内容 blob SHA |
| --- | --- | --- |
| `apps/app/src/lexorder/arbitration/forum-picker.tsx` | 1–167（该业务组件） | `a8e81134f41e57f71d0d5e27d35c5d22b3800a2e` |
| `apps/app/src/lexorder/multi-jurisdiction-editor.tsx` | 1–166（字段组件及调用/保存关联） | `5519fcd15c214c69cf0d713609823f4934e7e87d` |
| `apps/app/src/lexorder/matter/case-card.tsx` | 1–83（实际滚动层和卡片生命周期） | `dedd6f38f214da6f810e1e7ae988453944e45bb7` |
| `apps/app/src/react-app/domains/workspace/project-home.tsx` | import 片段 | `8ebbba53ac94064ea3a1a459c34b47bdd744203f` |

检查了 arbitration/、matter/ 目录元数据，没有嵌套 AGENTS.md。根 AGENTS 与 registration 按主代理已有阅读结果执行。另只读 legal-context-badge 的会话归属模式，以及 Checkbox/Input/Button/台账阅读区的必要 API/焦点片段。

本组只新增三个源码文件。未改共享组件、i18n、入口、既有业务源码、既有手册或 INT4 报告。未执行测试、类型检查、构建或界面运行；以上只做源码人工核对。没有真实案件材料、真实发送或上传。提交后仍需集成者执行上述三处接线，才能在原业务入口生效；不能将本包提交视为对应问题已完成运行验收。



## WPS-01 / WPS-02：新增修复实现，待既有入口接线

本组遵守任务单“只新增文件”：没有修改已有业务源码、`legalwork-server.ts`、共享组件、i18n 或手册。三个新增源码都位于 `apps/app/src/lexorder/wps-addin/`；只完成源码检查，没有运行测试、类型检查、构建或 WPS 宿主。由集成者完成下述一行接线后，WPS 入口才会使用这些实现。

### 新增文件

| 路径 | 用途 |
| --- | --- |
| `apps/app/src/lexorder/wps-addin/citation-workspace-ui3.tsx` | WPS-01：提交标题搜索、完整匹配读取、本地每页 25 条、当前选择保留、结果范围与读取/刷新失败说明。 |
| `apps/app/src/lexorder/wps-addin/panels/style-panel-ui3.tsx` | WPS-02：保存版式 ID/名称与来源/产物身份快照，明确上次成功结果；当前选择/来源不一致、失败或无法确认来源时分别说明；打开动作始终指向已记录的上次产物。 |
| `apps/app/src/lexorder/wps-addin/wps-addin-root-ui3.tsx` | 保留原 WPS 根界面和三个保持挂载的工具页，改接上两组件；版式请求返回其实际来源身份；工作区身份额外包含连接 URL/credentialScope。 |

### 既有入口接线（唯一必需改动）

`apps/app/src/lexorder/wps-addin/index.tsx`，读取基线 blob `97e242882521538c8787fb9ebef8ba408ef0a820`，第 9 行：

```diff
-import { WpsAddinRoot } from "./wps-addin-root";
+import { WpsAddinRoot } from "./wps-addin-root-ui3";
```

新旧导出名与 `onReconnect` 属性一致，不改启动凭据、连接状态、主题、QueryClient 或卸载清理。旧根组件和旧 StylePanel 保留，不需要另改共享注册表。接线前请回读这一行，保留 main 上其他并行改动。

### WPS-01 契约与选择规则

1. `apps/app/src/app/lib/legalwork-server.ts` 的 `listSessions` 已接受 `roots/start/search/limit`，所以本组无需修改这个共享文件。读取 blob `d7aeb18d286cc05a4c594a5c6ff497e692a3301f`，第 2105–2121 行。
2. `apps/server/src/routes/sessions.ts` 第 203–211 行明确把 `start` 解释为 `session.time.updated >= start`，并非 offset/向旧记录翻页的游标。本实现没有误用 `start`。读取 blob `71494c171f9546132cecab494a8042086617cf0b`。
3. `apps/server/src/engine-client.ts` 第 128–143 行的 `listEngineSessions` 在省略 `limit` 时遍历原生 cursor 的所有页面。新增搜索调用 `{ roots: true, search }`，因此“完整读取”来自已确认的现有契约，而不是把 100 改成更大的固定上限。读取 blob `9177d350d160a622aaa8d4627f0da40143094579`。
4. 完整匹配集合在前端按 25 条分页；切页保留已加载项，提交另一个关键词不自动切换保存对话，QueryClient 保留各关键词的读取缓存。当前已选对话不在本页/本次结果时仍放入选择项，并明确显示当前保存对象与其不在当前范围的原因。用户选择另一个对话才改变 `sessionId`。
5. 后台刷新失败保留上次列表与选择，文案标明上次结果；首次读取失败不显示为空目录。所有状态按连接 URL、credentialScope 和案件隔离。
6. 此方案复用现有服务端全页读取，案件对话很多时初次读取可能较慢；正在读取/刷新状态会展示。后续若要网络层逐页加载，应另设计真实 cursor 接口，不能把现有 `start` 当页偏移。

### WPS-02 回执归属

提交前捕获版式 ID/名称；根组件在实际请求中捕获 DOCX `sourcePath`，与 `result.relativePath` 一起形成来源/产物身份。路径通过已有 `documentRelativePath` / `workspaceDocumentPath` 规范化，Windows/UNC 路径比较忽略大小写，避免 WPS 反斜杠与服务器斜杠形成假变化。

结果一直明确显示“上次使用版式”“上次操作结果”“上次来源”“上次产物”。选择 B、切到其他文档或新请求失败不会把 A 的结果重新标成 B；新失败保留旧产物并明确归属。打开按钮使用“在 WPS 中打开上次生成的文书”，闭包只读保存的回执路径。使用浏览器焦点/可见性变化和面板焦点/指针进入更新当前文档身份，无计时器、弹窗或自动重试。原先成功后打开副本的流程保持不变。

当前文档身份表示来源文件，不声称路径相同就证明正文未改；结果旁始终说明“后续正文修改不会自动更新该副本”。连接/案件切换会隔离旧状态，后台响应沿用 `usePanelLifetime` 防止更新已卸载的面板。

读取基线：原根组件 blob `822ba9a509a0b9bca19a51d0626326188cda7f35`，原 style-panel blob `9747aa7e6cbc5302d353531766136b04ddb4330c`，共享 panel-shared blob `0c056aa7270ea94c0ac724e56229773e971d119a`，document-path blob `fbb93f345d8543c809d158d38a73a56b52111e4b`。目录元数据未发现 WPS 目录或 panels 目录另有 AGENTS.md。

### 合成复核步骤（本轮未执行）

- 准备 101 条根对话，以第 101 条独有标题搜索并选中；清除搜索、翻页及刷新后保存目标仍相同，列表没有 100 条截断。再准备同标题的 101 条，翻到第 5 页可选择最后一条。
- 选择一条后搜索无匹配标题；核对“当前保存对话”及当前选择不在结果中的说明，核引面板仍属于原对话。让刷新失败，确认上次列表与选择保留且错误不被当作空数据。
- A 成功后选择 B 不执行；结果仍显示 A、原来源与原产物。让 B 请求失败，旧产物可打开且明确属于 A；随后 B 成功才更新快照。
- 切换到另一份合成 DOCX、在 WPS 与侧边栏间切换焦点；核对来源变化提示。Windows 路径大小写/分隔符不同但指向同一文件时不应误报；重新连接/切案件不保留前一连接的回执。
- 本轮没有真实文件、凭据、案件材料、宿主截图或网络实发；手册应由集成者将 WPS 帮助条目补为实际按钮名称“按对话标题搜索 / 搜索对话 / 清除搜索 / 上一页 / 下一页 / 在 WPS 中打开上次生成的文书”。


## 邮箱：AM-01、AM-02、AM-03、AM-04

### 新增实现

| 路径 | 用途 |
| --- | --- |
| `apps/app/src/lexorder/correspondence/use-retained-correspondence-state.ts` | 使用当前 QueryClient 的禁用查询保存会话内存状态；没有网络 query、自动写入或自动重试。关闭页面不 GC，连接缓存清理后迟到响应不重新创建状态。 |
| `apps/app/src/lexorder/mail/compose-panel-ui3b.tsx` | 邮箱视图选择、收件人/正文/附件及提交操作按连接 URL、credentialScope、案件、邮箱账号隔离；保存提交快照、回执和附件稳定 ID；恢复未知结果提示与只读核对入口；移除附件和新写一封按用户动作回焦。 |
| `apps/app/src/lexorder/mail/mailbox-errors-ui3b.tsx` | 文件夹读取和搜索错误分别标明操作、分别展示，不以旧目录错误遮住新搜索错误。 |

AM-01：提交前捕获字段和附件 ID 指纹，回执只对应那次快照。任何收件人、抄送、密送、主题、正文或附件变化均使提示变为“当前修改尚未保存”。保留每次保存新增一封草稿的语义。

AM-02：异步过程不依附 ComposePanel 的 mutation observer。请求开始时同步写入操作 ID、种类和时间，并固定当前使用的邮箱 ID，避免默认首项排序变化后恢复到另一邮箱。读取附件之后再核对操作 ID，连接缓存清理后不开始过期写入；已经发出的请求不据此声称被远端取消。完成后只更新相同身份键、相同操作 ID。切换邮箱、案件或关闭重开不会把旧回执显示到新对象，返回原对象可恢复 pending、成功或错误。`saveMailDraft` / `sendMail` 的未知结果措辞原样保留，不声称中断已回滚，也不自动重发。“查找邮箱中的记录”切回现有只读邮箱搜索，可选择草稿/发信文件夹核对。

AM-03：附件使用 `crypto.randomUUID()` 稳定 ID；删除后聚焦下一项、上一项或文件输入；清空附件回焦文件输入；“新写一封”重置后回焦收件人。用每次 React 提交后消费一次请求的 layout effect，只由用户操作设置焦点，不依赖字段对象必须变化，也不设置定时器。文件输入不再通过 key 重建。

AM-04：原 `mailboxes.error || search.error` 改为两个带操作名的错误段。目录失败仍可手填文件夹；搜索成功后旧目录错误仍明确属于目录读取，搜索失败原因始终可见，不把失败写成无邮件。

### 既有业务文件接线（未改）

目标 `apps/app/src/lexorder/mail/mail-import-dialog.tsx`，读取基线 blob `1f8604ba10968d5236c0bc7159df387a75aca743`。这组不需要修改 project-home 或 Dialog；原 `MailImportDialog` 导出和调用方式保持不变。

1. 在本文件 imports 中加入：

   ```ts
   import { ComposePanelUi3b, useMailViewUi3b } from "./compose-panel-ui3b";
   import { MailboxErrorsUi3b } from "./mailbox-errors-ui3b";
   ```

2. 删除旧 `splitAddresses` 和 `ComposePanel` 两个局部函数完整定义（基线 198–260 行）。同时从 schemas import 删除 `MAX_ATTACHMENT_BYTES`、`MailComposeInput`；删除整行 `CORRESPONDENCE_MAX_TEXT_LENGTH` import；从 `./client` import 删除 `saveMailDraft`、`sendMail`。其余 imports、MailboxPanel、EmlPanel、SavedMailPanel 保留。

3. `MailboxPanel` 的唯一合并错误段替换为：

   ```tsx
   <MailboxErrorsUi3b folderError={mailboxes.error} searchError={search.error} />
   ```

4. `MailPanel` 的 mode/accountId 两个 useState 替换为：

   ```ts
   const { mode, setMode, accountId, setAccountId } = useMailViewUi3b(props);
   ```

5. 原 ComposePanel 调用替换为：

   ```tsx
   <div hidden={mode !== "compose"}>
     <ComposePanelUi3b {...props} account={account} onInspectMailbox={() => setMode("mailbox")} />
   </div>
   ```

不要保留旧 ComposePanel 声明或同挂两份发信表单。账户选择、邮箱查询、导入和保存接口不变。不要把本轮提供的源码包当作已经修改旧入口；接线前仍执行旧实现。

### 存储与运行边界

这是当前应用会话的内存保留，不写 localStorage、不保存凭据、不增加服务端接口。关闭/重开弹层和普通页面切换可恢复；应用进程退出或连接 QueryClient 被清理后不会承诺持久恢复。最后一次输入中的 File 对象保留到新写一封、输入替换或连接缓存清理，大小仍受原 20 MiB 限制。任何未知结果都应通过已有邮箱记录核对；没有新增拦截、确认框或白名单。

关联读取：`mail/client.ts` blob `2910cbb38378c49649af94ec57cab61743a3c6a2`（保留写结果未知语义）；`correspondence/client.ts` blob `e00ba30a44fb1ce96ae33d90434bf31b4fbe1be7`（身份键与文件读取）；`correspondence/import-result.tsx` blob `1e4db2c56a2a1fdbafbe202a2e9539fdb49e9590`（现有错误展示与结果入口）。mail/wechat/correspondence 目录未发现嵌套 AGENTS.md。

### 合成复核步骤（未执行）

- 保存合成草稿成功后分别改正文、收件人、附件；旧回执仍标为上次草稿并提示当前修改未保存；再次主动保存后新回执对应新快照。
- 延迟发信/存草稿响应，关闭重开、切到另一邮箱再返回；同一邮箱恢复 pending，另一邮箱无旧回执，成功或未知结果仍能返回查看。重复点击不重复发起正在执行的操作；不会自动重试。
- 使用键盘移除中间/最后附件、清空附件和“附件为空但文件选择报错”的状态；焦点都正确落到相邻按钮或文件输入。发信成功后点“新写一封”，焦点在收件人，不由后台响应抢焦。
- 文件夹读取失败后手填路径，再使搜索失败或成功；两种错误各有操作名，新搜索错误不被遮住。“查找邮箱中的记录”只进入原查找页，不触发发送或保存。
- 用不同连接 URL、credentialScope、案件和邮箱做隔离核对；清理连接缓存后迟到响应不得重建旧会话数据。

以上只做源码复核，没有运行测试、类型检查、构建、浏览器或真实邮箱投递。需要同步用户帮助时由集成者更新实际的邮箱帮助条目；本包没有改现有手册或 i18n 文件。


## AM-05 · 微信导入的进度与产物恢复

### 新增实现

- `apps/app/src/lexorder/wechat/wechat-import-ui3b.tsx`，保留原 `WechatImport` 和 `WechatImportPanel` 导出及 `CorrespondenceCaseProps` 参数。
- 依赖本包新增的 `correspondence/use-retained-correspondence-state.ts`；本分工没有修改该 hook。

按 `correspondenceQueryKey(client, "wechat-import-ui3b", workspaceId)` 保存会话内状态。该 key 包含服务器 URL、凭据 scope 和案件 ID；缓存保留字段、原始 File 引用、稳定文件 ID/顺序/转写、文件选择错误、提交快照、进行中操作及最近成功结果。关闭/重开弹层、切换案件后返回，可以恢复同一上下文的状态；切到其他服务器/凭据/案件不会显示旧上下文的数据。

每次显式提交先同步写入唯一 requestId 的 pending 状态；紧接着及文件读取完成后都复核当前 operation ID。关闭窗口不会再次调用导入；组件重新挂载没有自动提交 effect。异步成功/错误仅更新原 query key 中仍匹配 requestId 的操作，清除连接缓存后不会把旧记录重新创建，也不会在尚未开始请求时继续提交已清除的上下文。

成功结果独立于当前输入保存。修改标题、文字、文件顺序、截图转写或文件列表后，旧整理稿/原始文件/加入证据清单入口仍使用原 `CorrespondenceImportResultView` 展示，并标明“上次成功导入”与其提交标题。当前内容与已保存快照相同则显示“已存入案件”并保持原防重复提交语义；当前输入改变则显示尚未取得新的成功回执。一次新的导入进行中或失败，不会清掉上次成功产物。

保留原有表单结构、文件类型/大小限制、排序、截图可选转写、删除后的相邻项/文件输入回焦、原始数据去向说明、案件文件列表失效刷新和产物打开回调。进行中仍禁用原 fieldset，Dialog 的 X/Escape 关闭能力保持。没有新增确认、门槛或自动重试。

文件读取/输入校验失败保留中文错误。请求发出后遇到网络/结果解析异常、408 或 5xx，显示结果尚不能确定并提示先核对案件文件；不把关闭窗口、异常或缺少成功回执表述成远端回滚。旧失败如对应不同输入，也明确指出是上次提交的反馈。

### 待集成接线（未改）

已读取 `project-home.tsx` 当前 import 及 185–235 行调用片段：基线只使用 `WechatImport`，props 已传 `client/workspaceId/onOpenFile`。将现有 import 替换一行：

```diff
-import { WechatImport } from "@/lexorder/wechat/wechat-import";
+import { WechatImport } from "@/lexorder/wechat/wechat-import-ui3b";
```

无需修改 JSX 调用、传递额外 props 或再给共享 Dialog 增加保持挂载逻辑。新组件内部仍条件挂载面板，进度/回执由同一 QueryClient 的受控会话缓存恢复。如果集成时其他入口新增了 `WechatImportPanel` 的直接 import，也应将该 import 指向 `@/lexorder/wechat/wechat-import-ui3b`，其 API 完全保持；本次代码搜索没有提供额外调用点证据，不假定已覆盖未知入口。

接线前原业务入口仍执行旧实现。该机制只跨当前 QueryClient/应用会话的面板卸载恢复，不宣称重启应用、重新载入页面或清理连接缓存后仍持久保存未提交 File 对象。

### 源码基线

| 路径 | 内容 blob SHA / 范围 |
| --- | --- |
| `apps/app/src/lexorder/wechat/wechat-import.tsx` | `d8df6216c96fa0c8fa3a1db9df6f2d8ee79476b7`；复用主代理已读本地基线 |
| `apps/app/src/lexorder/wechat/client.ts` | `f104d43e33d7ba881aa59c9568b1184e7ec7e2b4`；导入函数/回执 schema 契约 |
| `apps/app/src/lexorder/correspondence/client.ts` | `e00ba30a44fb1ce96ae33d90434bf31b4fbe1be7`；query key、文件检查/编码 API |
| `apps/app/src/react-app/domains/workspace/project-home.tsx` | `8ebbba53ac94064ea3a1a459c34b47bdd744203f`；1–25、185–235 行入口片段 |

### 合成复核步骤（未执行）

1. 在合成案件 A 选择文字、两张截图，调整顺序、填写用户转写并提交。延迟回应时关闭弹层，再打开；仍显示同一次 pending，字段与顺序一致，不再次发请求。
2. 导入 pending 时切到案件 B，再返回 A；B 不显示 A 状态，A 恢复原操作。分别改变服务端 URL/凭据 scope，检查状态隔离。
3. 关闭后让请求成功，再打开；整理稿、原件及加入证据清单入口恢复。修改内容或重排文件，原产物链接仍在且标明上次成功结果。
4. 已有成功结果时提交改变后的内容，再模拟本地读文件失败、请求超时/5xx；旧成功结果保留，新错误可恢复，未知远端结果不会标作取消或回滚。
5. 快速重复提交、同一 key 同时挂两个面板时只产生一笔新提交；在 FileReader 过程中清理该连接缓存，旧闭包不再开始请求；清理后到达的旧回执不重建缓存。
6. 同一成功输入维持“已存入案件”；编辑后才可再次明确提交。无文件时仍可只导入文字；原 40 个/24 MiB/48 MiB 限制和中文文件错误保持。
7. 删除文件后回焦相邻移除按钮/文件输入；关闭重开保留选中 File 引用和截图转写，打开产物依旧调用传入的 onOpenFile。

未运行测试、类型检查、构建或界面；只进行源码人工核对。没有使用或上传真实案件材料。


## 共享接线、文案与 SH-01（交集成者，未修改）

### 必需接线汇总

| 既有文件 | 必需动作 | 对应问题 |
| --- | --- | --- |
| `apps/app/src/lexorder/mail/mail-import-dialog.tsx` | 按邮箱节换入 ComposePanelUi3b、视图状态 hook 和分别标明操作的错误组件；删除旧局部 ComposePanel 与其失效 imports。 | AM-01～AM-04 |
| `apps/app/src/react-app/domains/workspace/project-home.tsx` | 将 LegalForumPicker 和 WechatImport 两个 import 分别指向新增 ui3b 实现，调用与 props 不变。 | ARB-01/02、AM-05 |
| `apps/app/src/lexorder/cite-check/workbench.tsx` | 按 CW 节加 selection context、提示与返回回焦接点，保留原 rowId 草稿和保存队列。 | CW-01 |
| `apps/app/src/lexorder/wps-addin/index.tsx` | WpsAddinRoot 的 import 指向 wps-addin-root-ui3。 | WPS-01/02 |
| `apps/app/src/lexorder/multi-jurisdiction-editor.tsx` | 以新增 LawsField 替换原局部字段函数，保留 uniqueLaws / editableContext / withEnteredLaw 及保存流程。 | MJ-01 |
| `apps/app/src/lexorder/matter/case-card.tsx` | 用 CaseCardReadingRegion 替换实际 overflow 容器，保留内部 article。 | MJ-02 |

### 共享组件与客户端边界

- `components/ui/dialog.tsx`：无需通过禁止 X/Escape 或新增确认框解决本轮问题。仲裁旧回调通过业务会话身份守护解决；邮箱、微信通过会话内状态恢复解决。本包没有修改共享 Dialog，也没有改变其关闭能力。
- `app/lib/legalwork-server.ts`：WPS 所需 search/start/limit 参数已经存在，省略 limit 的完整游标读取能力来自现有服务端，具体证据见 WPS 节。无需改共享客户端；不要把 start 当页偏移。
- `components/ui/switch.tsx` 的 **SH-01** 是原审查中的独立共享项，**未在本包修复，也不计入这 12 项完成数**。读取基线 blob `4774aa1dd6a794c3d1a72a7cfe0ac2aa2f266614`，Root/Thumb 原样保留。集成者可按下列明确替换完成 token 一致性：
  - Root className 中把 `transition-all` 替换为 `transition-[background-color,border-color,box-shadow,opacity] duration-[var(--lw-duration-fast)] ease-[var(--lw-ease-standard)]`。
  - Thumb className 中保留 `transition-transform`，紧接添加 `duration-[var(--lw-duration-fast)] ease-[var(--lw-ease-standard)]`。
  - 保留现有 checked/disabled/RTL/焦点及其余样式。共享 token 已在 `packages/ui/src/styles/tokens.css:162–169` 定义；`styles/design-system.css:4–10` 采用同一时长与曲线。本建议只统一普通过渡，不重复指称全局减弱动态失效。
- 本包没有修改路由、lexorder-tools、settings、main.mjs、electron-builder、registration-points 或 INT4-REPORT；以上仅为交接，不代表任何共享接线已经实施。

### i18n 与用户帮助

本轮新增文案沿用这些业务页的中文实现方式，没有修改共享 zh/en/de 字典。若集成者把新增中文统一迁入现有翻译键，应逐项保留以下语义：回执对应上次提交、当前输入未保存、结果未知不等于回滚、只读核对、选中项不在筛选/当前页、旧版式产物和来源归属。不要在迁移时把“上次结果”缩写成没有归属的“已完成”。

按根 AGENTS 的用户帮助规则，由集成者在实际入口接线后更新对应邮箱、微信、核引、WPS、仲裁、多法域/案件卡帮助条目及 topic routing。使用本包实际按钮名称，例如“查找邮箱中的记录”“重新读取目录”“按对话标题搜索”“搜索对话”“清除搜索”“上一页/下一页”“在 WPS 中打开上次生成的文书”。本执行包按任务只新增规则没有改 `docs/user-guide-zh/`、`lexorder-help/references/` 的已有文件或其他既有手册；没有运行 docs:generate/docs:check。

### 状态保存的准确范围

本修复只在当前 QueryClient 内存中保存状态，不主动写入 localStorage；页面重载或进程重启后不保证恢复。静态核对了主应用 `index.react.tsx:36–43`、`react-app/infra/query-client.ts:7–46`、`query-cache-state.ts:11–27` 以及 WPS `index.tsx:12、67–72` 的初始化链。主应用复用内存 QueryClient，WPS 使用独立内存 QueryClient 并在重连时清理；本实现不宣称跨进程持久化。未使用代码搜索零结果作为不存在持久化的证明。

## LW-INT9 接入记录（2026-12-07）

六处必需接线已接入：邮箱新Compose/视图状态/分项错误；案件页仲裁与微信入口；核引选中上下文与用户返回回焦；WPS修正版根入口；多法域LawsField；案件卡实际阅读滚动层。保留FIXUI3A同文件改动、原查询/保存/文件合同及关闭能力，删除旧局部表单与失效imports。第16/17/18/19/20章及同名帮助副本同步实际按钮和会话内状态边界；无新增路由、工具、i18n键或屏幕。SH-01按INT9顺序留下一项 UIREVIEW-3。未运行测试、构建、类型检查、帮助生成器、界面或真实邮箱/WPS操作。
