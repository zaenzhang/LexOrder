# Lexorder Windows x64 本地内测

## 0.1.0-trial.2 · 审查修复与五阶段集成（2026-12-06）

本轮完成 LW-3T-R1 的 1 阻塞 / 4 应修，以及 R2 的 3 应改 / 1 建议；接入 P2、P4、P5、P5C、P6。试用重点仍是普通案件首页的证据清单及匹配 Word/PDF。完整范围、逐项审查状态及已核/待核记录见 [VERIFICATION.md](VERIFICATION.md)。

仅现有 main；已 fetch 并无冲突地合入五个云端提交，合入前路径无重叠；保留待提交合并和本地修改。未 commit、未 push、未运行测试、未上传或外发。

<!-- trial-artifact:start -->

| 本次产物 | 实际记录 |
| --- | --- |
| 版本 | 0.1.0-trial.2；Windows x64 NSIS；未签名 |
| 安装器 | lexorder-win-x64-0.1.0-trial.2.exe |
| 大小 | 721,959,827 字节 |
| SHA-256 | `6b77ae79324f66f8fd6abc81c0bf7af0def810c0fba9e7b1219df248a41d6cda` |
| 交付目录 | `apps/desktop/dist-electron/lexorder-trial-0.1.0-trial.2/delivery/` |
| 三端 typecheck | app、server、desktop 均退出 0；记录 source-review/typecheck-results.json 和对应日志 |
| 封包检查 | 静态通过；20 个助手工具、阶段服务和固定 10 文件样例齐全；未执行应用 |
| 源码状态 | main@98f3f7cdd5a8754e907f9452ad94fcd537579408 + 待提交合并 f71573a40c1279b72009c072c55edc28c3287366 + 工作区修改；未 commit/push |

<!-- trial-artifact:end -->

## 交付内容与手工核对

交付目录包含安装器、first-trial-guide.md、VERSION.json、SHA256SUMS.txt 和固定文件清单的 trial-case；给张的源码及执行记录位于同级 source-review。安装器未签名，自动更新源为空。保持首轮五份材料原顺序，只编辑名称/证明目的，保存并重开后导出；第二轮把来源文件 05-交付现场示意（合成）.png 移至第二位，再核对 1–2、3、4–6、7、8。其他添加/移除/排序练习放在两轮之后。

静态检查、typecheck 和构建结果与具体产物一并登记；普通入口、持久化、两轮实际出件、Word/WPS 整篇渲染、干净 Windows 安装启动及新增五阶段的业务验收仍等张核对。

## 重现打包

运行 node scripts/lexorder/package-trial.mjs。脚本固定版本、生产 manifest 和 Windows x64，跑 app/server/desktop typecheck，再沿原 Electron + NSIS 构建链全量重建界面，以 --publish never 封包并自动整理交付。校验固定样例文件清单，清除生成的旧引擎打包暂存目录；成功后写入本文、VERIFICATION、VERSION 和 SHA256SUMS。仅在界面源码未变时，可在用 scripts/ci/portable-assets.mjs seal 留存已构建输出的摘要后，显式传 --reuse-verified-ui，由原构建链核对 HEAD、环境和输出摘要再复用；默认仍全量重建。已有完成的同版本 delivery 会拒绝覆盖。

服务端共享校验器统一由 lexorder/schema.ts 内联成 JavaScript，安装包运行时不依赖开发期 @legalwork/types。构建子进程使用 8 GiB Node 堆上限，清空可选 SQLite 缓存测试和签名环境变量；不会运行测试或发布。按 v3，界面、Word/WPS 和干净机器核对仍交张执行。

## 生产引擎来源

本次使用上游 `eigenweltlabs/legalwork@6169cb9949920ed8fbe9d441b90af26270720027` 的 [生产构建记录](https://github.com/eigenweltlabs/legalwork/actions/runs/47365656867/job/145154946333)。独立日志固定完整十二目标 manifest 的 SHA-256 为 `02a4f181bce257dbb77fa3692841fe1c6643d9de73b70ff6c4673825b6b27072`。本机只接收其中 `windows-x64-baseline` 的归档，并保留完整 manifest 身份和实际接收的单目标范围。

当前仓库 `0ca10ced` 仅修复了本地构建时的 Windows 目录符号链接，导致本地 `build/candidate.mjs` 摘要与上游生产者不同。`build/production-handoff.json` 显式固定上述 manifest、生产者提交及双方包装脚本摘要；只有当前已审阅消费端脚本和这个精确生产包对应时，才核对其生产者脚本。其他输入和任意其他包仍按当前构建源核对，消费端脚本再变时也会要求重新核对。该声明纳入本地准备身份。没有修改 manifest、回退生产模式或取消来源、归档成员、二进制和签名校验。
