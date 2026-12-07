# LW-BRAND-A · 非共享文件品牌替换报告

仓库：`zaenzhang/Lexorder-lw`，分支：`main`。任务依据：`dispatch/batch9/full-BRANDA.md`、`INTEGRATION-BRAND.md` 与 `BRAND-RESIDUE.md`。

只修改任务允许的非共享文件；共享条目集中交接到 `docs/lexorder/integration/INTEGRATION-BRAND-SHARED.md`。保留内部标识、历史作者、第三方身份与许可。直接分段提交，不建分支、不建 PR；按用户要求不运行测试、构建或文档生成命令。以下“静态核对”不代表运行时或打包验收通过。

## 分段进度（只追加）

| 编号 | 文件 | 实现提交 SHA | 结论与验证范围 |
| --- | --- | --- | --- |
| H01、H02、H03、H04、H05 | `README.md`；`docs/verify-downloads.md`；`TERMS.md`；`SECURITY.md`；`CODE_SIGNING_POLICY.md`；`docs/lexorder/brand-and-distribution.md` | [`1de9c83decb05cece8c93672632ec52e28b20a7a`](https://github.com/zaenzhang/Lexorder-lw/commit/1de9c83decb05cece8c93672632ec52e28b20a7a) | 使用律迹/Lexorder产品介绍；去除默认上游下载和客服目标；明确上游签名政策来源、本发行未签名与真实第三方条款。 逐段核对下载、支持目的地和许可/真实签名主体；未运行测试、构建或签名验证。 |
