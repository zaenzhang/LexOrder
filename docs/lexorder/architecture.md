# 律迹的组成与相关仓库

面向维护者。使用者的说明见手册[27 · 律迹由哪几部分组成](https://zaenzhang.github.io/LexOrder/docs/27-architecture)。

## 三个仓库

| 仓库 | 内容 | 许可 |
| --- | --- | --- |
| [zaenzhang/LexOrder](https://github.com/zaenzhang/LexOrder) | 桌面应用（`apps/desktop`，Electron）、界面（`apps/app`）和本地服务端（`apps/server`）。基于 [eigenweltlabs/legalwork](https://github.com/eigenweltlabs/legalwork)，`upstream` 分支保留上游原样代码，`main` 是律迹的开发。 | MIT |
| [zaenzhang/lexorder-law-data](https://github.com/zaenzhang/lexorder-law-data) | 中国内地法律法规、案例、参考表，以及按法域的办案资料（`jurisdictions/<法域代码>/`：法域档案、期限规则、节假日、文书模板、法院名录、精选法规等）。凡是离线使用、随法域切换的数据都放在这个仓库，主仓库不存。仓库里是可读的 JSON 树；每个版本的 GitHub Release 带 gz SQLite 数据包和 `catalog.json`（大小、sha256、数量）。 | 各来源许可，见其 `docs/sources.md` |
| [zaenzhang/lexorder-platform](https://github.com/zaenzhang/lexorder-platform) | 开源的团队后端，替代上游闭源的 Eigenwelt 托管平台。一个 Node 进程 + Postgres + S3 兼容存储，Docker Compose 部署。 | MIT |

```
桌面应用 (Electron)
  └─ 本地服务端 (apps/server, Node/Bun)
       ├─ 项目文件夹、.legalwork/ 下的案件记录
       ├─ 法规库：办案资料包里的精选法规 + 已安装的数据包 ◀── lexorder-law-data Release（HTTPS 下载）
       ├─ 模型请求 ──▶ 用户自己配置的提供商
       └─ 登录 / 团队同步（可选）──▶ lexorder-platform

本机的外部助手（可选）── lexorder-connect (MCP/stdio) ──▶ 本地服务端 /lexorder/connect
```

## 桌面端与团队平台

- 服务端用 `EIGENWELT_PLATFORM_URL` 决定平台地址（`apps/server/src/eigenwelt-endpoints.ts`），未设置时是上游的 `https://platform.eigenweltlabs.com`。设成自定义地址后只接受这一个地址。
- 桌面端启动服务端时，环境变量来自 `%APPDATA%\legalwork\env.json`（即 **设置 → 环境变量**，不屏蔽 `EIGENWELT_` 前缀），再叠加桌面进程自身的环境。
- lexorder-platform 第一期实现与上游兼容的接口：`/desktop/connect` 浏览器登录、`/api/desktop/exchange|refresh|revoke`（PKCE、轮换刷新令牌）、Ed25519 访问令牌，以及原样挂载 `@teameigenweltlabs/data-service-core` 的同步路由（含 `/api/sync/events`）。`/api/desktop/models` 返回空列表，模型网关在第二期。
- 登录入口在 **设置 → 团队平台**（`apps/app/src/lexorder/team-platform-section.tsx`，服务端 `apps/server/src/lexorder/team-platform.ts`）：保存平台地址并发起浏览器登录，不依赖 `lexorderFlags.subscription`，改地址不需要重启。环境变量方式仍可用。

## 外部助手

- `packages/lexorder-connect` 是 MCP（stdio）连接程序，随桌面版安装。外部助手启动它，它每次调用时读 `<config>/lexorder/connect-discovery.json` 里的本机地址和本次运行的令牌，所以外部工具的配置里不存密钥。
- 服务端网关在 `/lexorder/connect`（`apps/server/src/lexorder/connect/`），提供 26 个工具；默认关闭，可设只读和案件范围。交办的工作在案件里以普通对话运行，执行它的助手只有办案工具。
- 使用说明见手册[30 · 连接外部助手](https://zaenzhang.github.io/LexOrder/docs/30-external-assistants)。

## 桌面端与法律数据

- 默认数据目录 `https://github.com/zaenzhang/lexorder-law-data/releases/latest/download/catalog.json`，服务端可改 `catalogUrl`，界面上没有输入框。
- 安装流程：下载 → 核对 size 与 sha256 → gunzip → 核对 rawSize 与 rawSha256 → 本机建 FTS5 trigram 索引。查法条先读已装的数据包（全国性在前），再读随包 JSON。
- 数据包格式和字段见数据仓库的 [docs/schema.md](https://github.com/zaenzhang/lexorder-law-data/blob/main/docs/schema.md)；字段只增不改，不兼容改动会提高 `schemaVersion`。
- 发版时 tag 只能从维护者电脑推送；Release 里的 `catalog.json` 是校验值的准绳。

## 不再适用的旧架构

律迹早期以独立的 Rust 引擎为核心（旧仓库分支 `lexorder/electron-main`）。现在法条查询、核引和期限计算都在 `apps/server/src/lexorder/` 的 TypeScript 实现里；`apps/server/src/lexorder/engine/` 只作为可选的旧组件保留。[engine-compare.md](engine-compare.md) 和 [engine-prototype.md](engine-prototype.md) 是迁移期间的记录。上游的套餐、订阅和使用统计在默认发行中关闭，见 [isolation.md](isolation.md#订阅与遥测)。
