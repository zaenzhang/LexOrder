# 律迹 / Lexorder 发行与支持说明

本文件说明当前 Lexorder 源码发行与上游来源的边界。产品显示名为 **Lexorder**（中文称“律迹”），开发版显示名为 **Lexorder - Dev**。包名、旧协议兼容、工具标识和已有数据目录中的兼容字段不因展示品牌变化而迁移。

## 获取与核验

LexOrder 源码仓库现已公开：<https://github.com/zaenzhang/LexOrder>。中文使用手册发布在 <https://zaenzhang.github.io/LexOrder/docs/>，随文档变更自动更新；发布配置见 [文档站说明](../../docs-site/README.md)。旧版源码保留在独立的 `zaenzhang/LexOrder-legacy` 仓库。

安装包发布在 [GitHub Releases](https://github.com/zaenzhang/LexOrder/releases)。目前的安装包均未签名；Windows 安装包已申请 SignPath Foundation 的开源免费签名，见 [签名政策](../../CODE_SIGNING_POLICY.md) 和 [Windows 签名流程](windows-signing.md)。不要用上游 LegalWork 的安装包、校验和或签名声明替代本发行的产物。

本地打包入口见 [桌面版隔离](isolation.md)，命令为 `pnpm --filter @legalwork/desktop package:lexorder`，生成本地未签名安装包。每次发行都应以实际分发的文件为准核对 SHA256 和系统显示的证书主体；本次品牌修改没有运行打包、签名或公证，也未验证任何发行产物。核验方法见 [下载核验](../verify-downloads.md)。

保留的 [上游签名政策](../upstream-code-signing-policy.md) 和 [Windows 签名技术文档](../windows-code-signing.md) 记录真实上游账号、主体与流程，不表示 Lexorder 拥有或使用这些证书。不能仅替换名称宣称本发行已经签名。

## 支持与诊断

产品帮助优先使用应用内帮助和中文 `lexorder-help`。缺陷与建议可提交到 [LexOrder Issues](https://github.com/zaenzhang/LexOrder/issues)，使用合成材料说明复现步骤；不要公开案件材料、账号或密钥。启动失败或排错时，可使用已有日志导出功能将诊断保存到本地，再核对需要分享的内容。本发行没有预设客服邮箱。

律迹的团队服务由律所自建的开源 [lexorder-platform](https://github.com/zaenzhang/lexorder-platform) 提供，法律数据来自 [lexorder-law-data](https://github.com/zaenzhang/lexorder-law-data)，见 [architecture.md](architecture.md)。仍连接上游 Eigenwelt 托管服务时，该服务的账户、OAuth 名称、联系方式及服务条款归属于该提供者，不改称律迹自有服务。订阅及使用遥测默认关闭。

## 来源与权利声明

Lexorder 基于 LegalWork。保留 Eigenwelt Labs 的上游版权、历史作者和第三方许可；见 [LICENSE](../../LICENSE) 与 [第三方声明](../../THIRD_PARTY_NOTICES/)。新生成内容可以使用当前产品显示名；既有文档作者、审计记录和签名身份不重写。
