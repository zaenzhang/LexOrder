# LexOrder Windows 安装包签名（SignPath Foundation）

律迹的 Windows 安装包通过 [SignPath Foundation](https://signpath.org/) 的开源项目免费签名计划签名。政策全文见 [CODE_SIGNING_POLICY.md](../../CODE_SIGNING_POLICY.md)。申请获批之前，工作流照常出包，只是不签名。

## 出包

在 GitHub 的 **Actions → LexOrder Windows package → Run workflow** 填写版本号（如 `0.1.0-trial.6`）和已存在的发行标签（如 `lexorder-v0.1.0-trial.6`，留空则只保留为运行产物）。工作流在 GitHub 托管的 `windows-2022` 上构建，核对打包后的应用可以启动，然后把安装包和更新后的 `SHA256SUMS.txt` 传到该发行。

SignPath 只为 GitHub 托管机器构建的产物签名，所以要签名的安装包必须由这个工作流生成，本机 `package-trial.mjs` 打出的包不能送签。

## 获批后的一次性配置

1. 在 SignPath 里按邮件指引建立组织和项目，项目 slug 用 `LexOrder`，签名策略 slug 用 `release-signing`，Trusted Build System 选 **GitHub.com** 并关联到项目。
2. 给仓库安装 [SignPath GitHub App](https://github.com/apps/signpath)，只授权 `zaenzhang/LexOrder`。
3. 项目的 Artifact Configuration 填：

   ```xml
   <?xml version="1.0" encoding="utf-8"?>
   <artifact-configuration xmlns="http://signpath.io/artifact-configuration/v1">
     <zip-file>
       <pe-file path="lexorder-win-x64-*.exe" product-name="Lexorder">
         <authenticode-sign />
       </pe-file>
     </zip-file>
   </artifact-configuration>
   ```

4. 在仓库 **Settings → Secrets and variables → Actions** 添加：
   - Secret `SIGNPATH_API_TOKEN`：SignPath 里有提交权限的 CI 用户令牌。
   - Variable `SIGNPATH_ORGANIZATION_ID`：SignPath 组织 ID。有了它工作流才会送签。
   - 若 slug 与上面不同，再加 Variable `SIGNPATH_PROJECT_SLUG`、`SIGNPATH_SIGNING_POLICY_SLUG`。

## 每次发行

工作流提交签名请求后最多等 4 小时。审批人在 SignPath 页面（或邮件链接）点批准，工作流随即取回已签名的安装包，核对签名有效且带时间戳，再上传到发行。没有批准则本次运行失败，不会上传任何文件。

## 目前的范围

- 只签最外层的 NSIS 安装器，这是浏览器下载和 SmartScreen 检查的文件。安装后的 `Lexorder.exe` 和卸载程序暂未单独签名；需要时改成先签解包目录、再封装安装器的两段式流程。
- 内置的 OpenCode 引擎按固定清单校验字节，不重新签名。
- macOS 包仍是临时签名（ad-hoc）。Apple 的 Developer ID 签名和公证需要付费的 Apple Developer Program（每年 99 美元），没有面向开源项目的免费替代。
