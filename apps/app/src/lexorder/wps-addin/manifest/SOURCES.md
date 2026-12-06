# WPS 官方依据与 API 核对

核对日期：2026-12-06。这里只记录桌面 WPS JS 加载项，不混用 WebOffice 在线预览编辑 SDK。外部来源用于接口核对，示例代码没有整段移植。

## 加载项、Ribbon 和发布

1. [WPS 加载项开发说明](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/wps-integration-mode/wps-addin-development/wps-addin-development-instructions)：宿主启动页、`main.js`、`ribbon.xml`；推荐 publish 模式；在线模式校验根下 `ribbon.xml` 和 `index.html`；`jsplugins.xml` 自 `12.1.0.16910` 起受限；Windows/Linux `jsaddons` 位置。
2. [生成首个 WPS 加载项](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/wps-integration-mode/wps-addin-development/generate-the-first-wps-addin)：官方 `wpsjs` 创建/调试工具与 `wps-jsapi` 类型描述包；该页直接链接下面的 OA 助手库。
3. [官方 OA 助手 publish.xml](https://gitee.com/zouyf/wps/blob/master/oaassist/server/wwwroot/publish.xml)：`jsplugins` 根，`jspluginonline` 子节点，`name`、`url`、`install`、`debug`、`enable="enable_dev"`、`type="wps"` 的开发登记形状。
4. [官方 OA 助手 jsplugins.xml](https://gitee.com/zouyf/wps/blob/master/oaassist/server/wwwroot/jsplugins.xml)：在线 `jspluginonline` 及离线 `jsplugin`（`.7z` 地址和 `version`）两种形状。同一加载项不能同时用在线和离线节点。
5. [官方 OA 助手 index.html](https://gitee.com/zouyf/wps/blob/master/oaassist/WpsOAAssist/index.html)：在线加载项根页面仅引入 `js/main.js`。本目录改用同层 `main.js`，React 入口独立为 `taskpane.html`。
6. [自定义功能区概述](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/addin-api/customize-ribbon/overview)：CustomUI 命名空间 `http://schemas.microsoft.com/office/2006/01/customui`；`onLoad` 回调以及 `button.onAction`。
7. [WPS 加载项集成业务系统开发](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/wps-integration-mode/wps-addin-development/wps-addin-integration-business-system-development)：`WpsAddonMgr.verifyStatus(element, callback)`、`enable(element, callback)`、`disable(element, callback)`；对象字段为 `name`、`addonType`、字符串 `online`、`url`。`WpsInvoke.InvokeAsHttp` 可调用加载项中命名的 JS 函数。

## 宿主与任务窗格

| API | 核对结果 | 官方依据 |
| --- | --- | --- |
| `Application` / `wps` | JS Core 默认根对象及其别名；由宿主注入，不是浏览器中直接安装 SDK 就会出现的对象。 | [Application](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/addin-api/Application/obj) |
| `wps.WpsApplication()` | 官方旧版 `wps-jsapi` 类型原件声明此函数返回文字对象模型；同一原件把 `CreateTaskPane`、`GetTaskPane` 定义在 `wps` 根命名空间。因此旧宿主分别获取文档对象和调用加载项根方法。 | [WPS 官方类型包 wps-jsapi@1.0.5 的 index.d.ts 原件](https://app.unpkg.com/wps-jsapi@1.0.5/files/src/index.d.ts)；[官方关于该类型包的说明](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/wps-integration-mode/wps-addin-development/generate-the-first-wps-addin) |
| `Application.ActiveDocument` | 活动文档；无打开文档时会报错。 | [文字 Application](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/Application/obj) |
| `Application.CreateTaskPane(url, title?)` | 返回 TaskPane，失败或宿主 URL 检查未通过时返回 `undefined`。 | [CreateTaskPane](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/addin-api/Application/member/CreateTaskpane) |
| `Application.GetTaskPane(id)` | 参数为数值 ID；没有对应窗格返回 `undefined`。 | [GetTaskPane](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/addin-api/Application/member/GetTaskpane) |
| `TaskPane.ID`、`Visible`、`Navigate(url)` | ID 用于重取；`Visible` 控制显示；`Navigate` 重新载入页面。 | [TaskPane](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/addin-api/TaskPane/obj) |
| `Application.IsObjectValid(object)` | 对已关闭文档等失效原生对象返回 false；必须用调用形式。 | [IsObjectValid](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/Application/member/IsObjectValid) |

官方 [任务窗格概述](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/addin-api/TaskPane/task-pane-overview) 明确说明任务窗格网页可直接访问 WPS 文档；其示例把 `Visible` 设为 true，默认停靠在右侧。因此这里不额外嵌套 iframe，也不假设 Office.js `Word.run` 存在。

## 文档读取、写入和版式

| 操作 | 正确的桌面 API 与范围 | 官方依据 |
| --- | --- | --- |
| 读取当前正文 | `Application.ActiveDocument.Content.Text`；`Content` 只表示主文档文章，不能宣称包含页眉、页脚、批注、脚注等全部文字。 | [Document](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/Document/obj)、[Range](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/Range/obj) |
| 读写选区 | `Application.Selection.Range.Text`；`Range.Text` 可读写，赋值会替换该范围文本。 | [Selection.Range](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/Selection/member/Range)、[Range](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/Range/obj) |
| 按字符范围定位 | `document.Range(Start?, End?)` 返回 Range，再用 `range.Select()`；读取文本经过归一化后，不可直接把其字符串偏移视为宿主原生偏移。 | [Document.Range](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/Document/member/Range)、[Range.Select](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/Range/member/Select) |
| 插入文件 | `range.InsertFile(FileName, Range?, ConfirmConversions?, Link?, Attachment?)`，返回 void；官方描述的 `FileName` 为文件路径和文件名，不保证 base64、浏览器 Blob URL 或含鉴权头的 URL。 | [Range.InsertFile](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/Range/member/InsertFile) |
| 中文字体 | `range.Font.NameFarEast` 可读写，官方推荐以此设置亚洲文字字体。 | [Font.NameFarEast](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/Font/member/NameFarEast) |
| 段落 | `range.ParagraphFormat`；`FirstLineIndent`、段前/段后和 `LineSpacing` 单位为磅；`CharacterUnitFirstLineIndent` 单位为字符。 | [ParagraphFormat](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/ParagraphFormat/obj) |
| 行距 | 先设置 `LineSpacingRule`，再设置需要的 `LineSpacing`；固定行距枚举 `wdLineSpaceExactly=4`，至少为 `3`，多倍为 `5`，单倍为 `0`，1.5 倍为 `1`，双倍为 `2`。 | [LineSpacing](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/ParagraphFormat/member/LineSpacing)、[WdLineSpacing](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/enum/WdLineSpacing) |
| 页面 | `document.PageSetup`；页边距、页宽和页高单位均为磅；按节设置可用 `document.Sections.Item(n).PageSetup`。 | [PageSetup](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/PageSetup/obj) |

范围与文字偏移的复查属于本包适配层的工程要求；表中关于归一化后偏移的说明是依据不同表示形式作出的实现约束，不是 WPS 对二者始终相等的承诺。

### Documents.Open 与保存的完整签名

[Documents.Open 官方文档](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/Documents/member/Open) 给出的参数顺序如下，只有 `FileName` 必选，返回 `Document`：

```text
Documents.Open(
  FileName,
  ConfirmConversions?,
  ReadOnly?,
  AddToRecentFiles?,
  PasswordDocument?,
  PasswordTemplate?,
  Revert?,
  WritePasswordDocument?,
  WritePasswordTemplate?,
  Format?,
  Encoding?,
  Visible?,
  OpenAndRepair?,
  DocumentDirection?,
  NoEncodingDialog?,
  XMLTransform?
): Document
```

`Revert=true` 会丢弃同名已打开文档的未保存修改；业务代码不应默认设置它。`ReadOnly=false` 不会消除文件自身的只读建议。

[Document.Save 官方文档](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/Document/member/Save) 的签名为 `document.Save(): void`，无参数。此前未保存过的文档会由 WPS 显示“另存为”界面。不能把调用返回当作已无交互落盘的证据；保存后应重新读取宿主状态再报告结果。

## 兼容性边界

以上来自桌面加载项和文字对象模型文档。在线 WebOffice 的 `instance.Application` 异步代理、在线文档文件 ID 和 `PasteHtml` 等 SDK 用法没有用于本包。官方资料描述 Windows/Linux 的加载项支持；具体安装包是否带有加载项，以及目标版本对相应属性的实现，需要在宿主中实测。静态浏览器预览没有 `Application` / `wps` 属于正常状态，不能声称已读写 WPS 文档。
