# LW-REVIEW-B2 第二批代码只读审查（长任务）
只读审查，不改代码（只新增一份报告）。仓库 zaenzhang/Lexorder-lw main。
审查对象：第二批 9 个提交（git log 里 LW-P3R、P7A、P7B-R、P7B-O、P8、P9A-M、P9A-N、P11-ARB、P11-MJ）新增的文件，和 docs/lexorder/integration/INTEGRATION-<这 9 个>.md。另一个对话 LW-INT2 正在按 INTEGRATION 文档接入，你不要改任何文件。
## 查什么
1. 正确性：类型错误、导入路径不存在、接口和已有模块对不上（期限 deadlines、案件 matter、法域 legal-context-store、证据 evidence、ledger、destinations）、异步和错误处理、竞态、重复写同一 JSON 文件。
2. 安全：路径穿越（文件写入是否限制在案件目录内）、命令注入（Word/WPS/office 转换调用本机程序）、SSRF（webhook、OA、邮箱服务器地址）、密钥落盘明文、日志泄露密钥或个人信息、脱敏是否真的覆盖 PDF 文字层/批注/元数据。
3. 法律数据：期限规则、仲裁规则、收费规则的条号和链接是否可信，status 是否都是 draft。抽查官方原文。
4. 和 INTEGRATION 文档的一致性：文档里的插入代码能不能编译、有没有漏项。
5. 违背项目规则的：加了审批/确认弹窗/白名单/拦截外发的；跑了测试的。
## 交付
docs/lexorder/review/CODE-REVIEW-B2.md：按严重度（P0 必须修 / P1 应修 / P2 建议）列问题，每条给文件:行、证据、建议改法（给出代码）。提交到 main（先 pull --rebase 再 push；不能 git push 就用 GitHub 插件）。回复第一行「【Codex 完成】LW-REVIEW-B2 <sha>」，再给 P0/P1 摘要。
不跑测试；不建分支、不开 PR。整个审查做完再回复。
