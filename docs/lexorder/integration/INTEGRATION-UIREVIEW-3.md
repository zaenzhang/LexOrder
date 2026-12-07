# LW-UIREVIEW-3 · 共享修改交接（只读）

交接对象：集成对话「执行 LW INT4」。来源：[UI-REVIEW-3.md](../review/UI-REVIEW-3.md)。审查基线：`main@f6ade821f4c89a04dfc490676a029c0603512550`。本文件只给出可落实的共享接点与验收场景，不包含产品代码修改；完整十类界面的问题、行号、严重度与复核边界见主报告。

## 1. IM-02 · 企业应用导入结果打开文件（P3，续 UI2 U-04）

### 当前接点

| 文件:行 | 当前情况 | 集成修改 |
| --- | --- | --- |
| `apps/app/src/react-app/domains/workspace/project-home.tsx:207–218、313` | 邮件/微信已使用 `props.onOpenFile`；企业应用面板只传 `client/workspaceId`。 | 在现有企业应用挂载处传入同一个 `props.onOpenFile`；保留当前案件、服务器和凭据范围。 |
| `apps/app/src/lexorder/notify/apps-section.tsx:295–296、448、462–468` | 公开面板、稳定父层与平台子面板均未接打开文件能力。 | 沿 `NotifyAppsMatterPanel → MatterApps → MatterAppChannel` 传递原类型的回调，不建立新的路径打开通道。 |
| 同文件 `437–440` | 导入成功仅显示 `transcriptPath/sourcePath`。 | 增加共享 Button“打开文字记录”“打开来源文件”，保留路径供核对；按钮所属结果与案件保持一致。 |
| `apps/app/src/lexorder/correspondence/import-result.tsx:52–59、68` | 已有案件相对路径转文件打开描述符的实现。 | 沿用相同合同：kind 为 file、name 取路径末段、path 保持服务端返回的案件相对路径；不自行拼本机绝对路径。 |

打开回调的具体 TypeScript 类型直接复用现有案件页/通信组件约定，不扩大成 `any` 或另造不兼容参数。若父入口没有相应打开能力，应显示真实的不可用原因，不能渲染无效按钮；当前 ProjectHome 已有该能力。

合成复核：导入一页假群消息后分别打开文字记录与来源 JSON；切换案件/服务器/平台后核对按钮仍绑定所属结果，避免把上一案件路径用于新案件。仅验证文件导航，不向真实群发送或读取材料。

## 2. SH-01 · 共享 Switch 普通动效 token（P3）

涉及共享文件 `apps/app/src/components/ui/switch.tsx:17、24`。Root 使用 transition-all，Thumb 使用 transition-transform，两者没有显式时长/曲线 token，Root 也不在 lw-control 共享规则内。

建议在共享组件两层过渡上补现有 `--lw-duration-fast` 与 `--lw-ease-standard`（或项目统一选择的既有曲线），按实际改变的属性收窄 Root 的 transition-all。一次修正覆盖 OA、群机器人、企业应用与引擎面板，不在消费页面复制覆盖规则，不新增主题或动效 token。

**全局减弱动态已存在，不把它报成失效：**

- `apps/app/src/app/index.css:10–11` 引入 tokens 与 design-system。
- `apps/app/src/styles/design-system.css:4–10` 的标准过渡仅覆盖 lw-control/lw-field/lw-sidebar-*。
- 同文件 `130–143` 已用 prefers-reduced-motion 对全部元素和伪元素设近零过渡/动画时长、零延迟与自动滚动。
- `packages/ui/src/styles/tokens.css:162–169` 定义现有时长和曲线。

局部 motion-reduce 分支可作为组件独立使用时的完善项，不计新增缺陷。合成复核：普通/减弱动态两种系统设置、明/暗主题下操作开关，检查滑块、焦点和状态；保持 checked/disabled/onCheckedChange 合同。

## 3. 其他修复的边界与优先顺序

主报告中的页面级修复可以在其各自模块实施。优先处理以下已证实的 P2 组：

| 目标 | 问题编号 | 实施时需保留的合同 |
| --- | --- | --- |
| 草稿、进行中操作与迟到回调的归属 | BIL-01、IM-01、AM-02、AM-05、ARB-01 | 服务器/凭据/案件/账号隔离；保留回执；旧响应只能更新所属会话，不自动重发、不丢弃新草稿。 |
| 当前输入与操作结果相符 | BIL-02、AM-01、WPS-02 | 保留历史结果和旧产物，准确标明所属操作；保留核引逐条草稿与串行保存。 |
| 可选对话范围、中文值、后续焦点、只读恢复 | WPS-01、OA-01、OA-02、AN-01 | 使用既有分页/搜索；仅翻译展示枚举；用户动作才移焦点；刷新不触发外发。 |

CW-01 经交叉复核按 P3 的筛选上下文说明改进处理：详情仍显示正确引用标题/位置，保存正确绑定 selected.id；补“当前条目不在本页/筛选中”和返回动作，不把它当成写错对象，也不因筛选切换丢弃备注草稿。

如采用现有 i18n 键体系新增文案，由集成者集中维护 zh/en/de 共享语言文件；本审查未向这些文件写入内容。程序类型中文映射已见 `arbitration/procedure-fields.tsx:5–10`，不得改变保存的枚举。群消息只翻译系统生成的类型标签，不改原文或来源 JSON。

任务要求继续适用：不增加门禁、确认弹窗、白名单或审批；不把“停止前端等待”写成远端回滚；不以关闭弹窗来清掉执行中回执。已有服务端权限、修订、内容真实性校验保持原有含义。

## 4. 交付与进度

- 2026-12-07：完成 IM-02/SH-01 两处共享接点交接及全部页面修复的合同说明；主报告前五段已推送 main，最后一笔为 `d8a4e7dcf168f4beffd8f279b32344704b69f5fc`。本文件为新增，只读建议全部交给集成者，未修改 project-home、共享组件、语言文件、手册或注册记录。

- 2026-12-07：交叉复核后将 CW-01 从 P2 优先组移出，按 P3 上下文说明处理；原交接创建提交 ae3d856788be3eb4c356c34ca9f074ad474c2556。共享接点与不修改产品代码的边界不变。

## LW-INT9 共享接线完成（2026-12-07）

- IM-02 已随 FIXUI3A 的 `c9cf39068eade4fa9197080bd10e401023a1993c` 接入：案件页向修正版企业应用面板透传原 `onOpenFile`，文字记录/来源文件仍使用案件相对路径合同，无重复打开通道。
- SH-01 在共享 Switch Root/Thumb 使用既有 `--lw-duration-fast` 与 `--lw-ease-standard`；Root 只过渡 background-color、border-color、box-shadow、opacity，Thumb 保留 transform。checked/disabled/RTL/焦点及原 props 合同保留，没有新增 token 或页面级覆盖。
- 第3节页面问题由 FIXUI3A 与 FIXUI3B 的 `4a57c21b9e536c83f35333e9a177e06953610e97` 按原组件合同接入；核引依然按 P3 的选中上下文说明处理，保留逐条草稿和串行保存。
- 当前共享接点无需新路由、工具、客户端参数、翻译键或用户操作步骤。相关业务帮助已随前两项同步；全局减弱动态规则沿用，未将其描述为失效。
- 本轮只进行源码与接线静态核对，未运行测试、类型检查、构建、主题/动效/键盘/辅助技术或真实平台验收。

静态覆盖核对：主报告共22项；FIXUI3A覆盖BIL-01–03、OA-01–02、IM-01–03、AN-01共9项，FIXUI3B覆盖AM-01–05、CW-01、WPS-01–02、ARB-01–02、MJ-01–02共12项，本项补SH-01。没有发现剩余共享接线漏项；这是源码接入覆盖结论，不是运行验收结论。
