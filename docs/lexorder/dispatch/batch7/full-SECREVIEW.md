# LW-SEC-REVIEW · 安全审查（只读）

## 通用规则（必读）
- 仓库 zaenzhang/Lexorder-lw，直接在 `main` 上提交推送；不建分支、不开 PR。
- 先读 `AGENTS.md`、`docs/lexorder/registration-points.md`。
- **只新增文件**。不得修改共享文件：`apps/server/src/routes/lexorder.ts`、`lexorder-tools.ts`、project-home、settings、i18n zh/en/de、`main.mjs`、`electron-builder.lexorder.yml`、`registration-points.md`、`docs/lexorder/integration/INT4-REPORT.md`，以及 `docs/user-guide-zh/` 与 `lexorder-help/references/` 的已有文件。需要改共享文件的，写进 `docs/lexorder/integration/INTEGRATION-<ID>.md` 交给集成对话「执行LW INT4」。
- 防长度上限：只读需要的文件片段，不取整个仓库快照；对话里不贴大段内容；每完成一个小节就提交推送一次，并在自己的报告文件末尾追加进度行；中断后接替者从报告最后一行继续。
- 不设任何门禁、确认弹窗或白名单；不上传真实案件材料（只用合成数据）。
- 完成后回复以「【Codex 完成】<ID>」开头，列出提交 SHA 和结论。

## 范围
全部 fork 新增的服务端路由与宿主代码（`apps/server/src/lexorder/**`、`apps/server/src/routes/lexorder.ts`、desktop 主进程 lexorder 相关、WPS 加载项静态服务、OA/邮箱/企业群/微信适配器、引擎 sidecar 启动）。
## 关注
路径穿越与 symlink（resolveWorkspaceFile 等是否 realpath 校验）、跨案件越权读取、凭据/令牌落盘与日志泄露、命令注入（spawn 参数）、SSRF（用户可配的 baseUrl/回调地址）、本地服务监听地址与 CORS、上传文件类型与大小、XSS（Markdown/HTML 渲染）。
注意：项目原则是不设门禁/白名单，所以建议修法不要是"加确认/加白名单"，而是修实际漏洞（校验、转义、最小权限存储）。
## 交付
新增 `docs/lexorder/review/SECURITY-REVIEW-1.md`，按严重度分级，每条给文件:行（固定 SHA）、利用场景、修法。只写报告，不改代码。
