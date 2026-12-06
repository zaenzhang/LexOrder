# 律迹 WPS 文字加载项：清单与发布

任务：LW-P9B-W。此目录是桌面 WPS JS 加载项的发布资源；React 侧边栏入口在上一级 `taskpane.html`。本次只新增文件，构建入口和静态文件复制由 [INTEGRATION-P9BW.md](../../../../../../docs/lexorder/integration/INTEGRATION-P9BW.md) 接入。

## 发布布局

集成者将 `index.html`、`main.js`、`ribbon.xml` 复制到 `apps/app/dist-word-addin/wps/`，并将上一级 React 入口构建为同目录下的 `taskpane.html`。其脚本、样式等构建资源也应能够在此静态根下访问。

| 文件 | 用途 |
| --- | --- |
| `index.html` | 宿主启动页，只加载经典脚本 `main.js`。 |
| `main.js` | 注册 Ribbon 回调；按当前文档复用任务窗格 ID，并在原窗格销毁后重新创建。 |
| `ribbon.xml` | 在 WPS 文字增加“律迹 → 律迹侧边栏”。 |
| `publish.xml.example` | 官方 OA 助手格式的本机开发登记样例。 |
| `jsplugins.xml.example` | 已采用 WPS 二次打包方式的集成方使用的在线清单样例。 |
| `publish-config.example.json` | 官方 `WpsAddonMgr` / `wpsjs publish` 发布页面使用的加载项描述数据。 |
| `SOURCES.md` | 核对过的官方文档、API 签名和兼容性范围。 |

`LOCAL_ADDIN_URL` 必须替换为**当前律迹实例实际的加载项服务地址**，协议、主机名和端口完整保持一致，保留末尾 `/`。现有 Office / Word 专用监听使用 HTTPS，其形式为：

```text
https://localhost:<实际 Office 加载项 HTTPS 端口>/word-addin/wps/
```

如果集成者选择复用普通主服务的 HTTP 静态处理器，使用的是另一个实际监听端口：

```text
http://127.0.0.1:<实际普通服务 HTTP 端口>/word-addin/wps/
```

不能把 Office 专用 HTTPS 端口填进 HTTP 地址，也不能将 `localhost`、`127.0.0.1` 随意互换。侧边栏凭据按 origin 保存，协议、主机名或端口变化都会变成不同源；连接时应重新走该来源的会话交换，不能把另一来源的存储或凭据当作可直接通用。清单地址、侧边栏、`/word-addin/session` 与后续业务请求应使用同一来源。

不要把示例占位符作为真实 URL；不要另猜一个端口。复用现有 Word 加载项静态处理器，不能把普通 Web 应用的 SPA 回退页当作 `index.html`、`main.js` 或 `ribbon.xml` 返回。`taskpane.html` 是 WPS 原生任务窗格加载的页面，不加 iframe。

## 安装和发布方式

### 默认：publish 模式

WPS 当前官方推荐 `wpsjs publish`。官方 `wpsjs` 工具负责生成与当前宿主版本匹配的安装页面，浏览器打开安装页面并启用加载项后，在当前用户的 `jsaddons` 目录写入 `publish.xml`。

集成者应在隔离的发布工作目录准备已构建的加载项资源，使用项目约定的 pnpm 调用 WPS 官方 `wpsjs` 工具完成发布页面生成。不要在仓库共享目录运行 `wpsjs create` 覆盖现有源码。实际构建接入和命令见集成文档。本任务没有执行打包或宿主安装。

将 `publish-config.example.json` 的 `LOCAL_ADDIN_URL` 替换为本次运行地址后，其加载项对象用于生成的发布页面配置（通常是 `curList`），或交给官方 SDK 的 `WpsAddonMgr.verifyStatus(element, callback)`、`WpsAddonMgr.enable(element, callback)`、`WpsAddonMgr.disable(element, callback)`。无需自制 RPC 协议。发布页面及官方 SDK 一并部署；这里不引入运行时远程 CDN 脚本。

在线发布校验会访问加载项根下的 `/ribbon.xml` 和 `/index.html`，因此二者都必须可达。虽然开发说明介绍了宿主自动生成根 `index.html` 的工作方式，官方 OA 助手的在线样例也提供了只加载 `main.js` 的 `index.html`；本目录采用该在线样例的最小启动页形状，React 另用 `taskpane.html`。

### 开发登记样例

开发者可以依据官方 OA 助手样例，将替换好真实地址的 `publish.xml.example` 中**一条 `LexorderWps` 节点**合并到本机 `publish.xml`。已有文件时保留其余加载项；不要覆盖整份登记。官方样例使用 `enable="enable_dev"`，这是开发登记，不代表已经完成正式安装或发布。

官方记录的目录：

| 系统 | 当前用户加载项配置目录 |
| --- | --- |
| Windows | `%APPDATA%/kingsoft/wps/jsaddons` |
| Linux | `~/.local/share/Kingsoft/wps/jsaddons` |

登记、修改或启用后重启 WPS 文字，打开一份文档，再进入“律迹 → 律迹侧边栏”。具体用户步骤见 `docs/user-guide-zh/19-wps-addin.md`。目标 WPS 安装包必须具有加载项功能；本批未在真实 WPS Windows/Linux 客户端中核验。

### 已有 OEM 集成：jsplugins 模式

`jsplugins.xml.example` 只供已经采用 WPS 二次打包的环境使用。WPS 从 `12.1.0.16910` 起限制原有修改 `oem.ini` 的方式；不要把修改 WPS 安装目录、替换 `oem.ini` 当作普通用户的默认安装步骤。正式安装使用上一节的 publish 流程。两种清单中只登记一次同名加载项。

## 本地服务和凭据

XML 与 `publish-config.example.json` 只包含无凭据的加载项根 URL。不得写入 `office_launch`、`office_` 会话凭据或宿主 token，也不得把凭据拼到公开路径或查询参数。

React 入口沿用 Word 本地服务连接方式：通过 URL 的 `office_launch` hash（或入口提供的粘贴输入）取得当前实例的 launch credential，经现有 `/word-addin/session` 交换会话，再使用同源服务。launch credential 由现有私有安装信息来源提供，不新增公开取 token 端点。普通 Ribbon 按钮只打开相对 `taskpane.html`；首次连接由侧边栏处理。

`main.js` 额外暴露宿主可调用的入口，供集成者连接已有的受信启动动作：

```js
LexorderOpenTaskPaneFromHost({ taskpaneUrl });
```

`taskpaneUrl` 由宿主生成，必须指向当前加载项实例同源、同一路径下的 `taskpane.html`，其 hash 可携带当前 launch credential。此函数也接受序列化后的 JSON 参数，符合 WPS 官方外部调用形式；不能借这个入口把原生窗格导航到其他网站或脚本。实际 URL 和凭据只经调用传入，不写进 XML、源码、日志或 pane ID 缓存。React 入口负责消费并移除 hash；单击 Ribbon 重新显示已有窗格时不重新导航，保留已有界面状态。宿主明确重新连接时才调用 `Navigate`。

宿主读取与上一级 `wps.ts` 对齐：现代宿主直接使用 `Application` / `wps`；旧宿主通过 `wps.WpsApplication()` 取得文字对象模型，但 `CreateTaskPane`、`GetTaskPane` 仍在加载项根对象调用，不能错误地把两个对象当成同一个。

缓存按活动文档区分；每次打开时通过文字对象的 `IsObjectValid(document)`（宿主提供时）和加载项根对象的 `GetTaskPane(id)` 检查原对象及窗格。失效条目剔除，切换文档后隐藏其他缓存窗格，再显示当前文档窗格。无法创建时显示中文错误提示，不展示可能含凭据的原始宿主异常。

## 集成后人工核验

这些是交付给集成者的核验步骤，本任务未运行测试或启动 WPS：

1. 加载项根下的 `index.html`、`main.js`、`ribbon.xml`、`taskpane.html` 均返回对应内容；XML 和构建产物无真实凭据。
2. 打开 WPS 文字文档，单击“律迹侧边栏”；再次单击复用原窗格。关闭窗格后再次打开能恢复；销毁原 TaskPane 后再次打开会新建。
3. 同时打开两份文档，分别进入侧边栏；切换后不会把另一份文档窗格当作当前文档复用。对文档“另存为”后可重新打开侧边栏。
4. 首次连接交换成功后使用三个面板；启动凭据不留在地址栏 hash 或持久配置中。重启律迹造成会话失效时，按入口的重新连接流程更新。
5. 无活动文档、原 TaskPane 已销毁、静态地址错误或宿主缺少 JS 加载项 API 时，得到明确错误状态；不能宣称三项文档功能已执行。

