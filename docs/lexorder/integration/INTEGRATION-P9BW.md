# LW-P9B-W · WPS 文字侧边栏接入

本包只新增文件，按 `docs/lexorder/dispatch/batch3/full-P9BW.md` 完成 WPS 文字最小加载项。已有入口、路由、设置、i18n、构建脚本和帮助索引的改动留给集成者。实现复用当前仓库的 Word 连接、P4 文书接口与 P5C 核引接口；不增加后端路由、不增加运行依赖、不改锁文件。

## 1. 交付与范围

| 路径（相对于仓库根） | 用途 |
| --- | --- |
| `apps/app/src/lexorder/wps-addin/index.tsx` | 连接屏、React 与 QueryClient 入口、主题初始化。 |
| `apps/app/src/lexorder/wps-addin/taskpane.html` | 原生 WPS TaskPane 的 React 页面，不载入 Office.js。 |
| `apps/app/src/lexorder/wps-addin/wps-addin-root.tsx` | 选择案件/真实对话，提供三个面板，显示数据去向。 |
| `apps/app/src/lexorder/wps-addin/wps.ts` | WPS 原生文档读写、保存/打开、正文快照和引文定位。 |
| `apps/app/src/lexorder/wps-addin/document-path.ts` | 案件内容目录与本机文档路径转换。 |
| `apps/app/src/lexorder/wps-addin/server-connection.ts` | Word bootstrap/session 协议复用及中文连接错误。 |
| `apps/app/src/lexorder/wps-addin/panels/template-panel.tsx` | 选模板、预填/填表、生成完整 DOCX、再次打开。 |
| `apps/app/src/lexorder/wps-addin/panels/style-panel.tsx` | 选择 P4 版式，保存原件并生成排版副本。 |
| `apps/app/src/lexorder/wps-addin/panels/cite-check-panel.tsx` | 核对当前正文、结果/来源/差异、定位、标记、报告导出。 |
| `apps/app/src/lexorder/wps-addin/panels/draft-fields.tsx` | 动态嵌套表单、必填检查、序列化和稳定重试编号。 |
| `apps/app/src/lexorder/wps-addin/panels/panel-shared.tsx` | 现成 Select 的中文封装、目录查询和产物展示。 |
| `apps/app/src/lexorder/wps-addin/vite.config.ts` | 独立 WPS 构建入口，将宿主清单复制到输出子目录。 |
| `apps/app/src/lexorder/wps-addin/tsconfig.json` | 仅以本包为入口的严格类型检查。 |
| `apps/app/src/lexorder/wps-addin/manifest/index.html` | 在线加载项宿主启动页，只加载经典脚本 main.js。 |
| `apps/app/src/lexorder/wps-addin/manifest/main.js` | Ribbon 回调、TaskPane 复用与受信宿主启动入口。 |
| `apps/app/src/lexorder/wps-addin/manifest/ribbon.xml` | “律迹 → 律迹侧边栏”功能区。 |
| `apps/app/src/lexorder/wps-addin/manifest/publish.xml.example` | 基于官方样例的本机开发登记。 |
| `apps/app/src/lexorder/wps-addin/manifest/jsplugins.xml.example` | 现有 OEM 二次打包的在线清单。 |
| `apps/app/src/lexorder/wps-addin/manifest/publish-config.example.json` | 官方发布页的加载项描述对象。 |
| `apps/app/src/lexorder/wps-addin/manifest/README.md` | 发布方式、静态布局和部署注意事项。 |
| `apps/app/src/lexorder/wps-addin/manifest/SOURCES.md` | 官方链接、API 签名与兼容性依据。 |
| `docs/user-guide-zh/19-wps-addin.md` | 安装、连接、三个功能和故障处理。 |
| `docs/lexorder/integration/INTEGRATION-P9BW.md` | 本接入说明与核查记录。 |

`wpsDocumentAdapter` 使用 `satisfies Pick<typeof WordOffice, ...>` 检查与现有 `word-addin/office.ts` 相同的五个函数签名：`readDocumentText`、`readSelectionText`、`insertTextAtSelection`、`getDocumentUrl`、`fetchDocumentPath`。其余 WPS 能力是本包局部扩展；没有伪造 `Word.run` 或注册任意代码执行工具。

## 2. 构建注册：apps/app/package.json

位置：`scripts` 中现有 `build:word-addin`、`dev:word-addin` 附近。把 **原 `build:word-addin` 一行替换**为第一行，新增后三项，其余脚本保留：

```json
"build:word-addin": "vite build --config vite.wordaddin.config.ts && pnpm run build:wps-addin",
"build:wps-addin": "vite build --config src/lexorder/wps-addin/vite.config.ts",
"dev:wps-addin": "LEGALWORK_PANE_KEEP_DIST=1 vite build --watch --config src/lexorder/wps-addin/vite.config.ts",
"typecheck:wps-addin": "tsc --noEmit -p src/lexorder/wps-addin/tsconfig.json",
```

现有 `dev:word-addin` 保留不变。WPS 开发时另外启动 `pnpm --filter @legalwork/app dev:wps-addin`；它将产物写进本地服务使用的目录，不能直接让 WPS 加载 Vite 另一个端口，否则现有 Office 同源认证无法工作。

### 构建顺序

现有 `vite.wordaddin.config.ts` 的生产构建会清空整个 `dist-word-addin`。因此必须 **Word 先构建、WPS 后构建**。以上替换使现有调用 `build:word-addin` 的构建流程自动包括 WPS。若集成者的额外脚本直接调用 `vite build --config vite.wordaddin.config.ts`，也应改为调用完整的 `build:word-addin` 脚本。

新配置以 `src/lexorder/wps-addin` 为 Vite root，使用已有 React/Tailwind 插件及 `@` 别名，base 为 `/word-addin/wps/`，目标为 ES2022，输出目录只限 `dist-word-addin/wps`。`closeBundle` 将 `manifest/index.html`、`main.js`、`ribbon.xml` 复制到该目录。`publicDir: false` 避免把桌面应用公共入口复制进 WPS 根。发布清单 `.example` 和说明文档不作为含凭据安装文件发布。

标准输出应包含：

| 输出路径 | 内容 |
| --- | --- |
| `apps/app/dist-word-addin/taskpane.html` | 原 Word 构建入口，必须保留。 |
| `apps/app/dist-word-addin/wps/index.html` | WPS 原生加载项启动页。 |
| `apps/app/dist-word-addin/wps/main.js` | Ribbon 回调。 |
| `apps/app/dist-word-addin/wps/ribbon.xml` | WPS 功能区。 |
| `apps/app/dist-word-addin/wps/taskpane.html` | WPS React 页。 |
| `apps/app/dist-word-addin/wps/assets/` | WPS bundle 的 JS、CSS 等资源。 |

新入口已经自带配置，无须改 `apps/app/vite.config.ts` 或 `vite.wordaddin.config.ts` 的 input。也无须把 WPS 挂进 `project-home.tsx`、Word React 根、OpenCode 工具注册、i18n 或桌面 `main.mjs`；本版入口在 WPS 功能区。

## 3. 静态服务与安装包：复用既有接点

LW-INT5 接线时补正 `apps/server/src/word-addin.ts`：`/word-addin/wps` 重定向到带末尾斜杠的根，`/word-addin/wps/` 明确服务 `wps/index.html`；WPS 缺失资源返回 404，不再落入 Word SPA 回退。其余 `/word-addin/wps/*` 复用既有静态服务，无新增业务路由。`resolveWordAddinDistPath` 要求输出根存在原 Word 的 `taskpane.html`，所以不能只构建 WPS 子目录而省略 Word 构建。

`apps/desktop/electron-builder.yml` 已整目录复制 `../app/dist-word-addin` 为 `word-addin-dist`，WPS 子目录可沿用该规则；不要再新增一个重复 `extraResources`。独立服务部署时，`--word-addin-dist` 仍指向包含 Word 根入口和 WPS 子目录的完整目录。

加载项根 URL 使用**该实例真实监听地址**，推荐沿用 Office HTTPS 入口：

```text
https://localhost:<实际 Office 加载项 HTTPS 端口>/word-addin/wps/
```

现有默认 HTTPS 端口是 `47443`，但运行配置可以改变它；安装者以本机服务日志或配置为准。若使用普通服务的 loopback HTTP 监听入口，则应填它的实际 HTTP 端口，不能把 Office HTTPS 端口写成 HTTP。`localhost`、`127.0.0.1`、协议和端口变化都会改变 origin，相应凭据不能混用。

### 只有 WPS 的机器

现有桌面 Office 设置尚无 WPS 一键安装按钮。维护者可以复用 [Word 加载项 standalone 服务说明](../../word-addin.md#manual-setup-standalone-cli-server)，在已有开发/发行环境启用 `--word-addin`：

```sh
pnpm dlx office-addin-dev-certs install
pnpm --filter @legalwork/app build:word-addin
pnpm --filter legalwork-server dev -- --workspace <本机案件目录> --word-addin
```

上述为集成者后续启动方式，本任务没有执行构建、安装证书或启动宿主。已有部署证书/已启用的桌面服务可直接复用，不重复安装。`--word-addin-cert`、`--word-addin-key`、`--word-addin-port` 和 `--word-addin-dist` 沿用当前服务配置。启动命令中的案件目录按当前运行环境填写，不涉及个人电脑固定盘符。

## 4. WPS 清单与发布

按 [manifest/README.md](../../../apps/app/src/lexorder/wps-addin/manifest/README.md) 部署 `LexorderWps`，组件类型为 `wps`。将 `.example` 和发布描述中的 `LOCAL_ADDIN_URL` 替换为本次加载项根 URL（保留末尾 `/`）；URL 不含 token、hash 或查询参数。

WPS 官方推荐 publish 模式。维护者在仓库外的隔离发布目录使用官方工具生成安装页，避免生成器覆盖项目源码：

```sh
pnpm dlx wpsjs create LexorderWps
```

选择“文字”和无框架脚手架，进入该生成目录，用上节已构建的 WPS 发布资源替换其示例资源，再执行：

```sh
pnpm dlx wpsjs publish
```

按工具选择在线发布并填写上述真实根 URL。生成的 `publish.html` 及官方 SDK 一并部署；维护者核对发布页的加载项描述与 `publish-config.example.json` 一致。在线安装校验会读取根下的 `index.html`、`ribbon.xml`。不要让 `wpsjs debug` 的另一个开发服务器代替律迹同源 API。工具生成的发布目录是部署资源，不提交到本包源码目录。

官方说明一方面介绍宿主自动生成 `index.html`，另一方面在线发布会验证该 URL，官方 OA 助手也提供纯启动 `index.html`。本包采用后者的在线布局：宿主根页只加载经典 `main.js`，React 页面单独为 `taskpane.html`，不加入 iframe。

`publish.xml.example` 是官方 OA 助手格式的**开发登记**，使用 `enable_dev`；可把其中单条节点合入开发机既有 `publish.xml`，保留其他加载项。它不等于已发布的正式安装包。`jsplugins.xml.example` 仅供已经采用 WPS 二次打包的环境；WPS 从 `12.1.0.16910` 起限制该模式，不让普通用户修改或覆盖 `oem.ini`。完整官方来源见 [SOURCES.md](../../../apps/app/src/lexorder/wps-addin/manifest/SOURCES.md)。

## 5. 本机服务连接

WPS 连接页复用 Word 的协议和 `useWordServerClient()`，但不导入 Word React 入口或 Word shell：

1. `GET /word-addin/bootstrap` 只检查本机服务元信息，不获取 token。
2. 如已有同源 `office_` 凭据，调用 `/whoami` 检查后复用。
3. 首次连接使用本机安装连接码请求 `POST /word-addin/session`，请求头为 `X-Legalwork-Office-Launch`。
4. 只通过 `writeLegalworkServerSettings({ urlOverride: location.origin, token })` 保存返回的 `office_` 凭据，随后 `useWordServerClient()` 提供已有客户端。该设置写入同时清除旧 hostToken；本包不持久保存安装连接码。

现有 `OfficeConnectionService` 强制 loopback 和 exact same-origin；返回 collaborator 凭据，可以调用已有 client 路由，包括 P4、P5C、案件和对话列表。不要新增鉴权白名单、审批或公开读取安装码的路由。

### 安装连接码来源

当前服务 `apps/server/src/office-connection.ts` 的 `loadOfficeConnectionToken(keyPath?)` 使用：

| 启动方式 | 安装连接码文件 |
| --- | --- |
| 指定 `--word-addin-key` | 与该 key 文件同目录的 `office-connection.token`。 |
| CLI 默认 | 当前用户主目录的 `.office-addin-dev-certs/office-connection.token`。 |
| 桌面管理器 | `app.getPath("userData")/office-addin-certs/office-connection.token`。 |

维护者在当前电脑本机交付此连接码，用户只在 WPS 的连接页输入。不要把它写入本包公共静态目录、共享清单、源码、日志、截图或聊天；不用共享 host token 代替它。

已有受信宿主启动流程可调用 `LexorderOpenTaskPaneFromHost({ taskpaneUrl })`，其中 `taskpaneUrl` 指向同源 `taskpane.html#office_launch=...`。这是可选的自动接入，手动连接码足以运行本版；公共 Ribbon 回调仅打开相对 `taskpane.html`。React 消费并移除 hash，宿主缓存中只存 TaskPane ID，不存凭据。普通重开已有窗格不导航，保留表单状态。

## 6. 业务接口与边界

| 功能 | 复用的现有接口/类型 | WPS 行为 |
| --- | --- | --- |
| 案件 | `client.listWorkspaces()` / `LegalworkWorkspaceInfo` | 用户选实际案件，路径优先用 `contentPath`，再用 `path`。 |
| 对话 | `client.listSessions(workspaceId, { roots: true, limit: 100 })` | 只选真实对话；没有对话时引导到律迹新建后刷新，不造 sessionId。 |
| 模板目录 | `listDraftingTemplates` / `DraftingCatalog` | 模板、版式、字段和 prefill 都由 P4 提供。 |
| 模板生成 | `createDocumentDraft` / `DocumentDraftInput`、`DocumentDraftResult` | 动态嵌套字段，同输入重试复用 draftId，成功后使用本机 `Documents.Open` 打开完整 DOCX。 |
| 套版式 | `POST /lexorder/workspaces/:id/document-restyle` | 先明确保存当前原件，再提交案件内 DOCX 相对路径及 styleId，打开 P4 生成的新副本。 |
| 核引 | `submitCiteCheck` / `CiteCheckInputSchema`、`CiteCheckReport` | 提交当前正文及可选 asOf；沿用 200,000 字符上限，超长不截断。 |
| 误识别/报告 | `updateCiteCheckRow`、`getCiteCheckReport`、`downloadCiteCheckReport` | 沿用 reportId 冲突检查、持久结果和 Excel 导出。 |

### 本包替集成者确定的实现选择

- 版式统一走 P4 的 OOXML 排版，不另写一份 WPS 字体、段落、页边距规则。当前原件须先保存为所选案件内的 DOCX；`.wps`、`.doc`、未保存文档通过 WPS“另存为”转换。本包不弹确认框、不覆盖原件为排版结果。
- 模板填表是确定性的人工输入/案件预填，不新增 AI 生成调用；沿用 P4 默认 `generatedByAi=false`。保留服务器返回的标识/字体/警告。法律内容及 `status: draft` 继续使用已有模板和法源，不复制法律数据。
- 原生适配层提供与 Word 同形的读取/插入接口；UI 本次的模板交付使用完整文件打开，避免把表格、版式或 AIGC 元数据简化成纯文本插入。选区插入接口在宿主支持时保留修订痕迹并恢复原修订开关。
- 当前正文通过 CRLF/CR、手动换行和表格标记归一后提交，保留字符边界映射。结果绑定文档身份、原文与正文起点；定位前完整核对快照，并比对最终 WPS `Range.Text`，防止因重复引文或编辑后偏移选择错处。分页符/空段口径与 P5C `plainParagraphs` 一致。
- 本入口只读主文档正文，页眉、页脚、批注、脚注和尾注不包含在内。读取历史报告不伪造当前文档绑定；需重新核对后才能定位。
- 三个面板复用现有 UI 组件和 `--lw-*` 主题，中文文案置于本包，不改公共 i18n。底部显示发送目标和数据范围，不增加数据外发审批门槛。
- 切换工具保留表单和结果；隐藏面板完成时只保存结果，不抢占当前 WPS 文档。切案件或案件目录变化会重建工具状态；旧请求仍属于发出时的案件，卸载后不自动打开旧产物。

## 7. 帮助注册：逐个共享文件的插入位置

### 7.1 `scripts/help-docs.mjs`

在 `generateHelpScreens(root = repoRoot)` 中，传给 `JSON.stringify` 的对象里找到 `panels` 数组，在现有 `project-field-settings` 项之后追加以下对象，保留当前所有元素：

```js
{ id: "lexorder-wps-addin", guide: "19-wps-addin.md", source: "apps/app/src/lexorder/wps-addin/wps-addin-root.tsx" },
```

当前 `helpDocFiles()` 已遍历 `docs/user-guide-zh/*.md`，新手册会自动进入 `references/19-wps-addin.md`；不要按 P6 旧片段再替换此函数。

### 7.2 `docs/user-guide/index.md`

在 `How do I use LegalWork inside Word, Excel or PowerPoint?` 那一行之后追加：

```md
| How do I use Lexorder templates, formatting and citation checks in WPS Writer? | [WPS 文字加载项](../user-guide-zh/19-wps-addin.md) |
```

### 7.3 `docs/user-guide/screens.md`

在主导航/项目页面表的 mainland cite-check 行附近追加以下**独立宿主入口**行，不把它写成桌面设置中的安装按钮：

```md
| WPS 文字 > 律迹 > 律迹侧边栏 | Select a matter and use templates, document formatting and current-body citation checks | [WPS 文字加载项](../user-guide-zh/19-wps-addin.md) |
```

### 7.4 `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md`

在主题表的 `Word, Excel or PowerPoint add-ins` 行之后追加：

```md
| WPS 文字加载项、安装启用、本机连接码、选模板、套版式与 WPS 正文核引 | [19-wps-addin.md](references/19-wps-addin.md) |
```

### 7.5 `docs/lexorder/registration-points.md`

末尾追加下段，具体行号由集成者完成共享文件修改后填入：

```md
## LW-P9B-W · WPS 加载项接线

| 文件 | 用途 |
| --- | --- |
| `apps/app/package.json` | 注册 WPS 独立构建/开发/类型检查；Word 先构建，WPS 后构建。 |
| `scripts/help-docs.mjs` | 登记 WPS 独立宿主面板与中文帮助的屏幕映射。 |
| `docs/user-guide/index.md`、`docs/user-guide/screens.md` | 用户手册入口和 WPS 位置。 |
| `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md` | WPS 问题路由到 `19-wps-addin.md`。 |
| `docs/user-guide/screens.json` | 由帮助生成器更新屏幕清单。 |

WPS 源码及清单位于 `apps/app/src/lexorder/wps-addin/`。静态资源部署到现有 `/word-addin/wps/`；沿用 Word 本机连接与 P4/P5C 业务接口，没有新增后端路由或工具注册。详见 `integration/INTEGRATION-P9BW.md`。
```

上述接线之后，由负责集成的对话在允许执行文档生成时运行 `pnpm docs:generate` 与 `pnpm docs:check`，提交实际生成的 `docs/user-guide/screens.json`。本包受“只新增、只 typecheck、不跑测试”约定限制，没有修改或生成这些共享文件。

## 8. 核查记录与待宿主确认事项

本包在云端以 GitHub 插件读取 main 的源码快照，直接 git clone 因没有私有仓库终端凭据失败；提交使用 GitHub 原子 tree/commit 与 main ref 的期望 head 检查，避免覆盖并行包。

已读取参考仓库 `zaenzhang/LexOrder` 的 README 架构说明；本包直接复用 Lexorder-lw 已有 Word、P4 和 P5C 接口，没有另移植参考仓库的业务逻辑。

已对新增 TypeScript/TSX 和实际依赖闭包运行严格 `tsc --noEmit`（继承应用 `strict: true`，未用假的接口声明替代现有客户端），初次与最终复查均为 0 错误。提交前又以 main 的 `9b9f02b9bbf3c46f135dbce1ffd9ab554a68a0b8` 刷新客户端及发生变化的共享类型/语言依赖，最终文件再次通过相同检查，退出码 0。用于复现的仓库内命令：

```sh
pnpm --filter @legalwork/app exec tsc --noEmit -p src/lexorder/wps-addin/tsconfig.json
```

云端下载快照的实际检查命令为 `pnpm exec tsc --noEmit -p ../Lexorder-lw/apps/app/src/lexorder/wps-addin/tsconfig.json`；仅在独立临时目录安装检查所需的既有依赖，通过链接解析真实源码，未修改仓库 package/lockfile。检查器 TypeScript 5.9.3 符合仓库 `^5.6.3` 范围。

两轮静态通读覆盖：原生 API 与 Word 函数形状、真实导入路径、模板嵌套字段与稳定重试、案件内容根、保存/打开失败、正文位置/快照、同源连接凭据、清单相对路径、构建先后顺序及中文手册按钮。未运行测试（包括单测），未运行构建、文档生成、WPS 安装或桌面操作。

集成者接入后，在目标 WPS 环境人工核验：

1. 安装页启用后出现「律迹」功能区；四个静态入口和资产正确加载，重复打开复用 TaskPane。
2. 首次连接、服务重启、错端口/协议、清除存储等状态有明确中文反馈；正式发布清单不含凭据。
3. 案件预填与嵌套表单可用；生成的完整 DOCX 能打开；打开失败后能单独重试，文件路径一直可查。
4. 当前 DOCX 保存成功后套版式产生新副本，案件外/只读/未保存/非 DOCX 有明确说明；目标机器字体、表格、分页和打印预览按 P4 的现有要求核验。
5. 合成正文中的重复引用、空段、表格、换页、中文及补充平面字符定位正确；修改/切换文档后不会选择过期坐标。
6. 核引的三态、版本日期、差异、草稿来源、误识别、旧报告和 reportId 冲突口径一致；Excel 下载是否被目标 WPS WebView 支持须现场确认。

宿主安装包是否提供桌面 JS 加载项、内嵌浏览器对 ES2022/现有 React 依赖的支持、证书信任、字体解析和下载行为无法由 TypeScript 检查证明。本包不声称完成真实 WPS 验收，也不声称支持在线 WebOffice、WPS 表格/演示或所有个人版/旧版客户端。

