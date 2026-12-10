# Lexorder Windows x64 本地试用发行

## 当前构建与验证

Windows x64 使用 `node scripts/lexorder/package-trial.mjs --version 0.1.0-trial.3`，每次显式选择一个尚无交付目录的版本。旧的 `0.1.0-trial.2` 交付保留。先加 `--prepare-only` 可仅核验固定生产引擎、单平台归档和 Bun。完整命令执行三端类型检查，调用既有生产构建链，并以 `--publish never` 生成未签名 NSIS 安装器。

打包后按实际文件更新下表，保存当前分支、提交、工作树与合并状态，不要求存在未完成的合并。源码快照和构建记录位于同级 `source-review/`。随包合成案固定 12 个文件，包含五份证据原件和独立送达练习的判决书、回证。通用法域资源从基础 Electron 配置继承，样例由 Lexorder 白名单单独加入。

安装器的 Electron 和服务端运行目录排除 `*.test.*`，源码测试仍保留在仓库。封包检查另外列出并拒绝任何混入这些目录的测试文件，同时继续核对运行模块和共享类型引用；不能通过忽略测试中的开发期引用来放行安装器。

出包只证明本次类型检查、构建和封包检查通过。运行 `node apps/desktop/scripts/packaged-startup-regression.mjs <本次win-unpacked/Lexorder.exe的绝对路径>` 可在新建临时用户配置中启动实际应用、界面和内嵌引擎，并核对自动更新仍关闭。五步业务路径可在构建服务端后运行 `node scripts/lexorder/accept-practice.mjs --out <新的绝对输出目录>`；它使用合成材料和真实本机 HTTP、Node 工作线程，不调用模型、Office、Rust 或外部服务。界面逐项操作、实际安装和升级、Word/WPS 宿主、OCR 与商业 MCP 分别按实际结果签收。持续验收见 [本机验收账本](acceptance/ACCEPTANCE-20261207.md)。

## 已登记产物

<!-- trial-artifact:start -->

| 本次产物 | 实际记录 |
| --- | --- |
| 版本 | 0.1.0-trial.5；Windows x64 NSIS；未签名 |
| 安装器 | lexorder-win-x64-0.1.0-trial.5.exe |
| 大小 | 739,826,195 字节 |
| SHA-256 | `50879dec6b079f952d4e68d5efd6edcddbe823cab32fd4c16468f855aff4ecb0` |
| 交付目录 | `apps/desktop/dist-electron/lexorder-trial-0.1.0-trial.5/delivery/` |
| 三端 typecheck | app、server、desktop 均退出 0；记录 source-review/typecheck-results.json 和对应日志 |
| 封包检查 | 静态通过；42 个助手工具、阶段服务和固定 12 文件样例齐全；未执行应用 |
| 源码状态 | codex/finish-local-20261208@f7b96a0820c2088db280a6bc6b394cddb6c17297；worktree-changes；此命令不提交或推送 |

<!-- trial-artifact:end -->

## 0.1.0-trial.2 的历史实施说明（2026-12-06）

该轮完成 LW-3T-R1 的 1 阻塞 / 4 应修，以及 R2 的 3 应改 / 1 建议；接入 P2、P4、P5、P5C、P6。完整范围、逐项审查状态和该版产物身份保留在 [VERIFICATION.md](VERIFICATION.md)，后续出包不重写这份历史记录。当时 main 已 fetch 并无冲突地合入五个云端提交，保留待提交合并和本地修改，未 commit、push、运行测试、上传或外发。后续本地行为验证以验收账本为准。

## 发布说明

GitHub Release 的描述面向使用者，写法和各版本的正文见 [release-notes/](release-notes/README.md)。

## 交付内容与手工核对

交付目录包含安装器、first-trial-guide.md、VERSION.json、SHA256SUMS.txt 和固定文件清单的 trial-case；给张的源码及执行记录位于同级 source-review。安装器未签名，自动更新源为空。保持首轮五份材料原顺序，只编辑名称/证明目的，保存并重开后导出；第二轮把来源文件 05-交付现场示意（合成）.png 移至第二位，再核对 1–2、3、4–6、7、8。其他添加/移除/排序练习放在两轮之后。

静态检查、typecheck 和构建结果与具体产物一并登记；普通入口、持久化、两轮实际出件、Word/WPS 整篇渲染、干净 Windows 安装启动及新增五阶段的业务验收仍等张核对。

## 重现打包

运行 `node scripts/lexorder/package-trial.mjs --version 0.1.0-trial.3`。生产 manifest 和 Windows x64 固定；成功后更新本文的产物区、交付 `VERSION.json` 和 `SHA256SUMS.txt`，保留旧版 VERIFICATION。仅在界面源码未变时，可在用 `scripts/ci/portable-assets.mjs seal` 留存已构建输出的摘要后，显式传 `--reuse-verified-ui`，由原构建链核对 HEAD、环境和输出摘要再复用；默认仍全量重建。已有完成的同版本 delivery 会拒绝覆盖。

服务端共享校验器统一由 lexorder/schema.ts 内联成 JavaScript，安装包运行时不依赖开发期 @legalwork/types。构建子进程使用 8 GiB Node 堆上限，清空可选 SQLite 缓存测试和签名环境变量；不会运行测试或发布。按 v3，界面、Word/WPS 和干净机器核对仍交张执行。

## 生产引擎来源

本次使用上游 `eigenweltlabs/legalwork@6169cb9949920ed8fbe9d441b90af26270720027` 的 [生产构建记录](https://github.com/eigenweltlabs/legalwork/actions/runs/47365656867/job/145154946333)。独立日志固定完整十二目标 manifest 的 SHA-256 为 `02a4f181bce257dbb77fa3692841fe1c6643d9de73b70ff6c4673825b6b27072`。本机只接收其中 `windows-x64-baseline` 的归档，并保留完整 manifest 身份和实际接收的单目标范围。

当前仓库 `0ca10ced` 仅修复了本地构建时的 Windows 目录符号链接，导致本地 `build/candidate.mjs` 摘要与上游生产者不同。`build/production-handoff.json` 显式固定上述 manifest、生产者提交及双方包装脚本摘要；只有当前已审阅消费端脚本和这个精确生产包对应时，才核对其生产者脚本。其他输入和任意其他包仍按当前构建源核对，消费端脚本再变时也会要求重新核对。该声明纳入本地准备身份。没有修改 manifest、回退生产模式或取消来源、归档成员、二进制和签名校验。

## trial.3 隔离配置启动验证

完整打包及静态检查通过后，使用本版本 `win-unpacked/Lexorder.exe` 运行 `packaged-startup-regression.mjs`，退出 0。实际渲染器与所选生产 OpenCode 引擎启动，自动更新关闭，案件元数据无引擎凭据。日志和检查范围在同级 `source-review/packaged-startup.log` 与 `packaged-startup.json`。此项覆盖解包后的新配置启动；安装、升级及真实业务界面按验收账本继续签收。
