# LW-BRAND-A · 非共享文件品牌替换报告

仓库：`zaenzhang/Lexorder-lw`，分支：`main`。任务依据：`dispatch/batch9/full-BRANDA.md`、`INTEGRATION-BRAND.md` 与 `BRAND-RESIDUE.md`。

只修改任务允许的非共享文件；共享条目集中交接到 `docs/lexorder/integration/INTEGRATION-BRAND-SHARED.md`。保留内部标识、历史作者、第三方身份与许可。直接分段提交，不建分支、不建 PR；按用户要求不运行测试、构建或文档生成命令。以下“静态核对”不代表运行时或打包验收通过。

## 分段进度（只追加）

| 编号 | 文件 | 实现提交 SHA | 结论与验证范围 |
| --- | --- | --- | --- |
| H01、H02、H03、H04、H05 | `README.md`；`docs/verify-downloads.md`；`TERMS.md`；`SECURITY.md`；`CODE_SIGNING_POLICY.md`；`docs/lexorder/brand-and-distribution.md` | [`1de9c83decb05cece8c93672632ec52e28b20a7a`](https://github.com/zaenzhang/Lexorder-lw/commit/1de9c83decb05cece8c93672632ec52e28b20a7a) | 使用律迹/Lexorder产品介绍；去除默认上游下载和客服目标；明确上游签名政策来源、本发行未签名与真实第三方条款。 逐段核对下载、支持目的地和许可/真实签名主体；未运行测试、构建或签名验证。 |
| D01、D09、D10 | `apps/desktop/electron/lexorder-brand.mjs`；`apps/desktop/electron/lexorder-distribution.mjs`；`apps/desktop/electron/release-feeds.mjs`；`apps/desktop/electron/updater.mjs`；`apps/desktop/electron/architecture.mjs`；`.github/ISSUE_TEMPLATE/bug.yml`；`.github/ISSUE_TEMPLATE/feature.yml`；`scripts/release/lexorder-release.mjs`；`docs/lexorder/isolation.md` | [`992aa82e357324bd200e2b95d587df7c08393c5b`](https://github.com/zaenzhang/Lexorder-lw/commit/992aa82e357324bd200e2b95d587df7c08393c5b) | 统一 Lexorder 发行源和资产前缀；空源停止元数据/架构下载并保持 unavailable；补独立发布准备包装及反馈表单品牌。 仅手工静态核对。未运行测试、构建、发布工作流或 release 上传；保留 updater 回退算法、旧 updater header/ShipIt域和所有上游发布workflow/签名配置。 |
| S01、S02、U05、U07 | `apps/server/src/word-addin.ts`；`apps/server/src/word-addin-shell.ts`；`apps/app/src/word-addin/office.ts`；`apps/app/src/word-addin/word-document-tools.ts`；`apps/app/src/react-app/domains/session/artifacts/artifact-docx-editor.tsx`；`apps/server/src/lexorder-brand.ts`；`apps/app/src/app/lexorder-brand.ts` | [`29c804c90774b92fe62ea7fc043312f988abb8dd`](https://github.com/zaenzhang/Lexorder-lw/commit/29c804c90774b92fe62ea7fc043312f988abb8dd) | Office manifest/打开应用/离线shell更新为Lexorder，shell-v7与redirector-v2同批，显式支持URL无上游回退，新文档作者使用品牌常量；GUID/resource IDs/历史作者保留。 未运行测试或构建；逐项静态核对 manifest GUID/resource ID、shell-v7/cache升级、lexorder OS协议、用户reviewer优先级。ProviderName默认为项目标识Lexorder project；发行方应配置已核实的LEXORDER_PUBLISHER_NAME，未宣称法律主体或签名。 |
