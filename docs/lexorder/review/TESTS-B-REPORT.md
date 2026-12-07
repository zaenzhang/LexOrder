# LW-TESTS-B · 测试补充报告

## 范围与执行约束

- 任务：`docs/lexorder/dispatch/batch7/full-TESTSB.md`；仓库 `zaenzhang/Lexorder-lw`，直接提交 `main`，不新建分支、不建 PR。
- 首次盘点基线：`45945815857fce085b5c1c695ade120b49c7c6bd`（2026-12-07）。各节按写作时 main 的所需源码片段核对，提交时基于最新 main 保留其他执行者的工作。
- 已读根 `AGENTS.md` 与 `registration-points.md` 中 P10W/P10B、生命周期、P9B、CONTENTB/STATUTES 接点；任务的“测试只写不跑”优先于根文件的一般测试要求。
- 仅新增测试及本报告；本报告是本任务新文件，后续仅追加交付/进度。无共享文件、生产源码、依赖、测试配置或真实案件材料修改。
- **未运行任何测试、构建、类型检查或真实引擎/Office/平台请求。** 仅静态核对导入路径、公开类型、输入/输出契约、断言和清理逻辑。后续执行由 Zhang 统一批准。
- 测试提交使用 `[skip ci]`；没有主动触发 Actions、测试或发布。
- 下文覆盖为“已编写/待执行”，不代表运行通过。最终完成状态以文末最新进度为准。

## 1. 已有测试与未覆盖关键路径盘点

| 范围 | 已有测试/观察 | 本轮补充方向 |
| --- | --- | --- |
| P10W 核引工作屏 | `cite-check/statutes.test.ts` 覆盖法条验证；该目录无 workbench/marks 专项；客户端长等待仅被其他接线测试间接覆盖 | 文书定位、持久化与修订并发、导出、错误/取消、跨案件与会话隔离、真实客户端长等待 |
| P10B 引擎运行、案件生命周期 | `lexorder/engine/` 无专门测试；上游 `engine-project*.test.ts`、`engine-client.released.test.ts` 等针对另一引擎层，不能替代本模块 | 绑定与建案恢复、同案幂等/跨案隔离、配置边界、真实查询状态、撤销/关闭/重登记和在途失败 |
| P9BW WPS | `apps/app/tests/wps-addin-host.test.ts`、`apps/server/src/word-addin-wps.test.ts` 已覆盖窗格复用/文档切换/受信 handoff、静态资源接线 | 原生文档坐标、保存与修订状态恢复、路径转换和错误边界 |
| P9BO OA | `lexorder/oa/integration.test.ts` 与 `apps/app/tests/lexorder-oa-client.test.ts` 已覆盖同步/冲突/重试持久化、设置变化取消、分钟回调与客户端 | 传输验证、超时/取消、两个案件的同步与失败隔离 |
| P9BI 企业应用 | `lexorder/notify/apps/integration.test.ts` 与 `apps/app/tests/lexorder-im-apps-client.test.ts` 已覆盖路由/保管库/材料隔离、长等待；integration 中 sync 被 mock | 平台传输、令牌、真实同步回执、错误/取消/超时与跨案件隔离 |
| 期限 cn-rules / CONTENTB / 2027 | `lexorder/deadlines/contentb.test.ts` 已覆盖 56 条合并、补充表缺失/格式损坏/重复 ID、一次 5 日规则顺延 | 跨年/月末/闰年、调休工作日、节假日顺延、到达日/届满日边界、缺年降级、真实服务回执与案件归属 |
| STATUTES 部分废止原款号 | `lexorder/cite-check/statutes.test.ts` 已覆盖原第 2 款、废止记录、无/坏映射、唯一历史匹配与 lookup 元数据 | 多处原款号间隙、款内项号、版本/生效日边界、两个法规库同 ID 隔离与坏版本 |

### 静态核对口径

复用既有 `bun:test` 测试风格及公开接口；合成案件/文档/连接数据；外部传输由测试替身处理。异步测试必须断言可观察结果和资源释放，不能以“调用未抛错”代替业务断言；不为满足断言而修改被测源码。不适用取消/超时的纯函数只覆盖其实际输入边界，取消/超时安排在有对应语义的服务与连接层。

## 分段进度

- 2026-12-07 · 盘点完成：已确认七个范围、既有覆盖与缺口；新增本报告并提交 main。尚未运行任何测试；下一步分段提交引擎、工作屏、Office/应用和期限/STATUTES 测试。
