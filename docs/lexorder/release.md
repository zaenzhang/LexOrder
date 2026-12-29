# Lexorder Windows x64 本地试用发行

## 当前构建与验证

Windows x64 使用 `node scripts/lexorder/package-trial.mjs --version 0.1.0-trial.10`，每次显式选择一个尚无交付目录的版本。旧交付保留。先加 `--prepare-only` 可仅核验固定生产引擎、单平台归档和 Bun。完整命令执行三端类型检查，调用既有生产构建链，并以 `--publish never` 生成未签名 NSIS 安装器。

打包后按实际文件更新下表，保存当前分支、提交、工作树与合并状态，不要求存在未完成的合并。源码快照和构建记录位于同级 `source-review/`。随包合成案固定 12 个文件，包含五份证据原件和独立送达练习的判决书、回证。通用法域资源从基础 Electron 配置继承，样例由 Lexorder 白名单单独加入。

安装器的 Electron 和服务端运行目录排除 `*.test.*`，源码测试仍保留在仓库。封包检查另外列出并拒绝任何混入这些目录的测试文件，同时继续核对运行模块和共享类型引用；不能通过忽略测试中的开发期引用来放行安装器。

出包只证明本次类型检查、构建和封包检查通过。运行 `node apps/desktop/scripts/packaged-startup-regression.mjs <本次win-unpacked/Lexorder.exe的绝对路径>` 可在新建临时用户配置中启动实际应用、界面和内嵌引擎，并核对自动更新仍关闭。五步业务路径可在构建服务端后运行 `node scripts/lexorder/accept-practice.mjs --out <新的绝对输出目录>`；它使用合成材料和真实本机 HTTP、Node 工作线程，不调用模型、Office、Rust 或外部服务。界面逐项操作、实际安装和升级、Word/WPS 宿主、OCR 与商业 MCP 分别按实际结果签收。持续验收见 [本机验收账本](acceptance/ACCEPTANCE-20261207.md)。

## 已登记产物

<!-- trial-artifact:start -->

| 本次产物 | 实际记录 |
| --- | --- |
| 版本 | 0.1.0-trial.10；Windows x64 NSIS；未签名 |
| 安装器 | lexorder-win-x64-0.1.0-trial.10.exe |
| 大小 | 585,451,132 字节 |
| SHA-256 | `4bd5cf9e1a3e68e273e2c5d9aef237a5f6ec9a116c78509e7b1b668c2c27d526` |
| 交付目录 | `apps/desktop/dist-electron/lexorder-trial-0.1.0-trial.10/delivery/` |
| 三端 typecheck | app、server、desktop 均退出 0；检查记录从原日志和后续成功阶段恢复，未补造原执行起止时间；记录 source-review/typecheck-results.json 和对应日志 |
| 保留文件校验 | 仅验证本次重新组装；原构建前基线未持久化，构建期间保留文件是否变化未核验。记录 source-review/preserved-worktree.json |
| 封包检查 | 静态通过；42 个助手工具、阶段服务和固定 12 文件样例齐全；同字节完整包在独立短目录真实启动通过 |
| 应用运行源码 | `ff22351f5d70be42eeffe1c0cdcc3b88c5bd0fe9`；之后仅修测试、检查与组装脚本及文档，现有安装器未重建 |
| 源码状态 | codex/closeout-20261211@a5ab31c9c52dc806e22645374f25187bbf7f7455；worktree-changes；此命令不提交或推送 |

<!-- trial-artifact:end -->

## 云端出包（0.1.0-trial.11 起）

在 GitHub Actions 手动运行 `lexorder-windows.yml` 和 `lexorder-macos.yml`，填同一个版本号，`release_tag` 留空。两个安装包都通过“Verify packaged startup”后，在构建所用的提交上建标签 `lexorder-v<版本>`，上传安装包和 `SHA256SUMS.txt`，再用 [release-notes/](release-notes/README.md) 里的正文发布。上表是 trial.10 的本机构建记录，之后各版本的产物以 [Release](https://github.com/zaenzhang/LexOrder/releases) 为准。

## 0.1.0-trial.10 隔离验收

2026-12-11 用合成配置和材料通过 dev 脚本检查：首页、设置入口、实际切换简体中文、跨页面保留语言、办案工具、事实时间线完整空状态及文件页；1440×1000 视口已视检，无运行时错误、失败 HTTP 状态或 Vite 错误覆盖层。页面切换取消的活动记录和流请求单独记录，不计成功请求。

已构建的 Windows 完整包复制到独立短目录，2,307 个文件、1,511,023,780 字节及 EXE、ASAR、引擎摘要全部一致；使用 `packaged-startup-regression.mjs` 验证实际渲染器控制注册、服务器、`2.1.4-legalwork.http-policy.7` 引擎启动，自动更新关闭且项目元数据不含引擎凭据，退出 0。原工作树下引擎普通 Win32 路径长 262 字符，启动报 ENOENT；同文件的扩展路径和 158 字符短路径均成功。本轮未修复产品长路径限制。

本轮未执行安装器覆盖安装、升级、真实模型调用、外部邮件投递或原生 Word/WPS 宿主验收。Windows 包仍未签名，macOS 包的云端构建与启动结果、最终发布资产以 [Release](https://github.com/zaenzhang/LexOrder/releases) 为准。更多范围及未通过项见 [验收账本](acceptance/ACCEPTANCE-20261207.md)。

## 0.1.0-trial.2 的历史实施说明（2026-12-06）

该轮完成 LW-3T-R1 的 1 阻塞 / 4 应修，以及 R2 的 3 应改 / 1 建议；接入 P2、P4、P5、P5C、P6。完整范围、逐项审查状态和该版产物身份保留在 [VERIFICATION.md](VERIFICATION.md)，后续出包不重写这份历史记录。当时 main 已 fetch 并无冲突地合入五个云端提交，保留待提交合并和本地修改，未 commit、push、运行测试、上传或外发。后续本地行为验证以验收账本为准。

## 发布说明

GitHub Release 的描述面向使用者，写法和各版本的正文见 [release-notes/](release-notes/README.md)。

## 交付内容与手工核对

交付目录包含安装器、first-trial-guide.md、VERSION.json、SHA256SUMS.txt 和固定文件清单的 trial-case；给张的源码及执行记录位于同级 source-review。安装器未签名，自动更新源为空。保持首轮五份材料原顺序，只编辑名称/证明目的，保存并重开后导出；第二轮把来源文件 05-交付现场示意（合成）.png 移至第二位，再核对 1–2、3、4–6、7、8。其他添加/移除/排序练习放在两轮之后。

静态检查、typecheck 和构建结果与具体产物一并登记；普通入口、持久化、两轮实际出件、Word/WPS 整篇渲染、干净 Windows 安装启动及新增五阶段的业务验收仍等张核对。

## 重现打包

运行 `node scripts/lexorder/package-trial.mjs --version 0.1.0-trial.10`。生产 manifest 和 Windows x64 固定；成功后更新本文的产物区、交付 `VERSION.json` 和 `SHA256SUMS.txt`，保留旧版 VERIFICATION。仅在界面源码未变时，可在用 `scripts/ci/portable-assets.mjs seal` 留存已构建输出的摘要后，显式传 `--reuse-verified-ui`，由原构建链核对 HEAD、环境和输出摘要再复用；默认仍全量重建。已有完成的同版本 delivery 会拒绝覆盖。

服务端共享校验器统一由 lexorder/schema.ts 内联成 JavaScript，安装包运行时不依赖开发期 @legalwork/types。构建子进程使用 8 GiB Node 堆上限，清空可选 SQLite 缓存测试和签名环境变量；不会运行测试或发布。按 v3，界面、Word/WPS 和干净机器核对仍交张执行。

## 生产引擎来源

本次使用上游 `eigenweltlabs/legalwork@6169cb9949920ed8fbe9d441b90af26270720027` 的 [生产构建记录](https://github.com/eigenweltlabs/legalwork/actions/runs/47365656867/job/145154946333)。独立日志固定完整十二目标 manifest 的 SHA-256 为 `02a4f181bce257dbb77fa3692841fe1c6643d9de73b70ff6c4673825b6b27072`。本机只接收其中 `windows-x64-baseline` 的归档，并保留完整 manifest 身份和实际接收的单目标范围。

当前仓库 `0ca10ced` 仅修复了本地构建时的 Windows 目录符号链接，导致本地 `build/candidate.mjs` 摘要与上游生产者不同。`build/production-handoff.json` 显式固定上述 manifest、生产者提交及双方包装脚本摘要；只有当前已审阅消费端脚本和这个精确生产包对应时，才核对其生产者脚本。其他输入和任意其他包仍按当前构建源核对，消费端脚本再变时也会要求重新核对。该声明纳入本地准备身份。没有修改 manifest、回退生产模式或取消来源、归档成员、二进制和签名校验。

### 0.1.0-trial.11 起的引擎包

trial.10 用的归档已过期。trial.11 改用上游从同一配方重新构建的引擎包：[生产构建记录](https://github.com/eigenweltlabs/legalwork/actions/runs/47858856029/job/146767439033)，完整 manifest 的 SHA-256 为 `7c7288d3477a6acc0fceebc703d8cd28342b25cbe0be29bdcb207f077c79ffde`，取自上游构建日志，与下载文件一致。引擎版本、源码提交、补丁和编译器都没有变。云端出包从上游最近一次发布的副本下载，仍按这个摘要核对。本机出包或开发时，要把新的归档放进 `.cache/lexorder-trial/production-windows-x64/` 再准备一次。

## trial.3 隔离配置启动验证

完整打包及静态检查通过后，使用本版本 `win-unpacked/Lexorder.exe` 运行 `packaged-startup-regression.mjs`，退出 0。实际渲染器与所选生产 OpenCode 引擎启动，自动更新关闭，案件元数据无引擎凭据。日志和检查范围在同级 `source-review/packaged-startup.log` 与 `packaged-startup.json`。此项覆盖解包后的新配置启动；安装、升级及真实业务界面按验收账本继续签收。
