# LW-P3R：证据补齐与大事记接线说明

日期：2026-12-06。任务依据：`docs/lexorder/dispatch/batch2/full-P3R.md`。

本次按任务单完成全部独立模块，并修改获准的证据目录、共享证据类型及中文手册。共享入口、包清单、桌面主进程和帮助注册文件未直接修改；下列代码由集成对话接入。插入锚点核对于 main `fdadc48aefcf1e00dfed314fd2be063ab9e8be86`，合并时保留后续并行任务的条目。没有新增依赖、审批步骤或法域规则数据。

## 一、已落地的数据与行为

| 内容 | 唯一保存位置或产物 | 约定 |
| --- | --- | --- |
| 证据清单 | `.legalwork/lexorder/evidence-list.json` | 沿用既有修订号及排序；文件顺序就是合订顺序。 |
| 最近一次页码映射 | `.legalwork/lexorder/evidence-bundle-map.json` | 沿用版本 1 与 `createdAt` 生成时间字段；每份材料的 SHA-256、逐页对应、案件表头和排序均冻结。 |
| 配套证据导出 | `证据导出/<exportId>/` | 一次发布 PDF、Word、Excel、`页码映射.json`；使用同一份实际页面映射，保留旧导出。 |
| 主张与证据 | `.legalwork/lexorder/claim-evidence.json` | `version: 1`、`status: "draft"`；一张主张与关系表生成两种视图，保存时核对关系表和证据清单两个修订号。 |
| 大事记 | `.legalwork/lexorder/chronology.json` | `version: 1`、`status: "draft"`；候选保留材料摘要、原件页/文本段、固定摘录和精确字符位置。 |
| 大事记 Word | `文书/大事记-r<revision>-<uuid>.docx` | 使用已保存的逐条取舍，保留年月/年份精度；来源变化、待取舍及空范围均不阻止导出。 |
| 本机 Word/WPS 转换 | 原文同目录中的独立 PDF | 读取磁盘文档快照，不覆盖原文或已有 PDF；返回所转换版本的 SHA-256。 |

`bundle-map.ts` 是映射的读写边界。`bundle.ts` 返回实际复制的源页与合订页，Word 和 Excel 共同使用 `evidenceCatalogRows`、`evidenceMatterLines`；下载已有目录只读保存映射，不重新读取当前案件信息或原件。旧映射缺少新增的可选 `excelPath` 仍能读取，并能按旧映射下载 Excel。材料改变、删除、移出当前清单均显示来源提示。首次合订或重新合订需要实际源文件可读，已保存目录的下载不依赖这些文件。

主张关系的页段始终指原件，不能拿合订页替代；已移出证据清单的关系保留材料名称和路径快照。没有证据的主张、没有挂主张的证据只给提示。大事记只做确定性日期候选提取，使用既有 `extractCorpusText` 和 `DocumentPreparation`；不新增语言模型调用。DOCX 文字没有固定页码时保存 `page: null`，显示文本段。OCR 复用当前引擎，界面说明实际本机/远程去向。

## 二、共享类型与服务端发布

### 2.1 `packages/types/package.json`

在现有 `exports` 的 `./lexorder-evidence` 附近追加以下三项，保留其他并行导出：

```json
"./lexorder-claims": "./src/lexorder-claims.ts",
"./lexorder-chronology": "./src/lexorder-chronology.ts",
"./lexorder-office-convert": "./src/lexorder-office-convert.ts"
```

已有 `./lexorder-evidence` 导出不变，其新 `EvidenceCatalogDownloadSchema` 和可选 `excelPath` 已在获准修改的类型文件中。

### 2.2 `apps/server/package.json`

在现有 `scripts.build` 字符串末尾追加以下完整命令片段，不替换既有生成器、插件构建或 schema bundle：

```sh
&& bun build src/lexorder/evidence/claims-schema.ts --outfile dist/lexorder/evidence/claims-schema.js --target node --format esm --external zod && bun build src/lexorder/chronology/schema.ts --outfile dist/lexorder/chronology/schema.js --target node --format esm --external zod
```

两个新 schema 叶节点按仓库既有方式打包共享类型的运行时校验器。服务端新模块的运行时值导入均走本地 `claims-schema.js` 或 `chronology/schema.js`，类型导入会擦除。已有 `src/lexorder/schema.ts` 已转出证据共享类型，现有构建命令会带入其更新。`resources/lexorder` 已在发布清单中，新技能无需另列目录。

## 三、HTTP 路由与当前案件范围

### 3.1 `apps/server/src/routes/lexorder.ts`

在现有证据 store 导入后追加：

```ts
import type { DocumentPreparation } from "../document-preparation/service.js";
import { downloadEvidenceCatalog } from "../lexorder/evidence/catalog-download.js";
import { registerClaimEvidenceRoutes } from "../lexorder/evidence/claims-routes.js";
import { registerChronologyRoutes } from "../lexorder/chronology/routes.js";
```

在 `type RouteOptions` 的 `config` 属性后插入：

```ts
preparation: DocumentPreparation;
```

在现有 `workspaceRoute("POST", "evidence/export", ...)` 注册结束后插入以下完整路由。它只按已保存映射返回可下载字节，不写案件文件：

```ts
workspaceRoute("GET", "evidence/catalog", async (ctx, workspace) => {
  const parsed = z.strictObject({
    format: z.enum(["docx", "xlsx"]).default("docx"),
    exportId: z.string().min(1).max(300).optional(),
  }).safeParse(Object.fromEntries(ctx.url.searchParams));
  if (!parsed.success) {
    throw new ApiError(400, "lexorder_evidence_catalog_input", "请选择 Word 或 Excel 目录格式。", {
      issues: parsed.error.issues,
    });
  }
  return downloadEvidenceCatalog(workspace, parsed.data.format, parsed.data.exportId);
});
```

在 `registerLexorderRoutes` 末尾已有 `registerP6Routes(options);` 后追加：

```ts
registerClaimEvidenceRoutes(options);
registerChronologyRoutes(options);
```

新路由模块复用既有 `viewer`/`collaborator`、只读服务检查和案件解析，写入后广播项目变化并安排项目同步。大事记请求信号传入现有材料提取器。不要另建权限弹窗、材料审批或第二套文件解析器。

### 3.2 `apps/server/src/server.ts`

在 `createRoutes` 内现有 `registerLexorderRoutes({ ... })` 对象中，`routes, config, ...` 那行追加已经存在的 `preparation`。该行替换为：

```ts
routes, config, preparation, jsonResponse, readJsonBodyLimited, ensureWritable, requireClientScope, resolveWorkspace, onWorkspacesChanged,
```

保留现有 `listP6Workspaces` 回调及后续并行注入项；使用此作用域的同一个 `DocumentPreparation` 实例。

### 3.3 `apps/server/src/wiki/agent-access.ts`

在 `workspaceToolPath` 的 `if (lexorder)` 内、`const route = lexorder[2];` 后、现有 `const allowed = ...` 前插入。其余阶段映射继续保留：

```ts
if (route === "claim-evidence") {
  return method === "GET" || method === "PUT" ? decodeURIComponent(lexorder[1]) : null;
}
if (route === "evidence/catalog") {
  return method === "GET" ? decodeURIComponent(lexorder[1]) : null;
}
if (route === "chronology") {
  return method === "GET" ? decodeURIComponent(lexorder[1]) : null;
}
if (/^chronology\/(?:extract|export)$/.test(route)) {
  return method === "POST" ? decodeURIComponent(lexorder[1]) : null;
}
if (/^chronology\/events\/[a-f0-9]{64}$/.test(route)) {
  return method === "PUT" ? decodeURIComponent(lexorder[1]) : null;
}
```

这是复用已认证会话所属案件的路径登记，不扩大到其他案件或匿名客户端。

### 3.4 接口清单

下表路径均以 `/lexorder/workspaces/:id` 为前缀：

| 方法 | 路径 | 输入及结果 |
| --- | --- | --- |
| GET | `/evidence/catalog?format=docx\|xlsx&exportId=...` | 返回 `EvidenceCatalogDownload`（文件名、MIME、base64、导出编号、清单修订和生成时间）。`exportId` 防止并发导出后下载错配。 |
| GET | `/claim-evidence` | 返回 `ClaimEvidenceView`（`table`、`evidenceRevision`、`evidence`）；面板和工具用 `deriveClaimEvidenceViews` 派生双视图与未关联提示。 |
| PUT | `/claim-evidence` | `ClaimEvidenceWriteSchema`；携带 `revision` 和 `evidenceRevision`，替换主张及关系数组。 |
| GET | `/chronology` | 返回草稿记录和当前来源摘要状态。 |
| POST | `/chronology/extract` | `{ revision, paths }`；最多 50 份材料，单份 64 MiB、本批 256 MiB。 |
| PUT | `/chronology/events/:eventId` | `{ revision, decision, event?, note?, generatedByAi? }`；逐条保存。 |
| POST | `/chronology/export` | `{ revision, selection: "included" \| "active" }`；返回 Word 路径、摘要、条目数、标识状态和提示。 |

大事记累计上限为 2,000 条候选及 200 份材料记录。读取失败记录在材料状态中，不把“未读到”说成“没有事件”。提取在锁外完成、提交前在锁内复核修订；409 不覆盖其他窗口的取舍。

## 四、助手工具注册

### `apps/server/src/opencode-plugins/lexorder-tools.ts`

在现有共享类型导入旁追加：

```ts
import {
  ClaimEvidenceToolInputSchema,
  ClaimEvidenceViewSchema,
  deriveClaimEvidenceViews,
} from "@legalwork/types/lexorder-claims";
import { ChronologyToolInputSchema } from "@legalwork/types/lexorder-chronology";
```

在 `ctx.tool.transform(editor => { ... })` 内、现有三个证据工具后追加两个完整注册块：

```ts
editor.add(nativeTool(ctx, {
  name: "lexorder_claim_evidence",
  description: "读取或保存当前案件的主张与证据关系草稿。两个视图来自同一关系表；原件页码和段落必须有材料依据，不得用合订本页码替代。没有证据的主张和未挂主张的证据只给提示。",
  schema: ClaimEvidenceToolInputSchema,
  permission: "domain",
  execute: ({ update }, context) => toolResult(async () => {
    const result = await request(
      update === undefined ? "GET" : "PUT",
      await casePath(context) + "/claim-evidence",
      update,
      context,
    );
    if (!result.ok) return result;
    const view = ClaimEvidenceViewSchema.parse(result.referenceData);
    return {
      ...result,
      referenceData: { ...view, views: deriveClaimEvidenceViews(view.table, view.evidence) },
    };
  }),
}));

editor.add(nativeTool(ctx, {
  name: "lexorder_chronology",
  description: "读取、从当前案件材料提取、逐条取舍并导出中文 Word 大事记草稿。年月和年份不得补日，来源页码不明时保留文本段；按律师指示采用或排除。助手实质起草或改写事件说明、备注时传 generatedByAi:true。来源变化、待取舍或空范围只提示，不作为出件门槛。",
  schema: ChronologyToolInputSchema,
  permission: "domain",
  execute: (input, context) => toolResult(async () => {
    const path = await casePath(context) + "/chronology";
    switch (input.action) {
      case "read":
        return request("GET", path, undefined, context, 300_000);
      case "extract":
        return request("POST", path + "/extract", {
          revision: input.revision,
          paths: input.paths,
        }, context, 300_000);
      case "review":
        return request("PUT", path + "/events/" + encodeURIComponent(input.eventId), {
          revision: input.revision,
          decision: input.decision,
          event: input.event,
          note: input.note,
          generatedByAi: input.generatedByAi,
        }, context, 300_000);
      case "export":
        return request("POST", path + "/export", {
          revision: input.revision,
          selection: input.selection,
        }, context, 300_000);
    }
  }),
}));
```

两个工具都使用现有 `casePath`、`workspaceToolHeaders`、`nativeToolSignal` 和 `toolResult`。不接受任意其他案件 ID，不绕过原会话作用域；材料内容仍作为数据返回。

将现有 `lexorder_evidence_bundle` 注册块中的 `description` 属性替换为：

```ts
description: "从已保存的证据清单修订和同一次材料快照生成连续页码、书签 PDF 合订本，以及可编辑中文 Word 和 Excel 目录。三个文档共享实际页码映射；返回文件路径、材料摘要和逐页对应，保留历史导出与原件。",
```

将现有 `lexorder_evidence_catalog` 注册块中的 `description` 属性替换为：

```ts
description: "读取上次配套证据导出的 Word、Excel（旧记录可能尚无路径）、PDF 路径及冻结页码映射，不重新计算页码。目录面板可按旧映射下载 Word 或 Excel，来源改删不阻止下载；编辑顺序后要生成新合订本时使用 lexorder_evidence_bundle。",
```

保留这两个既有工具的输入和执行代码；其读取结果已包含扩充后的映射，合订工具已沿用 300 秒请求时限。

## 五、普通界面入口与长任务请求

### 5.1 `apps/app/src/app/lib/legalwork-server.ts`

把返回客户端对象中现有 `lexorder` 方法的两行替换为以下完整属性，保留其前后方法：

```ts
lexorder: <T = unknown>(path: string, options: { method?: "GET" | "POST" | "PUT"; body?: unknown; signal?: AbortSignal } = {}) =>
  requestJson<T>(baseUrl, "/lexorder" + path, {
    token,
    hostToken,
    ...options,
    ...(path === "/ledger/import" || /^\/workspaces\/[^/]+\/(?:chronology(?:\/.*)?|evidence\/export)$/.test(path)
      ? { timeoutMs: 0 }
      : {}),
  }),
```

大事记 OCR 和证据合订可能超过普通 JSON 请求时限；上面的局部条件保留台账导入既有行为，并让这两个已知长操作继续接受调用方信号。大事记有“停止提取”并在关闭面板时取消提取请求，其他接口保留原时限。不要改成全局关闭所有请求时限。

### 5.2 `apps/app/src/react-app/domains/workspace/project-home.tsx`

在现有 `EvidenceButton` 导入旁追加：

```tsx
import { ChronologyEntry } from "@/lexorder/chronology/chronology-panel";
import { desktopBridge } from "@/app/lib/desktop";
```

在案件标题旁的按钮组中，用以下两项替换现有单独的 `EvidenceButton`。现有 `LegalContextBadge`、案件信息、文书、短信和其他入口保持原有顺序：

```tsx
<EvidenceButton
  client={client}
  workspaceId={workspaceId}
  onOpenFile={props.onOpenFile}
  convertOffice={!props.isRemoteWorkspace && window.__LEGALWORK_ELECTRON__?.invokeDesktop
    ? desktopBridge.lexorderOfficeToPdf
    : undefined}
/>
<ChronologyEntry
  key={client.baseUrl + "/" + client.credentialScope + "/" + workspaceId}
  client={client}
  workspaceId={workspaceId}
  onOpenFile={props.onOpenFile}
/>
```

`EvidenceButton` 内部已经接好“证据目录 / 主张与证据”与 Office 转换控件；无需第二个主张弹窗。未提供 `convertOffice` 时保留中文手工转换提示，网页或远程案件不会假装调用本机转换。新数据查询和编辑实例使用服务地址、凭据范围和案件 ID 隔离。两种主张视图直接共用同一编辑表，切换不清空本地编辑；大事记每条的未保存说明也在切换条目时保留。

### 5.3 `apps/app/src/react-app/kernel/sync-events.ts`

在 `const roots = [` 内、已有项目记录相关项附近追加：

```ts
...(poke.projects || poke.resync
  ? ["lexorder-chronology", "lexorder-chronology-files", "lexorder-evidence", "lexorder-evidence-files", "lexorder-office-files"]
  : []),
```

关系面板已直接订阅当前服务的 `onSyncPoke`，并在证据清单修订变化时刷新，因此无需再为关系注册另一套推送服务。刷新时本地关系草稿不会被自动替换。大事记保存后也会刷新案件文件目录，展示新导出。

## 六、本机 Word/WPS 转 PDF

### 6.1 `packages/types/src/desktop-ipc.ts`

在类型导入区追加：

```ts
import type {
  LexorderOfficeConvertInput,
  LexorderOfficeConvertResult,
} from "./lexorder-office-convert.js";
```

在 `DesktopCommandMap` 的 `workspaceCopyFiles` 属性后插入：

```ts
lexorderOfficeToPdf: {
  args: [input: LexorderOfficeConvertInput];
  result: LexorderOfficeConvertResult;
};
```

### 6.2 `apps/desktop/electron/main.mjs`

在现有 `project-file-copy.mjs` 导入后插入：

```js
import { convertLexorderOfficeToPdf } from "./lexorder-office-convert.mjs";
```

在 `desktopCommandHandlers` 内、`"workspaceCopyFiles"` 处理器结束后插入以下完整属性。复用已存在的 `runtimeManager`、`workspaceStore`、`resolveProjectFolder` 和 `isAppUrl`：

```js
"lexorderOfficeToPdf": async (event, input) => {
  if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame || !isAppUrl(event.senderFrame.url)) {
    throw new Error("请从律迹案件窗口执行本机转换。");
  }
  if (!input || typeof input.workspaceId !== "string" || !input.workspaceId.trim()
    || typeof input.serverBaseUrl !== "string") {
    return {
      ok: false,
      status: "failed",
      code: "invalid_input",
      message: "请选择当前案件中的 Word 文档。",
    };
  }
  const server = await runtimeManager.legalworkServerInfo();
  if (!server.running || !server.baseUrl
    || input.serverBaseUrl.replace(/\/+$/, "") !== server.baseUrl.replace(/\/+$/, "")) {
    return {
      ok: false,
      status: "unavailable",
      code: "local_project_required",
      message: "本机转换仅适用于本机案件。请先将文档保存到本机案件，或在 Word/WPS 中导出 PDF 后上传。",
    };
  }
  try {
    const state = await workspaceStore.readWorkspaceState();
    const root = await resolveProjectFolder(input.workspaceId, state.workspaces, server);
    return await convertLexorderOfficeToPdf(root, input);
  } catch {
    return {
      ok: false,
      status: "unavailable",
      code: "local_project_required",
      message: "无法找到可用的本机案件目录。请打开本机案件后重试。",
    };
  }
},
```

`serverBaseUrl` 的比较不可省略：远程服务与本机服务可能有同名案件 ID，只有本机当前服务对应的案件才交给本机转换器。使用现有 dispatcher、preload 和自动映射 `desktopBridge` 即可，不增 IPC 通道，不让前端传任意本机绝对目录。

自动转换当前实现 **Windows** 的 `Word.Application` / `KWPS.Application`。macOS/Linux 返回明确手工转换提示。自动模式优先 Word，再尝试 WPS；未安装或 COM 不可用会提示，不下载 Office，也不把文档发到在线转换服务。读取只限普通 `.doc/.docx` 案件文件，源文件上限 128 MiB，PDF 上限 256 MiB。转换用独立临时快照、固定 PowerShell 程序及 stdin JSON 参数；Word 和 WPS 的 `Documents.Open` 参数分别处理。

转换返回成功后，用户核对 PDF 并用“添加材料”加入清单。转换器不自动修改证据清单。首次启动、加密、损坏文件或某些 WPS 版本仍需实机核对；120 秒超时只结束本次 PowerShell，不杀用户的 Office 进程。超时且仍被 Office 占用时，系统临时目录可能留下本次副本，释放占用后需手工清理；原件与已有 PDF 不受替换。

## 七、技能与帮助注册

### 7.1 已有技能分发

`apps/server/src/lexorder/skills-install.ts` 已遍历 `resources/lexorder/skills/*/SKILL.md`，因此新 `cn-chronology/SKILL.md` 无需硬编码注册。它说明材料选择、精度、逐条取舍、来源版本、AI 实质改写标记与两种 Word 范围。不要覆盖用户已经安装的同名技能；沿用现有首次安装机制。

### 7.2 `docs/user-guide/evidence-catalog.md`

本轮允许直接修改的中文手册是 `docs/user-guide-zh/04-evidence.md`，已完成。共享内置帮助页由集成者用下列完整文本替换，保持帮助源与实际入口一致：

```markdown
# Mainland evidence catalog, claims and chronology

On **Project Home**, open **证据目录** (Evidence catalog). Select PDF, JPEG or PNG files from this case, edit names, sources, purposes and original status, reorder the list and choose **保存清单**. **查找文件…** filters only the current folder. If loading fails, check the connection and use the folder refresh button.

Choose **导出 Word、Excel 和 PDF** to save the edited list and create matching Word and Excel catalogs plus a numbered, bookmarked PDF. The case header, source hashes and page ranges are frozen in one actual page map. Every export keeps its own folder under **证据导出**, including both catalogs, the PDF and `页码映射.json`. Each image occupies one proportional A4 page. No model or local Office installation is needed for these exports.

**下载上次 Word 目录** and **下载上次 Excel 目录** recreate a catalog from the saved map. They retain the earlier case header, order and pagination even if current materials were changed or deleted. **来源已变化** is informational. A new complete PDF bundle still needs readable source files; restore or remove missing items before creating that new bundle. Earlier outputs and originals remain available. Reloading a saved list with **放弃本地更改并载入已保存清单** explicitly discards unsaved list edits.

Inside the evidence window, open **主张与证据**. Add a statement with **添加主张**, select a claim and saved evidence item, then use **添加关系**. Fill in the proof purpose and known original pages or paragraphs; these are original locations, not bundle page numbers. **按主张看** and **按证据看** show the same relationships from two directions. Use **保存主张与证据关系** to persist the whole draft. Unlinked claims or evidence produce reminders without blocking saving or export. Refreshing preserves local edits; **载入服务器版本，舍弃本地修改** replaces them explicitly.

On Project Home, open **大事记**, then **选择材料** and **提取大事记**. The extractor reads PDF, DOCX, supported text and image files. Scans use the current OCR engine; remote OCR sends material requiring recognition to that configured service, as described in the panel. Inspect **材料读取情况** for partial or failed reads. A year-month remains a year-month, and unpaged text is located by paragraph rather than an invented page number.

Select an event and check its date, source and saved quotation. Edit **事件说明** or **律师备注**, then choose **采用并保存**, **排除并保存** or **恢复待取舍**. Unsaved text is retained while switching events but is not part of an export. **导出已采用 Word** includes adopted items; **导出草稿（含待取舍）** also includes pending items. Both omit excluded items. The Word file includes the frozen quotations and is saved under **文书**. Source changes and pending items do not block export. Use **停止提取** to interrupt extraction and refresh to inspect saved state.

In **证据目录**, **Word/WPS 转 PDF** converts a selected case DOC/DOCX using a callable Microsoft Word or WPS installation on Windows. Choose **自动选择（优先 Word）**, **Microsoft Word** or **WPS 文字**, then **转换为 PDF**. It reads a saved local document snapshot and writes a separate PDF without replacing the original or existing PDF. Open the PDF to check layout, then add it to the evidence list yourself. Other systems, remote-only cases and missing automation components receive manual export guidance. Closing the dialog does not stop an already running conversion.

For hands-on acceptance, use only synthetic materials. The three-PDF/two-image trial case has eight pages: contract 1–2, payment records 3–5, receipt 6, chat image 7 and delivery image 8. Swap the first two items and export again: payments must occupy 1–3, the contract 4–5 and the rest 6, 7, 8 in Word, Excel, PDF content and bookmarks. Preserve the earlier export. Add a synthetic month-only date and compare both claim/evidence views. These are acceptance steps, not a record of tests already run.
```

### 7.3 `docs/user-guide/screens.md`

把现有 `Project Home > Evidence catalog` 那一行替换为以下三行，保留其他屏幕说明：

```markdown
| Project Home > Evidence catalog | Save evidence order and export matching Word/Excel catalogs and a numbered PDF; download earlier catalogs from their saved map | [Evidence catalog](evidence-catalog.md) |
| Evidence catalog > Claims and evidence / Word/WPS to PDF | View one relationship table by claim or evidence; convert local Word files to a separate PDF on Windows | [Evidence catalog](evidence-catalog.md) |
| Project Home > Chronology | Extract dated candidates with source locations, retain date precision, make per-event choices and export Word | [Evidence catalog](evidence-catalog.md) |
```

### 7.4 `scripts/help-docs.mjs`

在 `generateHelpScreens()` 的 `return JSON.stringify({...})` 对象中，`dialogs` 数组内现有 `lexorder-evidence` 项后插入以下两项，不重写整张共享清单：

```js
{ id: "lexorder-chronology", guide: "evidence-catalog.md", source: "apps/app/src/lexorder/chronology/chronology-panel.tsx" },
{ id: "lexorder-office-convert", guide: "evidence-catalog.md", source: "apps/app/src/lexorder/evidence/office-convert.tsx" },
```

在同一对象的 `panels` 数组内追加：

```js
{ id: "lexorder-claim-evidence", guide: "evidence-catalog.md", source: "apps/app/src/lexorder/evidence/claim-evidence-panel.tsx" },
```

中文手册原有打包逻辑已覆盖 `docs/user-guide-zh/04-evidence.md`，无需再复制另一份。

### 7.5 `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md`

把现有 evidence catalog 主题那一行替换为：

```markdown
| Mainland evidence catalog (证据目录), saved page maps, Word/Excel/PDF exports, claims and evidence (主张与证据), chronology (大事记), or local Word/WPS PDF conversion | [evidence-catalog.md](references/evidence-catalog.md) |
```

### 7.6 `docs/lexorder/registration-points.md`

集成者在登记表末尾追加以下段落；行号按最终合并结果填写，不沿用本说明的基准行号：

```markdown
## LW-P3R 接线

| 共享文件 | 接线内容 |
| --- | --- |
| `packages/types/package.json` | 新增 claims、chronology、office-convert 子路径导出。 |
| `apps/server/package.json` | 新增两个运行时 schema 叶 bundle。 |
| `apps/server/src/routes/lexorder.ts`、`apps/server/src/server.ts` | 注入既有材料提取器，注册旧目录下载、主张和大事记路由。 |
| `apps/server/src/wiki/agent-access.ts` | 沿用当前案件身份映射新工具路径。 |
| `apps/server/src/opencode-plugins/lexorder-tools.ts` | 新增两个工具并更新证据导出说明。 |
| `apps/app/src/app/lib/legalwork-server.ts`、`apps/app/src/react-app/kernel/sync-events.ts` | 局部长请求时限及项目变化刷新。 |
| `apps/app/src/react-app/domains/workspace/project-home.tsx` | 大事记入口及本机转换回调。 |
| `packages/types/src/desktop-ipc.ts`、`apps/desktop/electron/main.mjs` | 复用现有桌面 dispatcher 调用本机 Word/WPS。 |
| `docs/user-guide/evidence-catalog.md`、`docs/user-guide/screens.md`、`scripts/help-docs.mjs`、`apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md` | 帮助源、屏幕清单及主题路由。 |

独立功能和中文手册在 LW-P3R 提交中；接线前不得把这些普通入口记为已可运行。
```

## 八、核对来源、决定与验证边界

已阅读任务单、根 `AGENTS.md`、`registration-points.md`、P2/P4/P5/P5C/P6 接线文档及现有证据、案件信息、材料提取、文件锁、样式和桌面 IPC 实现。参考仓库 main 可读，已核对：

- [LexOrder event-date.ts](https://github.com/zaenzhang/LexOrder/blob/main/src/lib/evidence/event-date.ts)：保留不完整日期的精度和原文。
- [LexOrder chronology-assessment.ts](https://github.com/zaenzhang/LexOrder/blob/main/src/lib/evidence/chronology-assessment.ts)：逐条检查候选与出处；未复制其其他依赖。
- [LexOrder chronology-word.ts](https://github.com/zaenzhang/LexOrder/blob/main/src/server/evidence/chronology-word.ts)：中文大事记 Word 输出结构。
- [Word Documents.Open](https://learn.microsoft.com/en-us/office/vba/api/word.documents.open)、[ExportAsFixedFormat](https://learn.microsoft.com/en-us/office/vba/api/word.document.exportasfixedformat)、[AutomationSecurity](https://learn.microsoft.com/en-us/office/vba/api/word.application.automationsecurity)。
- [WPS Documents.Open](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/Documents/member/Open)、[ExportAsFixedFormat](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/Document/member/ExportAsFixedFormat)、[AutomationSecurity](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/Application/member/AutomationSecurity)。WPS 文档用于核对接口，不代替实际 Windows COM 兼容性验收。

本次自行作出的实现决定：

1. 沿用既有 `createdAt` 和映射版本 1，仅增加可选 `excelPath`；不制造第二份页码来源或不必要的数据迁移。
2. Excel 使用项目已有 `fflate` 写 OOXML，无新增依赖；单元格使用文本值，材料名称中的公式样式文本不作为公式执行。超出 Excel 单格上限时显示截断说明，完整内容仍在保存映射中。
3. 主张关系新增独立共享类型文件，通过证据 ID 关联；两个方向由同一个纯函数投影，没有两套可相互漂移的保存结果。
4. 日期用原始精度的字符串保存，不从本机时间、文件时间或相邻段落补年份/月/日；同一连接区间可继承语法上明确的年月。旧来源版本和已有律师取舍均保留。
5. 确定性摘录不伪造 AI 内容编号；助手实质起草事件时保留 `generatedByAi`，Word 复用 P4 `markGeneratedDocx`。标识失败只显示已有规定的提示。
6. Office 自动调用实现 Windows，本机其他系统给手工 PDF 指引。按任务边界把共享接线全部放本文，避免并行覆盖。

本轮按任务单只做范围内 `tsc --noEmit` 严格类型检查与两轮静态阅读，**没有运行任何测试、构建、文档生成器、界面自动化或 Office 程序**。实际 Word/Excel 打开、打印、Windows COM 与 WPS 版本兼容性尚未实机验证。

类型检查使用临时配置分别覆盖服务端 evidence/chronology、前端 evidence/chronology 和桌面 helper（`allowJs` + `checkJs`）。新共享导出尚待接线，检查配置用 `paths` 指向本次真实共享源文件；既有材料提取和帮助依赖采用仓库现有 ambient 声明及已生成的忽略缓存，不新增替代类型、不运行生成器。这些临时配置、日志及生成缓存不提交。

| 已执行检查 | 范围及结果 |
| --- | --- |
| 服务端 `tsc --project <临时目录>/server.json --pretty false` | `strict`、`noEmit`；evidence/chronology 及实际依赖，最终退出码 0。 |
| 前端 `tsc --project <临时目录>/app.json --pretty false` | `strict`、`noEmit`；evidence/chronology 和真实共享类型，最终退出码 0。 |
| 桌面 `tsc --project <临时目录>/office.json --pretty false` | `strict`、`noEmit`、`allowJs`、`checkJs`；本机转换 helper，退出码 0。 |

服务端检查最初遇到环境缺失的忽略生成文件和 ambient 类型，补入已有真实文件后通过；根目录没有 `tsc` 的命令尝试未执行编译，最终使用对应 app/server 包内的现有编译器。这里报告的是限定范围检查，不冒充共享入口已接线后的全项目通过。

集成者完成以上代码接线后，应按项目既有权限与工作流执行最终全项目类型检查、包构建及 `pnpm docs:generate`、`pnpm docs:check`，并提交生成的 `docs/user-guide/screens.json` 变化。本轮任务明确禁止测试，所以不把后续验收写成已执行结果。

人工验收顺序见中文手册：八页合成证据先按原序导出，再交换前两份，核对 Word/Excel/PDF 同步变为付款 1–3、合同 4–5、余下 6、7、8；随后修改或删除一份来源，确认旧目录仍可下载；用只有年月的合成日期检查没有补日；从两个视图核对同一关系、未关联提示和保存冲突；最后在装有 Word/WPS 以及未安装的 Windows 机器上分别核对转换结果与提示。
