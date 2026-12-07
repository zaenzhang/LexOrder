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


## AN-01（已交付）

在同一 `shell-view.tsx` 把通知导入改为：

```ts
import { NotifySection } from "@/lexorder/notify/notify-section-fixui3a";
```

原 `<NotifySection client={client} />` 不变。新增文件复用 `../notify-client`，不改现有客户端或服务端。

- 常驻“刷新发送记录”复用设置 query.refetch，仅 GET，不发送测试消息；读取进度/失败独立呈现，保留设置草稿。
- 未知测试结果提示与普通可清回执分开保存，刷新、修改/保存设置、后续测试均不会据此误宣告旧操作成功。
- 直接测试回执与服务器最近记录分别标明。现有回执无请求 ID，不能仅按时间把 GET 返回记录认定为未知测试的回执；提示保守保留。
- 合成复核：GET 成功后令测试 POST 超时/5xx，点击常驻按钮确认仅 GET；再让 GET 失败，确认读取失败、未知测试提示和编辑草稿均保留。未执行。

源码基线：`notify-section.tsx` blob `bbc5f76b14fed2071d51843d8850f2d3b7fa028e`。


## IM-01 / IM-02 / IM-03（已交付）

在 `apps/app/src/react-app/domains/workspace/project-home.tsx` 将案件企业应用导入及调用调整为：

```tsx
import { NotifyAppsMatterPanel } from "@/lexorder/notify/apps-section-fixui3a";

// 沿用案件页已有的文件打开能力：
<NotifyAppsMatterPanel client={client} workspaceId={workspaceId} onOpenFile={props.onOpenFile} />
```

同目录新增 `apps-state-fixui3a.ts` 为内部依赖。`shell-view` 中现有 `NotifyAppsSection` 导入/调用无须变更；新版也直接 re-export 原设置组件，未复制未受影响的设置页。

- 状态键为连接 baseUrl、credentialScope、workspaceId、平台；纯内存 QueryClient 状态，disabled 查询不自动发请求。平台稳定挂载，离开后操作仍写回发起范围，返回恢复进度/回执，不自动重发，不把离开理解成远端回滚。范围限当前 QueryClient 生命周期，不承诺应用重启恢复。
- 预览携带发起时设置 revision。当前 revision 不同即明确失效（含迟到响应），保留查询条件和已有同步/导入回执；导入回执绑定 snapshotId 与群/页码，避免另一页被误标已导入。旧同步关联继续使用原 expectedRevision，由既有服务端冲突合同处理。
- 两个打开按钮使用现有 `{ kind: "file", name, path }` 案件相对路径合同；保留路径文字，不拼绝对路径。
- 已知消息类型中文显示，未知显示“其他类型（原值）”。只有飞书非 text、且精确匹配适配器生成的占位说明才翻译展示；原文、rawContent、来源 JSON、导入请求不改。
- 合成复核：群 ID/时间/页码填读后切平台返回；同步 pending 时离开再返回；设置 revision 更新并让旧读取迟到，确认提示失效；导入后直接打开两份材料；核对 text/image/post/未知类型及原始内容。未执行。

源码基线：`notify/apps-section.tsx` blob `94b547d4262969be3f582045944b574a7ee4934c`；`project-home.tsx` 读取时 blob `8ebbba53ac94064ea3a1a459c34b47bdd744203f`。入口有并行改动时保留其他修改，仅替换上述 import 并传原回调。

## 后续小节

BIL 的接线随该组提交补充。进度与实际代码提交 SHA 见 [FIXUI3A-REPORT.md](../review/FIXUI3A-REPORT.md)。
