
# LW-BRAND · 用户可见品牌残留集成方案

> 接收方：集成对话「执行LW INT4」。状态：分段进行中；本节桌面方案已完成，后续追加 UI、帮助、服务端/时区。
>
> 依据 [BRAND-RESIDUE.md](../review/BRAND-RESIDUE.md)，基线 `6284f44d98e7e7367c5a78664f96558800fadaa2`。本任务仅提交方案，以下源码修改和验收均**未执行**。

## 1. 约定及现有接点

本文件只针对审计 (a) 类的显示名称、用户操作目的地、安装/导出元数据和时区行为。包名、IPC、工具名、HTTP 头、稳定数据格式、旧状态和版权保留在审计 (b)/(c) 清单，不纳入品牌替换。当前没有通用 brand flag；下文“新增覆盖字段/资源”均是待集成的设计，不能当作现成 API。

- 桌面优先使用 `apps/desktop/electron/lexorder-distribution.mjs` 和 `electron-builder.lexorder.yml`；原 `LEGALWORK_*` 配置键可继续复用。
- UI 优先沿 `ShellConfig` / 组织 branding 及现有 i18n 查找接点覆盖；保留用户与组织自定义优先级。
- 已有 `lexorderFlags.subscription=false`、`telemetry=false` 不因改品牌而打开；补遗漏的推广入口只接已有开关。
- 下载、支持、签名、OAuth 名称取真实已配置的目标或主体。没有已发布 Lexorder 地址时，使用已有不可用状态/本地帮助/本地导出；不得编造域名、邮箱、发行账户或证书。
- 不新增门禁、确认弹窗或白名单。已有权限和工单对话仅按对应条目纠正现有文本或目标，数量和行为不因品牌任务增加。
- 共享文件的实际接线交集成者，并由其更新 registration-points；本任务没有修改任何共享文件。

## 2. 桌面、安装与发行：D01–D10

| 对应 ID | 最小替换/覆盖方案与接点 | 保持的行为 | 集成后核对（未执行） |
| --- | --- | --- | --- |
| D01 | 在现有发行配置中形成统一的 feed/repository/assetPrefix 结果；让 `main.mjs` 的发布页和 architecture-download 与 `updater.mjs` 使用同一结果。空配置走 `architecture.mjs:51-72` 已有 unavailable 分支；feed-only 不偷偷拼上游 GitHub 回退。 | 保留上游发行代码的 fallback，Lexorder 路径不选它；不把私有源码仓库当公开安装源。 | 空配置、独立 feed、feed+repository，分别核对 stable/prerelease/alpha 与 CPU 架构下载、发布页、资产名前缀。无自动/手动路径回到上游安装包。 |
| D02 | 在 `electron-builder.lexorder.yml` 补 `mac.extendInfo` 四项权限说明；用 overlay 的 `extraMetadata` 或现有发行配置覆盖产品描述和真实维护联系人。无需重写上游 package.json author。 | 原许可/作者归属、真实证书 issuer、现有权限用途描述保留。 | 查看打包后的 Info.plist、Windows 文件属性/安装器和包描述，应用名与系统权限项一致。未签名包不能宣称已签名。 |
| D03 | `main.mjs` / `runtime.mjs` 已有 APP_NAME 或发行名可用处直接参数化；其余显示错误由小范围品牌资源导出覆盖。 | 不对用户文档、第三方异常或所有字符串做 replaceAll；IPC/错误码不变。 | 合成启动失败、缺引擎、退出和断连场景，标题与正文不再把本产品称 LegalWork。 |
| D04 | 支持导出新文件名改用 `lexorder-support-*` / `lexorder-diagnostics-*`，标题用产品显示名；改 `support-bundle.mjs` 与 `main.mjs:404` 配套派生逻辑。 | header、format、schemaVersion 和采集内容原样兼容；不改变上传行为。 | 本地保存框默认名、导出文本头一致；旧诊断消费者仍可读取新文件。 |
| D05 | 沿原生 HUD 既有初始化/状态数据带入显示名；英/德/中文文案采用同一品牌资源。录音请求和模型不兼容错误可使用等义无品牌表达。 | 不改变音频、模型格式检测或权限请求。 | 录音 HUD 打开、断连、不兼容模型三个分支；真实技术名称和错误含义仍准确。 |
| D06 | 给既有宿主动作标题、Automation 恢复、Office/Actaport/电脑操作错误提供当前产品名。 | 不新增任何权限询问、确认步骤或检查名单；保留第三方真实名称。 | 当前动作数量和流程一致；用户能按说明在系统中找到实际安装的应用。 |
| D07 | 在新安装证书生成配置上提供 Lexorder subject；OpenSSL 和 WebCrypto 两路径共用。卸载显示语句覆盖产品名，同时让既有卸载逻辑识别本发行新证书与已有旧证书。 | 不重写存量证书、不更改 registry GUID/旧文件名/指纹，不借品牌任务重建证书。 | 新安装证书显示、旧安装继续识别、两代证书的正常卸载均核对；只验显示不足以认定迁移完成。 |
| D08 | 只将会对用户/助手显示的自有错误说明引到共用品牌资源，或改为清楚的无品牌错误。 | 浏览器 origin、鉴权、连接机制、目录和类名不变。 | 浏览器断连、控制 API、状态目录错误仍有相同错误码和恢复方式。 |
| D09 | 新增 Lexorder 发布包装/配置，使用 `package:lexorder` 的现有 overlay；发布正文、平台下载、资产与更新源共用实际发行参数，保留上游 workflow 供来源参考。 | 不启动工作流、不发布 release、不冒用/改名上游签名账户。当前没有公开站点时只用实际上传资产链接。 | 先静态检查生成标题/正文/配置；真正发布时核对产物、feed、校验文件和证书主体一致。 |
| D10 | Lexorder 专用反馈入口对应表单使用“律迹 / Lexorder”和实际版本入口；有公开支持目标时才让用户前往。 | 保留 OpenCode 等真实依赖名称；不代用户提交 issue。 | 打开表单能判断反馈对象和版本位置，不引导到上游作为默认本产品客服。 |

## 进度（只追加）

- 2026-12-07 · 阶段 2：桌面/安装/发行 D01–D10 方案与未执行验收步骤完成；下一步追加 UI、帮助、服务端/时区，同审计 ID 一一对应。
