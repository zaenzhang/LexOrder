# LW-P10S 集成说明

本包交付中国合成样本、手动差异报告脚本和说明文档。全部为新增文件，直接提交 main；不需要修改产品路由、工具注册、项目首页、设置、i18n、main.mjs 或 registration-points.md。

## 新增文件

| 路径 | 用途 |
| --- | --- |
| `apps/server/resources/lexorder/samples/cn-set/manifest.json` | 62 例草稿的分类、编号和输入/预期路径索引。 |
| `apps/server/resources/lexorder/samples/cn-set/<分类>/<编号>/input.json` | 62 份合成输入；注入类 PDF 以内联 base64 保存，同文件附可读原稿。 |
| `apps/server/resources/lexorder/samples/cn-set/<分类>/<编号>/expected.json` | 62 份已有接口形状的预期字段子集、官方依据、说明和人工核对项。 |
| `scripts/lexorder/sample-run.mjs` | 用户主动运行时调用现有 TS 实现并生成 Markdown 差异报告。 |
| `scripts/lexorder/tsconfig.sample-run.json` | 只检查新增脚本的严格类型配置。 |
| `docs/lexorder/sample-set.md` | 全目录、接口契约、人工核对步骤、PC 命令和限制。 |

## 接入决定

无需修改任何既有文件，因此没有待插入的路由或 JSX 代码。样本位于现有 `resources/lexorder` 层级，沿用项目已有资源路径；不添加 package script、依赖、锁文件、测试套件、CI job 或自动任务。

报告只使用既有接口：期限 `calculateCnDeadline`、核引 `extractCitations/verifyCitation`、短信 `ingestCourtSms`、证据 `snapshotEvidenceSources/evidenceSourceStates`。没有重定义领域类型，也没有从老仓库复制另一套算法。本包所需接口已在当前 Lexorder-lw 中具备，因此没有另行搬运 LexOrder-ref 代码。

样本运行需要完整源码仓库、已有 pnpm 开发依赖和 Bun。短信、证据适配器在运行时新建临时目录并清理；不连接真实案件、日历、服务器、模型或外部网络。

## 集成者要做的事

1. 保留新增目录和文档，无需做共享文件接线。
2. 如需复核类型，仅运行下列新脚本 typecheck；不要把样本脚本接入本轮集成任务的测试或类型检查链。
3. 由张决定何时在 PC 上手动生成报告。字段一致、差异、运行错误和人工未核对项必须保留原义，不能把报告当成法律数据转正式的依据。
4. 后续法规库或 Rust 接点变化时，先保留旧输入/预期和资源指纹，再明确记录修订依据；本包不实现 Rust runner 或自动更新预期。

~~~bash
pnpm --filter legalwork-server exec tsc -p ../../scripts/lexorder/tsconfig.sample-run.json
~~~

用户决定运行时，在仓库根目录使用：

~~~bash
bun scripts/lexorder/sample-run.mjs --out cn-sample-report.md
~~~

## 交付检查

完成两轮人工复查以及新增脚本的 strict/checkJs/noEmit 检查。没有运行样本脚本（包括 --help）、任何测试或后端业务调用；没有生成实际差异报告。62 例法律数据仍全部为 draft，官方来源访问限制及接口不能自动表达的事项已逐例记录。
