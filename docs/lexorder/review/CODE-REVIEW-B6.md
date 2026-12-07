# LW-REVIEW-B6 · 第六轮代码审查

## 结论总览

**审查已完成，最终产品快照为 `f8044b83d7e5eb83f6f8eb6687c2133eb548936a`，范围是 `4b978b9..f8044b8`。** 原正式编号 25 项均在实际接线后的源码路径上关闭；本轮新确认 4 项 P2，其中 1 项已修复关闭、1 项部分关闭、2 项未关闭。**当前新增未完全关闭：P0 0 项、P1 0 项、P2 3 项。**

| 对照对象 | 正式编号数 | 最终静态结论 | 详见 |
| --- | ---: | --- | --- |
| CODE-REVIEW-B5 | 2 | B5-01、B5-02 已关闭 | §2 |
| SECURITY-REVIEW-1 | 1 | SEC-01 已关闭；无正式编号的金额候选也已关闭，原未定级观察 A/B/C/D 保留 | §3 |
| UI-REVIEW-3 / FIX-UI3A | 9 | BIL-01–03、OA-01–02、IM-01–03、AN-01 已关闭 | §5 |
| UI-REVIEW-3 / FIX-UI3B | 12 | AM-01–05、CW-01、WPS-01–02、ARB-01–02、MJ-01–02 已关闭 | §6 |
| UI-REVIEW-3 / SH-01 | 1 | 原 P3 的 SH-01 已关闭 | §6 |

| 新编号 | 级别 | 最终状态 | 剩余问题或关闭依据 |
| --- | --- | --- | --- |
| B6-01 | P2 | **已关闭** | Windows pnpm.cmd 启动方式已由 `c6d8d388` 修正，最终快照没有恢复旧触发链。 |
| B6-02 | P2 | **部分关闭** | 已排除异版 manifest；同版 manifest 的 path/files[].url 仍未核对选中的安装包，可能纳入缺失或不属于本发行的资产引用。 |
| B6-03 | P2 | **未关闭** | 收费冲突帮助要求部分新建表单点击不存在的“重新载入”；第 14/25 章及随包副本都受影响。 |
| B6-04 | P2 | **未关闭** | 全局日历预先读取全部可见案件法域；无相关任务的坏法域文件也会使其他正常案件日历读取整体失败。 |

DOCS2/UIREVIEW2 与 INT9 五项实际集成已经覆盖。BRAND-A 非共享实现与最终交接已审；**共享交接已提交，不等于共享实现已完成**，D01、三语/settings、中文帮助、正式版 UI MCP 等边界在 §8.2 单列。以上均是静态审查结论；未运行测试、构建、产品或真实平台，也没有把原未定级观察、品牌共享待办与本轮 3 项新 P2 混算。

## 1. 边界与审查方法

- 任务：`docs/lexorder/dispatch/batch9/full-REVIEWB6.md`；仓库 `zaenzhang/Lexorder-lw`，直接提交 `main`，不建分支、不开 PR。
- 日期：2026-12-07（Europe/Budapest）。
- 范围起点（不含）：`4b978b947380027871c3e06ffbed2828f4f58277`；初始固定快照：`cfaffc8c21cac605d8ebe2d413e42498c1812859`，共 23 个提交。
- 范围包括 B5-01/B5-02、DOCS2、UIREVIEW2、FIX-SEC01、FIX-UI3A、FIX-UI3B，以及审查期间到达的 INT9 / BRAND-A 提交。最终范围对比为 87 个提交、292 个变更路径；其中包含 10 个早期本报告分段提交，不作为实现修复。后续本报告收尾提交不改变产品快照。
- 已读 `AGENTS.md`、`registration-points.md` 的必要总则及对应接入段。只通过 GitHub 插件读取必要文件片段和变更，不获取整个仓库快照。
- **只新增本报告并分段追加；不修改代码、共享文件或既有报告。** 不运行测试、构建、类型检查、UI、真实引擎或外部平台；以下“关闭”均指源码触发链的静态关闭，不代表运行验收。
- 每项均对照原问题、修复实现及实际入口；新增但尚未接入的实现不能判为产品问题已关闭。没有新增门禁、确认弹窗、白名单或上传真实案件材料。
- 最终进度：全部指定原编号、44 个实现/用户文档提交、审查期间到达的 INT9 五项及 BRAND-A 最终共享交接均已覆盖；最终截止 `f8044b83d7e5eb83f6f8eb6687c2133eb548936a`。

## 2. CODE-REVIEW-B5 原编号复核

| 原编号 | 原级别 | 修复提交 | 判定 | 依据 |
| --- | --- | --- | --- | --- |
| B5-01 | P1 | `bbf6df112ec3c0b3b0e2909ab2a23953db277344` | **已关闭** | 配置展示保留保存定义；原生执行投影继续单独过滤宿主引擎；连接器详情和配置编辑入口恢复。 |
| B5-02 | P2 | `32ad7e833d6c4e9750c99d9b18b739dbd8b8c4a6` | **已关闭** | 状态读取退出单案业务队列；忙态、快照时间、刷新失败后的已知状态及独立关闭入口已接入。 |

### 2.1 B5-01：展示配置与执行投影分离

固定证据均为 `cfaffc8c21cac605d8ebe2d413e42498c1812859`：

- [apps/server/src/mcp.ts:59–79](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/server/src/mcp.ts#L59-L79) 分离 `storedMcpMapForWorkspace` 与 `runtimeMcpMapForWorkspace`；后者继续调用 `projectLexorderEngineConnectors`，并未恢复第二个原生引擎进程。
- [apps/server/src/mcp.ts:166–220](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/server/src/mcp.ts#L166-L220) 的 `listMcp` 改读保存定义，保留 runtime 覆盖同名项目/全局记录的既有优先级。
- [apps/server/src/mcp.ts:226–266](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/server/src/mcp.ts#L226-L266) 的 `listMcpDisplay` 在脱机和原生列表可用两条路径均保留宿主管理记录；已保存的引擎定义优先于原生 watcher 的旧文档，同时保留删除托管配置后的防复活逻辑。
- [apps/server/src/lexorder/engine/runtime.ts:70–96](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/server/src/lexorder/engine/runtime.ts#L70-L96) 只读识别项目引擎名称，配置展示不加入业务队列，也不启动连接；[apps/server/src/lexorder/engine/runtime.ts:519–533](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/server/src/lexorder/engine/runtime.ts#L519-L533) 的原生投影继续过滤记住的引擎名称。
- [apps/app/src/react-app/domains/connections/native-mcp.ts:27–33](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/app/src/react-app/domains/connections/native-mcp.ts#L27-L33) 直接传递服务器列表，没有丢弃新增 `managedBy`。[apps/app/src/react-app/domains/settings/pages/connector-status.tsx:21–31](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/app/src/react-app/domains/settings/pages/connector-status.tsx#L21-L31) 先判待配置，再判宿主管理；[apps/app/src/react-app/domains/settings/pages/mcp-view.tsx:1173–1225](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/app/src/react-app/domains/settings/pages/mcp-view.tsx#L1173-L1225) 隐藏原生开关、提供宿主管理说明，并保留配置表单。
- 新增 `lexorder.engine.host_managed` / `host_managed_hint` 同时存在于 zh/en/de；没有把宿主管理记录伪装成原生连接成功。

合成复核场景：项目引擎包已安装、资源目录待配置时，配置列表仍包含该 MCP，进入插件详情可维护配置；原生 OpenCode 执行映射仍过滤该 MCP。以上为调用链核对，未启动实际引擎或操作设置界面。

### 2.2 B5-02：状态轮询不再排在长调用之后

- [apps/server/src/lexorder/engine/runtime.ts:155–166](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/server/src/lexorder/engine/runtime.ts#L155-L166) 用 `pendingOperations` 统计排队和执行中的业务；[apps/server/src/lexorder/engine/runtime.ts:349–390](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/server/src/lexorder/engine/runtime.ts#L349-L390) 的 `readStatus` 直接读取快照，已去除 `inCase`、`synchronize`、`release`。状态仍复核撤销代次、关闭修订、包/绑定身份与现役连接，不把失配连接或旧查询结果当成当前成功。
- [apps/server/src/lexorder/engine/runtime.ts:459–471](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/server/src/lexorder/engine/runtime.ts#L459-L471) / [apps/server/src/lexorder/engine/runtime.ts:492–509](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/server/src/lexorder/engine/runtime.ts#L492-L509) 保留先中断在途连接、再等待队列回收的关闭顺序；长调用不会堵住自己的取消。
- [apps/app/src/lexorder/engine-status.tsx:34–78](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/app/src/lexorder/engine-status.tsx#L34-L78) 保留有时间标识的已知快照；刷新失败显式提示旧观察时间。忙态和重建不禁用关闭开关；没有快照或旧快照为关闭时有独立关闭动作。[apps/app/src/lexorder/engine-status.tsx:95–102](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/app/src/lexorder/engine-status.tsx#L95-L102) 在错误/忙态期间不据旧绑定发起重建。
- [apps/app/src/lexorder/engine-client.ts:13–20](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/app/src/lexorder/engine-client.ts#L13-L20) 给开关保存 180 秒预算；[apps/app/src/app/lib/legalwork-server.ts:1767–1784](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/app/src/app/lib/legalwork-server.ts#L1767-L1784) 的实际请求封装保留该值，状态仍使用短请求预算，但已不等候业务队列。
- `packs-section.tsx:45–53` 保留同一查询键和已知引擎包标识，刷新失败不会把引擎重新混入普通插件行。新增 busy/observedAt 是兼容旧服务端的可选字段。
- 两次 B5 修复共新增 7 个共享引擎词条，zh/en/de 键与 `{time}` 占位符相同；原叶组件中文说明属于既有边界，本轮没有把它们误记为新缺词。

本节未确认新增独立 P0/P1/P2。待真实运行验证的行为是长调用、重建中关闭和 Windows 进程回收；本轮没有执行这些验证，也没有继承旧报告的测试通过结论。

## 3. SECURITY-REVIEW-1 与 FIXSEC01 / INT9

| 原编号或原观察 | 修复／接线提交 | 最终判定 | 关闭口径 |
| --- | --- | --- | --- |
| SEC-01（P2） | `deda2fbb95039f3fb6f64467fdb8846959e919a6` | **已关闭** | 已确认的“同一材料重复引用、输出页数无界复制”在复制页之前按每次引用计入预算。 |
| 原 §8.2 金额格式化候选（无正式 SEC 编号） | `22a4e5a702b2902278f01b6bc9238dc409d401b6` + INT9 `ea71b2eb5e386d04d53e4212c3fc0b71ad0fa983` | **已关闭** | 文书单次／累计预算与公共金额输入、BigInt 结果格式化入口都已受限；不再只有文书路径受限。 |
| 原未定级观察 A/B/C/D | 本批未专门修复 | **未关闭／保留观察** | 固定供应商响应预算、受信静态目录链接、原始引擎诊断、镜像重定向仍是原报告的未定级观察，不算新增已确认漏洞，也不据其他修复宣告关闭。 |

### 3.1 SEC-01：真实生成路径已经计入重复引用

- [apps/server/src/lexorder/evidence/export-budget.ts:4–48](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/server/src/lexorder/evidence/export-budget.ts#L4-L48) 统一设置 1000 条目、2000 实际输出页和 256 MiB 引用／发布字节预算；累计使用剩余预算比较，没有先做不安全的大数相加。
- [apps/server/src/lexorder/evidence/bundle.ts:69–90](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/server/src/lexorder/evidence/bundle.ts#L69-L90) 先检查引用字节，再预读所有来源页数；同一 PDF 即使复用解析缓存，每次引用仍计入计划页数，图片每次引用计一页。全计划通过后才创建输出 PDF、复制页面和分配逐页映射。因此原“物理文件只算一次而输出重复复制”的触发链被阻断。
- [apps/server/src/lexorder/evidence/store.ts:71–94](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/server/src/lexorder/evidence/store.ts#L71-L94) 在创建暂存目录、写产物和更新最新映射之前校验 PDF、Word、Excel、映射 JSON 的合计字节；[apps/server/src/lexorder/evidence/store.ts:104–123](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/server/src/lexorder/evidence/store.ts#L104-L123) 先完整生成再发布，超限不会写回最新成功 map 或覆盖历史导出。
- `catalog-export.ts:62` 与 `catalog-xlsx.ts:31` 都调用同一目录预算，旧映射不能绕过条目／页数上限。
- INT9 [docs/user-guide-zh/04-evidence.md:17–21](https://github.com/zaenzhang/Lexorder-lw/blob/ea71b2eb5e386d04d53e4212c3fc0b71ad0fa983/docs/user-guide-zh/04-evidence.md#L17-L21) 与帮助副本准确说明限额、重复引用计数、旧目录再生成的限制及原磁盘产物保留。

**保留限制：** 原报告还建议传递取消信号、设置处理超时和使用可终止的隔离任务；本批没有完成这些增强，不能写成“取消后一定停止”。序列化字节检查不等于解析器硬内存上限，PDF 解析仍在服务进程内。SEC-01 的“已关闭”只对应已确认的无界重复复制机制；本轮未进行资源耗尽或取消运行验证。

### 3.2 金额候选：补齐公共计算入口

初始快照只在文书路径处理金额预算，随后到达的 INT9 `ea71b2eb5e386d04d53e4212c3fc0b71ad0fa983` 已补齐公共金额模块，故初始“部分关闭”的判断在此更新：

- `drafting/amount-output-budget.ts:1–23`、`drafting/render.ts:289–310` 在单文书正文、页眉、页脚和重复字段之间共享 128 字符输入及 1 MiB 大写金额累计预算；`drafting/service.ts:237–252` 将渲染失败转换为 422，并发生在 receipt／文书写入前（上述三处固定于 `cfaffc8c21cac605d8ebe2d413e42498c1812859`）。
- [apps/server/src/lexorder/calc/cn-amount.ts:3–9](https://github.com/zaenzhang/Lexorder-lw/blob/ea71b2eb5e386d04d53e4212c3fc0b71ad0fa983/apps/server/src/lexorder/calc/cn-amount.ts#L3-L9) 在 trim 前限制原始字符串，避免前后空格绕过；[apps/server/src/lexorder/calc/cn-amount.ts:20–29](https://github.com/zaenzhang/Lexorder-lw/blob/ea71b2eb5e386d04d53e4212c3fc0b71ad0fa983/apps/server/src/lexorder/calc/cn-amount.ts#L20-L29) 的直接 `yuanToFen` 调用再次检查。
- [apps/server/src/lexorder/calc/cn-amount.ts:72–81](https://github.com/zaenzhang/Lexorder-lw/blob/ea71b2eb5e386d04d53e4212c3fc0b71ad0fa983/apps/server/src/lexorder/calc/cn-amount.ts#L72-L81) 在 BigInt 转十进制和大写拼接前限制结果绝对值；诉讼费／迟延利息的运算结果不能绕过仅对输入所设的限制。普通金额的分位计算、符号与精度逻辑未被替换。
- [apps/server/src/routes/lexorder.ts:583–598](https://github.com/zaenzhang/Lexorder-lw/blob/ea71b2eb5e386d04d53e4212c3fc0b71ad0fa983/apps/server/src/routes/lexorder.ts#L583-L598) 保留原 viewer 边界及 `RangeError → 400`；没有新增确认步骤或白名单。第 03、05 章正本和帮助副本同步输入长度、结果超限和文书累计预算。
- 仅按受限合成场景审查边界：128 字符边界、前后空格计入、结果超大、重复金额累计。**没有执行这些测试，也没有把新增测试文件当作测试通过证据。**

本安全子范围未确认新的独立 P0/P1/P2 回归。

## 4. 新确认问题（P0/P1/P2）

本节问题来自审查期间新增的 BRAND-A / INT9 提交。均为源码与平台合同可确定的缺陷；复现步骤尚未运行，未打包、发布或上传任何产物。

### B6-01 / P2：Windows 本地发行包装器无法启动 pnpm.cmd（已关闭）

- **归属提交／固定证据：** `992aa82e357324bd200e2b95d587df7c08393c5b`；[scripts/release/lexorder-release.mjs:29–35](https://github.com/zaenzhang/Lexorder-lw/blob/992aa82e357324bd200e2b95d587df7c08393c5b/scripts/release/lexorder-release.mjs#L29-L35)。
- **事实与触发：** 新入口在 `--package` 模式下，Windows 分支调用 `spawnSync("pnpm.cmd", ..., { shell: false })`。普通 Windows pnpm 安装提供的 `.cmd` 是命令解释器脚本，不能作为原生可执行文件这样直接启动。该错误发生在 `package:lexorder` 开始前，并由 `result.error` 直接抛出。
- **平台依据：** [Node.js 24 官方 child_process 文档：Windows 的 .bat/.cmd](https://nodejs.org/download/release/v24.21.0/docs/api/child_process.html#spawning-bat-and-cmd-files-on-windows) 要求经命令解释器启动；`spawnSync` 是同步的对应机制。这里未声称在 Windows 实测了某个具体错误码。
- **合成复现步骤（未执行）：** 在正常 Node/pnpm 的 Windows 开发环境，以 `apps/desktop/package.json` 的实际版本作为 tag，运行新脚本的 `--package --tag vX.Y.Z` 模式。版本检查通过后，检查子进程能否真正进入 `pnpm --filter @legalwork/desktop package:lexorder`。当前调用会停在启动 `.cmd` 阶段。
- **影响：** 新增的一步式发行准备入口在主要 Windows 平台不可用；手动运行既有打包命令或只处理现成产物不受此路径影响。没有据此断言已部署应用无法启动。
- **建议：** Windows 分支用显式 `cmd.exe`（或项目已有的安全包管理器启动工具）执行固定 pnpm 命令，正确引用路径；也可直接用 Node 启动已解析的 pnpm JS 入口。不要把用户输入拼入 shell 命令。POSIX 分支可保留原生 argv。

**后续复核：已关闭。** BRAND-A `c6d8d388fbe3d2eb1e05d4f63889645627c5a6a0` 的 [lexorder-release.mjs:32–36](https://github.com/zaenzhang/Lexorder-lw/blob/c6d8d388fbe3d2eb1e05d4f63889645627c5a6a0/scripts/release/lexorder-release.mjs#L32-L36) 改为显式 ComSpec/cmd.exe，以固定 pnpm 命令启动；tag 和资产目录没有拼入命令串，cwd 独立传递。原 Windows 触发链静态闭合，未在 Windows 运行打包。

### B6-02 / P2：发行 manifest 的版本与资产关联校验不完整（部分关闭）

- **归属提交／固定证据：** `992aa82e357324bd200e2b95d587df7c08393c5b`；[scripts/release/lexorder-release.mjs:37–47](https://github.com/zaenzhang/Lexorder-lw/blob/992aa82e357324bd200e2b95d587df7c08393c5b/scripts/release/lexorder-release.mjs#L37-L47)、[scripts/release/lexorder-release.mjs:51–74](https://github.com/zaenzhang/Lexorder-lw/blob/992aa82e357324bd200e2b95d587df7c08393c5b/scripts/release/lexorder-release.mjs#L51-L74)。
- **事实：** 安装器按当前 `--tag` 过滤，但 `latest*.yml` 只按文件名收录，没有解析 `version`、`path` 或 `files[].url`，也没有核对它引用的资产是否包含在当前发行列表。随后这些 manifest 进入 `SHA256SUMS`、发行说明和 `lexorder-release.json.files`。校验和只能证明读到的文件内容，不能证明它属于本次版本。
- **合成复现步骤（未执行）：** 在 `--assets-dir` 指定的临时目录放一个符合当前产物命名的 `lexorder-win-x64-1.2.3.exe`，另放 `latest.yml`，其中 `version: 1.2.2`，`path`／`files[].url` 指向未包含的 `lexorder-win-x64-1.2.2.exe`。运行不带 `--package` 的 `--tag v1.2.3` 目录处理模式。当前筛选会同时接受新安装器和旧 manifest，无需实际发布即可在生成 JSON／SHA256SUMS 中看到不一致。
- **影响：** 若按该新脚本给出的文件列表发布，更新器可能看不到新版本，或读取旧版本 manifest 后下载未包含的旧资产。多平台分批构建或复用产物目录时尤其容易触发；本轮没有发生真实发布。
- **建议：** 收录前解析 manifest，要求版本与目标 tag 一致，并核对全部更新资产引用属于本次实际产物及其摘要；有不匹配应明确拒绝或排除并报告，不能把“目录中有 latest 文件”等同于“本版本有有效更新清单”。
- **已排除：** [apps/desktop/electron-builder.lexorder.yml:7–11](https://github.com/zaenzhang/Lexorder-lw/blob/992aa82e357324bd200e2b95d587df7c08393c5b/apps/desktop/electron-builder.lexorder.yml#L7-L11) 的 `lexorder-${os}-${arch}-${version}.${ext}` 与安装器过滤匹配；本问题是 manifest 归属遗漏，不是产物命名不匹配。

**后续复核：部分关闭，P2 保留。** `c6d8d388fbe3d2eb1e05d4f63889645627c5a6a0` 的 [lexorder-release.mjs:47–52](https://github.com/zaenzhang/Lexorder-lw/blob/c6d8d388fbe3d2eb1e05d4f63889645627c5a6a0/scripts/release/lexorder-release.mjs#L47-L52) 已按 version 过滤，原“1.2.2 混入 1.2.3”的例子已被排除；但仍不读取 path/files[].url，也不核对实际资产集合。剩余合成例：目录只有 `lexorder-win-x64-1.2.3.exe`，却有同版 `latest-mac.yml` 指向缺失的 `lexorder-mac-arm64-1.2.3.zip`；该 manifest 仍被收录。相同 version 的旧产品前缀引用也能通过。故“manifest 属于本次实际发行产物”尚未闭环；不把已修复的异版触发继续当作当前状态。

**最终定点复核：** `f8044b83d7e5eb83f6f8eb6687c2133eb548936a` 的 [scripts/release/lexorder-release.mjs:41–55](https://github.com/zaenzhang/Lexorder-lw/blob/f8044b83d7e5eb83f6f8eb6687c2133eb548936a/scripts/release/lexorder-release.mjs#L41-L55) 仍只按 manifest 顶层 version 收录；path/files[].url 与选中安装包的关联校验没有增加。P2 剩余问题保持。

### B6-03 / P2：收费冲突帮助把部分表单引向不存在的重载按钮

- **归属提交／固定证据：** INT9 `c9cf39068eade4fa9197080bd10e401023a1993c`；[docs/user-guide-zh/14-billing.md:149–152](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/docs/user-guide-zh/14-billing.md#L149-L152) 及同名帮助副本。
- **事实：** 新 FAQ 对“保存提示记录已更新”统一要求点击“重新载入（替换当前草稿）”。该动作只存在于有独立编辑基线的收费约定、应收计算和分配编辑器。[billing/fapiao-panel-fixui3a.tsx:23–75](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/lexorder/billing/fapiao-panel-fixui3a.tsx#L23-L75) 的开票申请、同文件 `:95–159` 的票据操作以及 [billing/payments-panel-fixui3a.tsx:23–75](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/lexorder/billing/payments-panel-fixui3a.tsx#L23-L75) 的新收退款表单均没有这个按钮；当前公共恢复入口是 [billing/billing-panel-fixui3a.tsx:27–41](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/lexorder/billing/billing-panel-fixui3a.tsx#L27-L41) 的“刷新账务”。
- **合成复现步骤（未执行）：** 一窗口填完开票申请，另一窗口先更新同案账务；原窗口使用旧修订提交。[apps/server/src/lexorder/billing/store.ts:14–25](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/server/src/lexorder/billing/store.ts#L14-L25) 会返回 409。此时按 FAQ 查找所指按钮，当前表单找不到；正确操作仍可用顶部“刷新账务”完成。
- **影响：** 并发冲突后恢复说明错误，帮助技能也会重复该错误指路；不等于计费数据损坏，不重新打开已修复的 BIL-01。
- **建议：** FAQ 明确区分基线编辑器的专用重载与开票／票据操作／新收退款表单的“刷新账务”，核对最新记录和保留输入后继续。同步正本与帮助副本即可，不新增确认步骤或门禁。

**后续复核（DOCS3，`a30138785598238d22c46542813a05825bce7e57`）：仍未关闭。** [第 25 章 FAQ:63](https://github.com/zaenzhang/Lexorder-lw/blob/a30138785598238d22c46542813a05825bce7e57/docs/user-guide-zh/25-billing-data-and-exports.md#L63) 及同名帮助副本也改成统一要求专用重载，并称“刷新账务”不能代替；这仍不适用于没有独立重载按钮的新开票/收退款表单。沿用 B6-03，不重复新增编号。

**最终定点复核与准确恢复路径：** `5b98a9c6040ee81d4f23b6050e3c4d9dc82da01d` 下 `14-billing.md:153` 和 `25-billing-data-and-exports.md:63` 的各自正本/帮助副本仍有该说明；两对完整 blob SHA 分别相同。`fapiao-panel-fixui3a.tsx:49,74,173,181–182` 与 `payments-panel-fixui3a.tsx:48,74,202,217–218` 的新建表单使用当前 view.state.revision，只有保存成功才改变 formVersion。`billing-panel-fixui3a.tsx:27,36,49–53` 的顶部刷新会读取并传入新 state，保留 local draft。对于明确的 409 冲突，新建开票／收款／退款应保留输入 → 刷新账务并处理读取错误 → 核对最新流水及分配对象 → 用原登记按钮提交。既有流水分配在 `payments-panel-fixui3a.tsx:174–176` 仍有专用重载，不能说整页都没有；网络结果未知也不能按此说明盲目重试。到最终 `f8044b8` 之间只有报告/交接，无相关代码或 FAQ 修复。

### B6-04 / P2：无关案件的坏法域文件会阻断全局日历

- **归属提交／固定证据：** BRAND-A `d58e88988f66e9670053f16ac28c1532ec602d84`；[apps/server/src/calendar/service.ts:37–50](https://github.com/zaenzhang/Lexorder-lw/blob/d58e88988f66e9670053f16ac28c1532ec602d84/apps/server/src/calendar/service.ts#L37-L50)。
- **事实与新增依赖：** 为解析任务默认时区，函数在收集日历条目前无条件 `Promise.all` 读取所有可见案件的法域。即使某案件没有任何带日期任务，或调用方关闭了 tasks 来源，也会读取它。`calendar/time-zone.ts:6–9` → [apps/server/src/lexorder/legal-context-store.ts:11–14](https://github.com/zaenzhang/Lexorder-lw/blob/d58e88988f66e9670053f16ac28c1532ec602d84/apps/server/src/lexorder/legal-context-store.ts#L11-L14) → [apps/server/src/lexorder/json-store.ts:8–14](https://github.com/zaenzhang/Lexorder-lw/blob/d58e88988f66e9670053f16ac28c1532ec602d84/apps/server/src/lexorder/json-store.ts#L8-L14) 让非缺文件的 I/O、JSON 或 schema 错误直接向外拒绝整个查询。此依赖是该提交新增；原来的已保存显式时区事件并不需要读取其他案件的法域。
- **真实入口：** [apps/server/src/routes/calendar.ts:162–165](https://github.com/zaenzhang/Lexorder-lw/blob/d58e88988f66e9670053f16ac28c1532ec602d84/apps/server/src/routes/calendar.ts#L162-L165) 的 `GET /calendar/occurrences` 直接等待这个函数，未隔离单案时区读取失败。
- **合成复现步骤（未执行）：** 使用两个合成可见案件。A 已有显式 `Europe/Berlin` 时区的日历条目；B 没有带日期任务，但 B 支持根中的 `.legalwork/legal-context.json` 是无效 JSON（也可用受控读取错误模拟，不改真实案件）。请求 `/calendar/occurrences?from=2026-12-01&to=2027-01-01`。当前路径因 B 的错误整体失败，A 的有效日历也无法返回。
- **影响：** 一份与本次日历结果无关的损坏元数据会影响所有正常案件的全局日历读取；这是可用性回归，不是跨案数据泄漏。单案 occurrence／ICS 导出也增加了预先读取时区的依赖，应在同一修复中核对。
- **建议：** 先筛选实际需要输出的任务，仅按相关案件解析省略的时区，跳过无任务或关闭任务来源的案件；必要时区读取失败应明确局部报错，保留无关案件已保存日历，不能静默改写为另一个时区。显式输入时区和德国专用期间规则继续保留。

**后续复核（`f1dad8c48f207ef5a106394e719304be3707969b`）：仍未关闭。** 该提交恢复普通日历请求既有时区校验错误契约（`packages/types/src/calendar.ts:4–5`、`data-service/core/src/calendar/schema.ts:5–6`，存储层 `calendar/store.ts:258–262` 仍返回 `invalid_timezone`/400），并保留草稿的 IANA 校验；没有修改 `calendar/service.ts:43–46` 的无条件跨案件读取，因此没有切断 B6-04 的触发链。

## 5. UI-REVIEW-3：FIX-UI3A 九项

FIX-UI3A 新组件在初始快照尚未接入；INT9 `c9cf39068eade4fa9197080bd10e401023a1993c` 已接通实际入口。以下判定针对接线后的源码，不把先前交付包等同于当时已生效。

| 原编号 | 判定 | 固定 SHA `c9cf39068eade4fa9197080bd10e401023a1993c` 的主要证据 |
| --- | --- | --- |
| BIL-01 | **已关闭** | [billing/billing-panel-fixui3a.tsx:19–61](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/lexorder/billing/billing-panel-fixui3a.tsx#L19-L61) 保留已访问子页，按连接/凭据/案件重挂载；[billing/fee-arrangement-editor-fixui3a.tsx:109–121](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/lexorder/billing/fee-arrangement-editor-fixui3a.tsx#L109-L121)、[billing/fee-assessment-panel-fixui3a.tsx:62–138](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/lexorder/billing/fee-assessment-panel-fixui3a.tsx#L62-L138)、[billing/payments-panel-fixui3a.tsx:97–170](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/lexorder/billing/payments-panel-fixui3a.tsx#L97-L170) 按记录保留输入与原修订，后台更新不静默替换草稿。 |
| BIL-02 | **已关闭** | [billing/fapiao-panel-fixui3a.tsx:94–119](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/lexorder/billing/fapiao-panel-fixui3a.tsx#L94-L119) 用 latestAction 选择唯一当前回执，新动作清理旧 mutation 反馈；失败红冲保留幂等请求 ID，写入后读取失败由独立错误类型表示。 |
| BIL-03 | **已关闭** | [billing/fee-arrangement-editor-fixui3a.tsx:43–108](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/lexorder/billing/fee-arrangement-editor-fixui3a.tsx#L43-L108)、同文件 `:137–178` 给删除按钮对象/序号，用户增删才产生一次性焦点意图，回到新增/相邻项或添加按钮并播报数量。 |
| OA-01 | **已关闭** | [oa/field-display-fixui3a.ts:5–25](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/lexorder/oa/field-display-fixui3a.ts#L5-L25) 覆盖五种程序的展示映射，未知值保留；[oa/oa-settings-fixui3a.tsx:214–232](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/lexorder/oa/oa-settings-fixui3a.tsx#L214-L232) 给本地/OA/基线及待关联案件传入字段名，比较和写入仍用原值。 |
| OA-02 | **已关闭** | [oa/oa-settings-fixui3a.tsx:257–290](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/lexorder/oa/oa-settings-fixui3a.tsx#L257-L290)、同文件 `:330–369,415–425` 跟踪发起按钮/冲突顺序；成功刷新后回焦后继或标题，用户主动移焦取消意图，后台刷新不抢焦点。 |
| IM-01 | **已关闭** | [notify/apps-state-fixui3a.ts:8–38](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/lexorder/notify/apps-state-fixui3a.ts#L8-L38) 保留按连接/凭据/案件/平台隔离的条件、预览、操作、回执；[notify/apps-section-fixui3a.tsx:94–169](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/lexorder/notify/apps-section-fixui3a.tsx#L94-L169) 不按 settings revision 重挂载，旧预览明确失效，迟到结果写回发起范围，不自动重发。 |
| IM-02 | **已关闭** | [notify/apps-section-fixui3a.tsx:251–263](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/lexorder/notify/apps-section-fixui3a.tsx#L251-L263) 提供文字记录/来源文件打开，使用既有案件相对路径合同；共享案件页 `project-home.tsx:313` 已实际传入 `props.onOpenFile`。 |
| IM-03 | **已关闭** | [notify/apps-state-fixui3a.ts:40–66](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/lexorder/notify/apps-state-fixui3a.ts#L40-L66) 仅翻译已知系统类型/适配器占位，未知值保留；`apps-section-fixui3a.tsx:234–238` 保留 rawContent，导入仍提交 snapshotId，没有改写证据原文或来源 JSON。 |
| AN-01 | **已关闭** | [notify/notify-section-fixui3a.tsx:87–90](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/lexorder/notify/notify-section-fixui3a.tsx#L87-L90)、同文件 `:142–156,264–274,281–317` 的常驻刷新只读 GET，读取/发送状态分开，保存设置或刷新不抹去未知发送结果，也不把最近服务器记录硬配成未知 POST 的回执。 |

### 实际接线、错误与三语

- [apps/app/src/react-app/domains/workspace/project-home.tsx:1–14](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/react-app/domains/workspace/project-home.tsx#L1-L14)、同文件 `:313–314` 已切换收费/企业应用入口并传递文件打开回调；[apps/app/src/react-app/domains/settings/pages/shell-view.tsx:1–15](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/react-app/domains/settings/pages/shell-view.tsx#L1-L15) 已切换 OA/群机器人入口，原挂载位置保留。
- [billing/billing-panel-fixui3a.tsx:27–31](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/lexorder/billing/billing-panel-fixui3a.tsx#L27-L31) 检查保存后的 refetch 结果；[billing/write-refresh-fixui3a.tsx:6–20](https://github.com/zaenzhang/Lexorder-lw/blob/c9cf39068eade4fa9197080bd10e401023a1993c/apps/app/src/lexorder/billing/write-refresh-fixui3a.tsx#L6-L20) 区分“写入已完成、随后读取失败”，没有吞成一般成功。
- 计费服务仍在同案写锁内校验 revision，并先识别幂等重放；新草稿保留不等于跳过并发校验。未确认跨案件或跨连接串用的确定路径。
- 实际调用的既有 `lexorder.im_apps.*` 19 个键，以及 billing.title、oa.title/description、notify.title 在 zh/en/de 均存在。未发现新增缺失的 `t()` 键；页面仍有中文直写说明，不能把“键未漏配”写成所有界面已完整三语化。
- 本次接线新增的收费 FAQ 恢复说明缺口列为 **B6-03**，与上述九个产品逻辑原编号分开，不以此否定已闭合的草稿修复。

## 6. UI-REVIEW-3：FIX-UI3B 十二项与 SH-01

INT9 `4a57c21b9e536c83f35333e9a177e06953610e97` 到达后，已重新核对全部六处入口；新增替代实现不再只是未使用文件。此表与 §5 合计覆盖原 UI-REVIEW-3 的全部 22 个编号。

| 原编号 | 判定 | 固定 SHA `4a57c21b9e536c83f35333e9a177e06953610e97` 的主要证据 |
| --- | --- | --- |
| AM-01 | **已关闭** | [mail/compose-panel-ui3b.tsx:53–55](https://github.com/zaenzhang/Lexorder-lw/blob/4a57c21b9e536c83f35333e9a177e06953610e97/apps/app/src/lexorder/mail/compose-panel-ui3b.tsx#L53-L55)、同文件 `:101–117,169–172` 为字段和附件稳定 ID 生成指纹，区分当前修改与上次草稿回执；`mail-import-dialog.tsx:222` 已实际挂载。 |
| AM-02 | **已关闭** | [correspondence/use-retained-correspondence-state.ts:4–20](https://github.com/zaenzhang/Lexorder-lw/blob/4a57c21b9e536c83f35333e9a177e06953610e97/apps/app/src/lexorder/correspondence/use-retained-correspondence-state.ts#L4-L20) 与 [mail/compose-panel-ui3b.tsx:37–45](https://github.com/zaenzhang/Lexorder-lw/blob/4a57c21b9e536c83f35333e9a177e06953610e97/apps/app/src/lexorder/mail/compose-panel-ui3b.tsx#L37-L45)、`:77–80,101–126,162–167` 按连接/凭据/案件/账号保留状态，以 operation ID 处理迟到结果；`mail-import-dialog.tsx:219–236` 已使用保留视图状态。 |
| AM-03 | **已关闭** | [mail/compose-panel-ui3b.tsx:82–97](https://github.com/zaenzhang/Lexorder-lw/blob/4a57c21b9e536c83f35333e9a177e06953610e97/apps/app/src/lexorder/mail/compose-panel-ui3b.tsx#L82-L97)、同文件 `:145–155,178–181` 用附件稳定 ID，删除/清空后回焦相邻项或文件输入，新写一封回焦收件人；使用同一已接入组件。 |
| AM-04 | **已关闭** | [mail/mailbox-errors-ui3b.tsx:3–10](https://github.com/zaenzhang/Lexorder-lw/blob/4a57c21b9e536c83f35333e9a177e06953610e97/apps/app/src/lexorder/mail/mailbox-errors-ui3b.tsx#L3-L10) 分开显示文件夹和邮件搜索错误；`mail-import-dialog.tsx:85` 已替换旧 `mailboxes.error || search.error`，旧错误不再遮住新动作的错误。 |
| AM-05 | **已关闭** | [wechat/wechat-import-ui3b.tsx:49–110](https://github.com/zaenzhang/Lexorder-lw/blob/4a57c21b9e536c83f35333e9a177e06953610e97/apps/app/src/lexorder/wechat/wechat-import-ui3b.tsx#L49-L110)、同文件 `:172–202` 保留提交快照、进度及最后成功产物，未知结果有准确说明；`project-home.tsx:3` 已切换到该实现。 |
| CW-01 | **已关闭** | [cite-check/workbench-selection-context.tsx:12–74](https://github.com/zaenzhang/Lexorder-lw/blob/4a57c21b9e536c83f35333e9a177e06953610e97/apps/app/src/lexorder/cite-check/workbench-selection-context.tsx#L12-L74) 说明筛选外/页外条目并计算返回页；`workbench.tsx:25,84,344,447,467–477` 已接入 hook、列表 ref 和返回动作；旧 rowId 草稿和保存队列保持。原问题不是写错对象，本轮未扩大其性质。 |
| WPS-01 | **已关闭** | [wps-addin/citation-workspace-ui3.tsx:25–39](https://github.com/zaenzhang/Lexorder-lw/blob/4a57c21b9e536c83f35333e9a177e06953610e97/apps/app/src/lexorder/wps-addin/citation-workspace-ui3.tsx#L25-L39)、同文件 `:48–92` 复用标题搜索和全游标读取，再按 25 条本地分页；`routes/sessions.ts:203–211,284–292` 与 `engine-client.ts:123–138` 支持省略 limit 后遍历 cursor，已排除“只给原 100 条加分页”的疑点。 |
| WPS-02 | **已关闭** | [wps-addin/panels/style-panel-ui3.tsx:75–153](https://github.com/zaenzhang/Lexorder-lw/blob/4a57c21b9e536c83f35333e9a177e06953610e97/apps/app/src/lexorder/wps-addin/panels/style-panel-ui3.tsx#L75-L153) 为结果保留所属版式/来源/产物；[wps-addin/wps-addin-root-ui3.tsx:19–49](https://github.com/zaenzhang/Lexorder-lw/blob/4a57c21b9e536c83f35333e9a177e06953610e97/apps/app/src/lexorder/wps-addin/wps-addin-root-ui3.tsx#L19-L49) 规范化文档身份并按连接/案件隔离。WPS 实际 `index.tsx:9` 已导入新 root，失败或改变选项后不把旧产物说成当前结果。 |
| ARB-01 | **已关闭** | [arbitration/forum-picker-ui3b.tsx:153–180](https://github.com/zaenzhang/Lexorder-lw/blob/4a57c21b9e536c83f35333e9a177e06953610e97/apps/app/src/lexorder/arbitration/forum-picker-ui3b.tsx#L153-L180) 每次打开建立新的编辑对象，只由对应保存结果关闭该对象；案件页 `project-home.tsx:20` 已换新实现，迟到成功不关闭后来打开的编辑器。 |
| ARB-02 | **已关闭** | [arbitration/forum-picker-ui3b.tsx:88–100](https://github.com/zaenzhang/Lexorder-lw/blob/4a57c21b9e536c83f35333e9a177e06953610e97/apps/app/src/lexorder/arbitration/forum-picker-ui3b.tsx#L88-L100) 区分初次失败/缓存刷新失败/成功空目录，常驻只读重读且保留手填输入，沿同一已接入口生效。 |
| MJ-01 | **已关闭** | [matter/laws-field-ui3b.tsx:24–64](https://github.com/zaenzhang/Lexorder-lw/blob/4a57c21b9e536c83f35333e9a177e06953610e97/apps/app/src/lexorder/matter/laws-field-ui3b.tsx#L24-L64) 使用法域值作稳定 ID，用户删除自定义项才回焦；`multi-jurisdiction-editor.tsx:11,18–32,58–63,91–96` 已使用新 LawsField，保留既有比较/去重合同。 |
| MJ-02 | **已关闭** | [matter/case-card-reading-region.tsx:4–8](https://github.com/zaenzhang/Lexorder-lw/blob/4a57c21b9e536c83f35333e9a177e06953610e97/apps/app/src/lexorder/matter/case-card-reading-region.tsx#L4-L8) 为滚动区提供 tabIndex、命名 region、busy 与焦点样式；[matter/case-card.tsx:48–52](https://github.com/zaenzhang/Lexorder-lw/blob/4a57c21b9e536c83f35333e9a177e06953610e97/apps/app/src/lexorder/matter/case-card.tsx#L48-L52) 替换的是实际滚动层，而非外套一个不滚动的 region。 |
| SH-01（原 P3） | **已关闭** | 固定 `894489a51e0854cc1e4ff73a7554f7a92ee4c1e3`：[apps/app/src/components/ui/switch.tsx:17–24](https://github.com/zaenzhang/Lexorder-lw/blob/894489a51e0854cc1e4ff73a7554f7a92ee4c1e3/apps/app/src/components/ui/switch.tsx#L17-L24) 的 Root 收窄过渡属性、Root/Thumb 都使用既有时长/曲线 token，未改 checked/disabled/onCheckedChange、props 或 RTL。 |

### 状态、语言与共享组件边界

- 邮箱/微信缓存包含连接 URL、credentialScope、案件和账号；编码前后检查 operation ID。缓存清理后迟到结果不重建旧状态。WPS 核引面板仍按连接/案件/sessionId 为 key，本次没有引入跨对话局部状态复用。
- 仲裁迟到结果仍可更新所属案件缓存，但不把新开的编辑器当成旧请求的对象。没有新增关闭确认流程。
- WPS 沿用既有 `lang="zh-CN"` 的专用工具页；本轮未将中文内联说明等同于公共三语词条丢失，也未宣称其完整三语化。
- SH-01 的原关注是普通模式 token 一致性。固定 `894489a51e0854cc1e4ff73a7554f7a92ee4c1e3` 的 `packages/ui/src/styles/tokens.css:163,166` 已定义对应 token，`app/index.css:10–11` 实际导入，`styles/design-system.css:130–143` 的全元素 reduced-motion 覆盖保留。**没有把既有减弱动态误报为失效。**
- 本节未确认新的独立 P0/P1/P2。焦点、辅助技术、WPS 宿主和长时间通信结果只作源码审查，未执行运行验收。

## 7. DOCS2、UIREVIEW2 与帮助一致性

### 7.1 DOCS2（480b428）：接线已完成

归属：`480b4288b2f5e5684dde40b63cf1c4e3d557748c`；证据固定 `cfaffc8c21cac605d8ebe2d413e42498c1812859`。

- [docs-site/.vitepress/config.mts:8–30](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/docs-site/.vitepress/config.mts#L8-L30) 通过模块相对 URL 读取既有 `docs/user-guide-zh/navigation.json`，真实赋给 nav/sidebar；srcDir、README 重写、base、搜索和 Vue 解析保留。不是只修改 JSON 而没有消费接点。
- 按该快照的目录元数据静态核对，4 个导航项和 58 个侧栏项的目标均有对应手册文件；根路径沿用 README → index 重写。没有把后来的第 24/25 章视为此时已进入导航。
- [apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md:8–14](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md#L8-L14) 保留网站登录动作优先；中文律迹如何使用的问题转给已安装的 lexorder-help，以加载结果中的确切资源路径读取。缺包时说明版本/可用性边界，不宣称新包已安装。
- [apps/server/resources/lexorder/skills/lexorder-help/SKILL.md:9–21](https://github.com/zaenzhang/Lexorder-lw/blob/cfaffc8c21cac605d8ebe2d413e42498c1812859/apps/server/resources/lexorder/skills/lexorder-help/SKILL.md#L9-L21) 与对应主题表有明确读取合同；期限路径为案件对话计算、案件首页审阅/登记候选，没有创造独立计算页面。
- 第 15 章帮助副本补齐已有企业应用说明，没有新增网络动作。用户现有已安装帮助副本的升级、构建/生成库存和站点运行仍未在本轮执行。

本项未确认新增 P0/P1/P2；源码接线完整不等于已构建或发布文档站。

### 7.2 UIREVIEW2（f274a8c）：六组帮助增补与实际源码相符

归属：`f274a8cc7fb62a022b7f8aba32ecb97462656613`。六组中文正本与帮助副本的变更片段逐字一致；回读源码后，搜索、键盘、加载错误和操作反馈均有对应实现。

| 帮助页 | 对应源码与边界（固定 c9cf39068eade4fa9197080bd10e401023a1993c） |
| --- | --- |
| 04-evidence | `chronology-file-picker.tsx:25–48` 搜索/空态；`chronology-panel.tsx:82,206–208,222` 阅读区键盘入口和独立 OCR 重读。 |
| 13-redaction | `redaction-preview.tsx:329–331,432–441` 区分初次读取失败与空批次，刷新失败保留已有结果，使用实际重试入口。 |
| 14-billing | 币种、上次操作、下载请求与宽表格说明对应实现；后续 INT9 新增 FAQ 的不准确重载指引单列 B6-03，不归到本次原增补。 |
| 16-engine-workbench | `workbench-reader.tsx:60–61`、`workbench-citation.tsx:79–80,135–136` 可聚焦阅读区；`workbench.tsx:277–284,383–386,416–420` 输入错误和首次/刷新状态区分。 |
| 17-mail-wechat | `mail-settings.tsx:59–62,82,131–143` 表单进入/退出焦点与保存刷新顺序；`mail-import-dialog.tsx:88–90` 搜索空态。 |
| 20-wps-addin | `template-panel.tsx:22–34`、`style-panel.tsx:18–28` 空目录重读；生成/排版/打开反馈分开，未将原 WPS-02 的旧产物归属缺陷当作本段已经解决。 |

本提交本身只有帮助及接线记录，没有重新改业务源码。原 UIREVIEW2 后续交互建议已经通过 UI3A/UI3B 的对应编号另行复核；不重复计数。没有运行 docs:generate、docs:check、站点或图形验收。

### 7.3 DOCS3：第五项 INT9 已到达并完成增量核对

随后到达的 `a30138785598238d22c46542813a05825bce7e57` 已纳入本轮。至此 INT9 的 FIXSEC01、FIXUI3A、FIXUI3B、UIREVIEW-3、DOCS3 五项都已按实际实现核对，先前阶段的“DOCS3 尚未到达”不再是最终状态。

- **导航与帮助路由：** `navigation.json:157–169` 增加第 24/25 章，既有 VitePress 仍消费这份导航；`00-index.md:28–41`、`README.md:12–15`、`23-faq.md:73–101` 补入口和 23→24→25 连续阅读。两份帮助技能分别在中文主题表增加 24/25，保留 22 配置、14 收费业务和 15 Webhook 路由；原中文包读取约定、登录动作优先及缺包回退没有改变。
- **入口与覆盖清单：** `24-im-apps-connected.md:8,56–57,75–77` 清除第 22 章过期首部解释，补现有材料打开、预览失效和会话内恢复边界；`lw-screens.md:19,123,173` 把企业应用列为已接入、依配置可用，并明确只是该组源码增量核对。实际入口和保存链已在 §5 复核。
- **生成器与库存一致：** `scripts/help-docs.mjs:131–132` 和 `docs/user-guide/screens.json:302–312` 对同一两个企业应用面板使用第 24 章，案件面板来源指向实际挂载的 `apps-section-fixui3a.tsx`。这是映射文本核对，未运行生成器、站点或构建。
- **能力边界：** `15-integrations.md:123,143` 修正旧章节链接，把群 Webhook/ICS 与已接入的企业应用 API 分开。`18-arbitration.md:46–48` 的“机构期间已接入”能追到 `apps/server/src/lexorder/deadlines/service.ts:185–218,222–264`：规则/触发事实检查、`computeArbitrationAwareCnPeriod` 调用、送达地提示和 draft 状态均仍存在。这里只确认文档与源码相符，不对规则法律正确性作额外结论。
- **副本：** 本提交实际修改的 11 对中文 Markdown 正本与 `lexorder-help/references` 对应副本，变更补丁逐项一致；不存在本次只更新正本、遗漏其随包副本的改动。
- **保留发现：** `25-billing-data-and-exports.md:63` 又把所有保存冲突统一指向专用“重新载入”按钮。这是 B6-03 的同一误导扩展到新页面，不因本次导航/副本接线完成而关闭，也不重复计一个新问题。

固定证据：[DOCS3 集成提交](https://github.com/zaenzhang/Lexorder-lw/commit/a30138785598238d22c46542813a05825bce7e57)。第 14 章下载按钮文案改为页面现有“导出中文 Word 账单”中的“下载中文账单”；下载副本与案件账务记录仍分开说明。

## 8. BRAND-A：内部标识、历史与版权边界

### 8.1 已到达实现提交的覆盖

下列为本轮实际到达并审阅的品牌实现提交；报告进度提交只记录成果，不当作产品修复。该表按到达次序记录分组实现；最终共享交接见 §8.2，表中“未确认回归”不表示全部品牌编号已经完成。

| 固定提交 | 已核对范围 | 结论与边界 |
| --- | --- | --- |
| [`1de9c83d`](https://github.com/zaenzhang/Lexorder-lw/commit/1de9c83decb05cece8c93672632ec52e28b20a7a) | H01–H05：README、下载核验、TERMS、SECURITY、上游签名政策来源说明 | 当前发行与上游安装器、真实第三方服务/条款/签名主体区分；上游版权、历史作者和第三方许可保留，没有冒称本发行已签名。 |
| [`992aa82e`](https://github.com/zaenzhang/Lexorder-lw/commit/992aa82e357324bd200e2b95d587df7c08393c5b) | D01/D09/D10：更新源、架构下载、发行包装、反馈模板 | 空源保持 unavailable，feed-only 不再隐式回上游；D01 共享发布页仍有待接点。发行包装新问题 B6-01/B6-02 已独立记录。 |
| [`29c804c9`](https://github.com/zaenzhang/Lexorder-lw/commit/29c804c90774b92fe62ea7fc043312f988abb8dd) | S01/S02/U05/U07：Office manifest/协议/离线页、新作者 fallback | 活动按钮与离线 shell 同为 lexorder://open，匹配宿主；shell 6→7、redirector ETag v1→v2 与 bootstrap 保持。GUID、LegalWork.* 资源 ID、语言/版本保存键、显式 reviewer 和历史作者未被重命名。这里只核文本与协议，不宣称实际 Office 图形、安装效果通过。 |
| [`ede58385`](https://github.com/zaenzhang/Lexorder-lw/commit/ede583853a06839838a80a371838365878719649) | S04/U10：支持请求与本地帮助 | 默认订阅关闭时客户端和服务端都在请求上游前停用第三方联系人/工单；本地 Ask、诊断、日志导出和启动恢复保留。真实启用的 Eigenwelt 联系人/工单保持实际身份、认证与目标；共享说明仍有未闭合项。 |
| [`d58e8898`](https://github.com/zaenzhang/Lexorder-lw/commit/d58e88988f66e9670053f16ac28c1532ec602d84) | S11/S12/X01 及日历/草稿工具默认时区 | RequestSchema 保留省略值，显式时区优先；旧草稿/同 ID 项/计算回执优先于新默认。任务筛选与返回时区一致，德国/英国专用规则仍保持 Berlin/London；新增无关案件读取依赖见 B6-04。 |
| [`45f875eb`](https://github.com/zaenzhang/Lexorder-lw/commit/45f875eb7923f81a27f9c8a8dd13e45541309812) | D07/D06 Office：新本机 CA 显示名与旧 CA 清理 | OpenSSL/WebCrypto 共用新显示常量，现存有效证书仍直接复用；新旧 CA 均保留清理路径，证书文件名、指纹语义和 manifest GUID 不改，没有重写存量证书或上游代码签名主体。 |
| [`ab119a14`](https://github.com/zaenzhang/Lexorder-lw/commit/ab119a14b8dc0f0e22562d7569ed461694e620b4) | D03/D04/D05/D06/D08/D11：17 个桌面文件的自有文案、日志文件名、HUD、演示显示名 | IPC、权限判断、header、诊断格式/schemaVersion、旧数据目录、演示 profile/appIdentifier 和真实第三方名保留。HUD 使用既有 state 的 appName 和同键 zh/en/de。support-bundle:73 与 main:404 的通用 replace 正确生成 lexorder-diagnostics 文件名，未发现派生名回归。 |
| [`c6d8d388`](https://github.com/zaenzhang/Lexorder-lw/commit/c6d8d388fbe3d2eb1e05d4f63889645627c5a6a0) | D09 跟进 | B6-01 已静态关闭；B6-02 排除异版 manifest 后仍缺资产集合校验，部分关闭。 |
| [`1636e8b0`](https://github.com/zaenzhang/Lexorder-lw/commit/1636e8b084678133bd0734da92b28f0cb15b57ed) | S03/S06/S07：新日历生成者、新 DCR 显示名、Google Workspace 自有提示 | calendar/ical.ts:50–51 仅改新 PRODID；:81–103 保留 UID、legalwork-file:、x-legalwork-* 及旧 ICS。mcp-probe.ts:477–484 只改新注册 client_name；:509–524 与 plugin-import-checks.ts:64–75 保留原 client_id/secret 和已有注册。Google OAuth 真实配置/目标/凭据不改。 |
| [`798442de`](https://github.com/zaenzhang/Lexorder-lw/commit/798442de68a137070f9bb095b8142136d7441ade) | X02：独立数据服务日历生成者 | data-service/core/src/calendar/ical.ts:60–61 的新 vcalendar PRODID 与本地生成器一致；事件 UID、附件 URI、扩展属性及日期处理保留。 |

按基线至该阶段的变更清单，没有 LICENSE、NOTICE 或 THIRD_PARTY_NOTICES 文件的修改。对实际改到的协议、包名、OAuth 已存身份、日历 UID、资源 ID、数据路径、旧证书清理和历史作者另做了代码核对，未确认错误的全局替换。新建产物的显示生成者/默认作者与历史记录分开处理。

### 8.2 尚未闭合的品牌共享接点（最终交接已到）

这些是原品牌审计的共享接线边界，不重复作为新 B6 编号统计。随后 `83b5574478ef92b98683cdb9f3e765c90797fc06` 新增了 [INTEGRATION-BRAND-SHARED.md](https://github.com/zaenzhang/Lexorder-lw/blob/f8044b83d7e5eb83f6f8eb6687c2133eb548936a/docs/lexorder/integration/INTEGRATION-BRAND-SHARED.md)，`f8044b83d7e5eb83f6f8eb6687c2133eb548936a` 完成 BRAND-A 报告。两者没有新增产品代码；交接第 5/91 行明确“共享接线尚未实施”。先前阶段的“交接文件未出现”现更新为“交接已到、实现仍待接入”。

- **D01 部分关闭：** 最终快照 `apps/desktop/electron/main.mjs:207` 仍直接用 RELEASE_REPOSITORY 拼发布页；repository 为空时产生 `https://github.com//releases/latest`。发行 feed 的 unavailable 已处理，发布页的空值分支仍需接线。交接 `:11–15` 已明确消费 RELEASE_PAGE_URL，不能把清单当成实际修复。
- **S04 服务端路径已落实；U10 共享说明部分关闭：** 默认订阅关闭时上游联系人/工单在发起前停用，但 `support-menu.tsx:26–27,65–66` 选择的 `support.description_signed_out` 仍声称登录桌面后可发报告；仅登录不能改变关闭的开关。最终 `apps/app/src/i18n/locales/en.ts:5766–5768` 还保留 `Ask LegalWork`，真实按钮 `apps/app/src/react-app/domains/session/sidebar/support-menu.tsx:74` 消费该键，而新英文 `docs/user-guide/troubleshooting.md:65` 已写 Ask Lexorder。这是同一共享接线未完成在手册中的影响，不新增重复问题。交接 `:44–45` 正确保留真实第三方工单对象，不可把 Eigenwelt 确认标题冒改成自有客服。
- **其余共享显示：** D02 安装 overlay 的四项权限/元数据、D03 main 原生提示，以及 U04/U05/U06/U12/U13/U15/U16 的三语主表和 settings 接点仍待实施，见交接 `:21–22,41–50`。D04 的通用诊断文件名派生已经兼容，不需要另改。
- **中文与生成产物：** H07/H08/H09/H10、中文时区说明需要同步正本与随包副本，见交接 `:58–78`。英文 canonical 源已更新并有既有生成链，不代表生成产物或用户安装副本已更新；本轮没有运行生成/打包。
- **H13 正式版消费：** 交接 `:85–87` 明确 dev 使用本仓库源码，而正式版仍返回 `npx -y legalwork-ui-mcp`，本轮没有发布 npm 包。仓库源码、实际 discovery 路径和复制配置已核对；正式版资源/发行接线仍不能据此判已完成。
- **缺陷关闭边界：** BRAND-A 报告中的 D09、S11/S12/X01“已实施”指改动已提交，不能代替 B6-02/B6-04 的具体失败路径修复；该次仅文档追加也没有改变 B6-03。注册和 INT4 记录要在实际共享接线后维护。

以上最终证据固定为 `f8044b83d7e5eb83f6f8eb6687c2133eb548936a`；本任务没有修改这些共享文件。

### 8.3 随后到达的品牌代码增量

以下提交继续按固定 SHA 核对，未把显示名称替换推导为内部标识、历史内容或已部署产品的迁移：

| 固定提交 | 证据与静态结论 |
| --- | --- |
| [`97040824`](https://github.com/zaenzhang/Lexorder-lw/commit/9704082413425514ed0f7bd0598e2e4f44ff9e9d) | 8 个文件的自有错误说明改为已配置的平台/发布者；`data-service/self-hosted/src/eigenwelt/connect.ts:59,87`、`state.ts:37` 和 `data-service/updater/src/updater.ts:87,103` 的认证、issuer/JWKS、指纹、公钥/签名和最低版本判断保留。真实服务 URL、错误代码和协议未被改为虚构的 Lexorder 服务。 |
| [`50ea0edc`](https://github.com/zaenzhang/Lexorder-lw/commit/50ea0edcbd908a100a19220a9001420a8eb22092) | 13 个文件的固定能力/工具说明。`legalwork-capabilities-knowledge.ts:14–22,61–65,105–117` 用 Lexorder 产品身份、中文 lexorder-help，但保留 `legalwork_skill_read`、`legalwork.capabilities` 及既有挂载机制；`legalwork-runtime-config.ts:354–364` 保留 legalwork agent key、继承和定时权限。LegalMemory 明示 Eigenwelt Labs 第三方归属，服务/工具 ID 不改。 |
| [`f0729e93`](https://github.com/zaenzhang/Lexorder-lw/commit/f0729e93fc64b661ff698e9a45e0d6b17f8fcfeb) | 15 个文件的服务端文字及新建默认值。`project-store.ts:214–244` 仍先取 LEGALWORK_PROJECTS_DIR/nativeDirectory，只把无配置的新项目目录设为 ~/Lexorder/Projects，保留同名递增。`project-file-sync.ts:200–208`、`project-sync.ts:734–742` 只改无名冲突副本 fallback；`push/apns.ts:26–32` 保留预览隐私、正文和线程判断。未增加旧项目/历史正文迁移。 |
| [`f1dad8c4`](https://github.com/zaenzhang/Lexorder-lw/commit/f1dad8c48f207ef5a106394e719304be3707969b) | 普通日历请求恢复既有 invalid_timezone/400 契约，草稿 IANA 校验保留，未确认新增缺陷；**B6-04 仍未关闭**，见该项后续复核。 |
| [`82b8e967`](https://github.com/zaenzhang/Lexorder-lw/commit/82b8e9677201751769e82d315cea0d4670e73188) | `shell-config.tsx:110–114,153–159,245–253` 只改默认品牌，已保存/组织自定义优先级保留。`apps/app/scripts/lexorder-html-branding.ts:12–31` 只处理已知 HTML 标题/icon，Vite 的 Electron 相对 base 与 Office /word-addin/ 保留。`word-addin.ts:269–270,288–290,319–360` 保留 LegalWork.Icon* ID 与静态缓存。4 个新 PNG 的签名/IHDR 尺寸为 16/32/80/180；SVG 无外部资源。仅静态结构审查，未渲染图标，也未改许可证挂载。 |
| [`80e66612`](https://github.com/zaenzhang/Lexorder-lw/commit/80e6661266505a7f65f86c7c4801b9dc855d2f36) | 实际 userData 从 `main.mjs:497–509,2119–2123` 贯通 bridge、`mcp-view.tsx:293–314,705–706` 到 `extension-detail-modal.tsx:125–164,593–598,645–676`。dev 的 node/仓库入口及 prod 的 npx/-y/legalwork-ui-mcp 启动参数保留；宿主环境对象原本只有 discovery 路径，新增筛选未丢必需变量或复制 token。`packages/legalwork-ui-mcp/index.mjs:41–74,161–164` 保留显式覆盖、旧目录、server/tool 名及 JSON 字段；package 作者、MIT 和上游归属保留。未执行实际 MCP 启动。 |

以上文件名未写目录前缀时，服务端位于 `apps/server/src/`，renderer 位于 `apps/app/src/react-app/` 对应 domain/shell 路径；具体文件见各固定提交差异。未确认这 6 项增量引入其他 P0/P1/P2；尚未关闭的共享边界仍以 §8.2 为准。

### 8.4 最后一批品牌显示、作者与英文手册

这 7 个实现提交均为 `5b98a9c` 的祖先；最终 `f8044b8` 只补共享交接和报告，没有再改以下产品实现。共覆盖本轮 23 个 BRAND-A 实现提交，未发现额外的内部标识或上游版权误改。

| 固定提交 | 已核对证据与结论 |
| --- | --- |
| [`6152c3ec`](https://github.com/zaenzhang/Lexorder-lw/commit/6152c3ecdf0d1cd0dee23d02f56ef424c0e6ad26) | `apps/app/src/app/lexorder-brand-messages.ts:1–74` 为日历、权限、启动/连接与可选第三方说明提供 en/zh/de 同组文案；`apps/app/src/i18n/index.ts:17,32` 的实际 Language 仅这三种。`components/chat/calendar-event-draft-card.tsx:41,102,176` 使用 useLocale，动作值仍 legalwork；capture/voice 只换权限错误说明。`react-app/shell/session-route.tsx:2837–2840` 沿已有 subscription 开关隐藏内置推广回调，保留自配提供商入口。未确认缺失键、权限行为或日历状态回归。 |
| [`8d5241bf`](https://github.com/zaenzhang/Lexorder-lw/commit/8d5241bf453e2ccd21e8a3ec7c1455f058d09dd1) | `apps/app/src/react-app/domains/connections/provider-auth/store.ts:302,688,720,739,777`、同目录 modal `:1068`，以及 `domains/wiki/use-research-wiki.ts:20`、`shell/desktop-runtime-boot.ts:120,138,199`、`shell/route-workspaces.ts:136` 只把既有错误文字接入三语模块；原错误条件、权限目标、请求/重试流程、返回值和原始超时信息保留。 |
| [`dc2c513f`](https://github.com/zaenzhang/Lexorder-lw/commit/dc2c513fb25bc65699b5d57f52e3ad3aff5f13d3) | `apps/app/src/react-app/domains/session/surface/session-surface.tsx:261–285,1160–1166` 只更改新生成的复制/导出文本的 assistant 标题，原消息对象和正文不写回、不做全局替换；既有历史消息被再次复制时也会用新显示标题。`apps/app/src/app/constants.ts:158–185,618–629` 保留 LegalMemory 真名、服务/官网/图标和 legalwork-ui 内部标识，第三方说明三语明确、featured=false。内置浏览器/skill creator 指令仅换产品自称；既有 skill creator“必须工具创建”与末尾“手写 SKILL.md”的矛盾未由本提交引入或修复，不作本轮新编号。 |
| [`703759f1`](https://github.com/zaenzhang/Lexorder-lw/commit/703759f1b27d273b004b1898b0ed3a0dda04a490) | `apps/orchestrator/src/lexorder-brand.ts:1–2` 保留 LEGALWORK_ELECTRON_APP_NAME 显式覆盖。`apps/orchestrator/src/cli.ts:2478–2485,2509–2513,2532,3418–3432` 保留 legalwork start/serve/status、--legalwork-*、legalwork-server 和 X-LegalWork-Host-Token；TUI `src/tui/app.tsx:473–491` 只换标题，连接字段/条件不变。`apps/server/src/cli.ts:173–176` 只换启动日志；没有二进制、JSON 或鉴权协议重命名。 |
| [`575df098`](https://github.com/zaenzhang/Lexorder-lw/commit/575df098db6f564cd668cabf1d8e9745e3c2f84e) | `apps/server/resources/core-opencode/skills/docx-edit/assets/docx-agent.mjs:37,149–156,176–184` 统一新 reviewer 默认值 Lexorder Reviewer，保留 --author > plan.author > 默认值；`docx-edit/SKILL.md:198–202,210–214` 与实现一致。原 fromBuffer/applyReview、已有作者读取、@eigenpal 及 Apache-2.0 说明保留，没有新增历史作者遍历改写；未运行 DOCX 往返或展开未改的 vendor 引擎。legalwork-help 的 name/tool/内部链接保持，技能文件只作为被审数据读取。 |
| [`5cf844fb`](https://github.com/zaenzhang/Lexorder-lw/commit/5cf844fb3db44c323734d2eb3a718b1b4659c104) | 14 篇英文手册以本地/自配提供商为默认，Eigenwelt 账户、托管同步和支持写明条件。最终 `docs/user-guide/email.md:11,14,18,22–36` 保留真实 Microsoft 注册名及已有 Eigenwelt 通道；`settings-privacy.md:126` 与 `troubleshooting.md:61,67–70` 保留真实更新源、本地诊断和可选第三方支持边界。原内部 legalwork://app 链接不做全局替换；部分精确按钮标签先于共享词典，具体影响归 §8.2。 |
| [`2993fe7c`](https://github.com/zaenzhang/Lexorder-lw/commit/2993fe7c10981a991286150d941387e50b06c8a7) | 12 篇英文手册及 `docs/word-addin.md`。`docs/user-guide/calendar.md:33,35` 对齐已经先落地的 Add/Update/Added project calendar；最终 `docs/word-addin.md:133–147` 的 shell-v7、lexorder://open、lw-redirector-v2、可选 HTTPS support 与 `apps/server/src/word-addin-shell.ts:45`、`apps/server/src/lexorder-brand.ts:2–3,7–20` 一致。保留 LEGALWORK_WORD_ADDIN*、HTTP token header、manifest 稳定 ID 与第三方名称。 |

英文手册生成链已定点核对：最终 `scripts/help-docs.mjs:231–238` 将 canonical `docs/user-guide/*.md` 映射到 legalwork-help/references，`scripts/gen-core-skills.mjs:63` 收入生成列表，`apps/server/package.json:15` 在 build 调用该生成器。因此不把“只改英文 canonical 源”误报为漏改独立维护的英文镜像；**未运行生成/构建，也未验收生成产物或安装副本。**

范围内对比共 292 个路径，没有 LICENSE、NOTICE 或 COPYING 文件变更；对实际涉及的第三方 attribution、作者优先级、权限、旧目录、协议、资源/工具 ID 和既有数据另做了上述直接核对。没有把品牌审计的所有 LegalWork/Eigenwelt 出现位置都当作应删除的文字。

## 9. 最终范围、交付与核验

### 9.1 范围核对

最终对比起点不含 `4b978b947380027871c3e06ffbed2828f4f58277`，终点包含 `f8044b83d7e5eb83f6f8eb6687c2133eb548936a`。GitHub compare 返回 87 个提交、292 个文件路径，未截断。分组如下：

| 分组 | 实际修复/集成提交 | 审查落点 |
| --- | --- | --- |
| B5-01 / B5-02 | [`bbf6df11`](https://github.com/zaenzhang/Lexorder-lw/commit/bbf6df112ec3c0b3b0e2909ab2a23953db277344)、[`32ad7e83`](https://github.com/zaenzhang/Lexorder-lw/commit/32ad7e833d6c4e9750c99d9b18b739dbd8b8c4a6) | §2 |
| DOCS2 / UIREVIEW2 | [`480b4288`](https://github.com/zaenzhang/Lexorder-lw/commit/480b4288b2f5e5684dde40b63cf1c4e3d557748c)、[`f274a8cc`](https://github.com/zaenzhang/Lexorder-lw/commit/f274a8cc7fb62a022b7f8aba32ecb97462656613) | §7.1–7.2 |
| FIX-SEC01 | [`deda2fbb`](https://github.com/zaenzhang/Lexorder-lw/commit/deda2fbb95039f3fb6f64467fdb8846959e919a6)、[`22a4e5a7`](https://github.com/zaenzhang/Lexorder-lw/commit/22a4e5a702b2902278f01b6bc9238dc409d401b6) | §3 |
| FIX-UI3A | [`1d7aa29a`](https://github.com/zaenzhang/Lexorder-lw/commit/1d7aa29a7ec481631cf75bd6c02cb1cbc6967a49)、[`6a721f5b`](https://github.com/zaenzhang/Lexorder-lw/commit/6a721f5bf88df16d85c155742cc6dad0196df796)、[`9ccfd581`](https://github.com/zaenzhang/Lexorder-lw/commit/9ccfd581c4c97e7981c988422fb2e46c85cef6bc)、[`9dd36b87`](https://github.com/zaenzhang/Lexorder-lw/commit/9dd36b870939fdde53261836d905935cd266003d) | §5；实际接线另见 INT9 |
| FIX-UI3B | [`f65dec90`](https://github.com/zaenzhang/Lexorder-lw/commit/f65dec903b0ee7592b61340030ca9190e67b5aa2)、[`fb7fac12`](https://github.com/zaenzhang/Lexorder-lw/commit/fb7fac121a6d425673344fe2d9510022deb40fdb)、[`1eca7fe5`](https://github.com/zaenzhang/Lexorder-lw/commit/1eca7fe57e8799d3a2904d2d7b94eb387b18b363)、[`e28f3b13`](https://github.com/zaenzhang/Lexorder-lw/commit/e28f3b13ed315ebc6dc57924a104337a5cc57ea1)、[`3ae646f0`](https://github.com/zaenzhang/Lexorder-lw/commit/3ae646f01bc79e41014d96f3fd0f75f7ddcec78b)、[`25f09bb4`](https://github.com/zaenzhang/Lexorder-lw/commit/25f09bb440ef7d12e9d79b96e875b3ab936f55e5) | §6；实际接线另见 INT9 |
| INT9 五项 | [`ea71b2eb`](https://github.com/zaenzhang/Lexorder-lw/commit/ea71b2eb5e386d04d53e4212c3fc0b71ad0fa983)、[`c9cf3906`](https://github.com/zaenzhang/Lexorder-lw/commit/c9cf39068eade4fa9197080bd10e401023a1993c)、[`4a57c21b`](https://github.com/zaenzhang/Lexorder-lw/commit/4a57c21b9e536c83f35333e9a177e06953610e97)、[`894489a5`](https://github.com/zaenzhang/Lexorder-lw/commit/894489a51e0854cc1e4ff73a7554f7a92ee4c1e3)、[`a3013878`](https://github.com/zaenzhang/Lexorder-lw/commit/a30138785598238d22c46542813a05825bce7e57) | §3、§5–7 |
| BRAND-A 23 个实现/用户文档提交 | §8.1 的 10 个、§8.3 的 6 个、§8.4 的 7 个 | 已逐组列固定提交、必要调用证据与局限 |
| BRAND-A 共享交接 | [`83b55744`](https://github.com/zaenzhang/Lexorder-lw/commit/83b5574478ef92b98683cdb9f3e765c90797fc06) | §8.2，只新增交接单，尚未修改共享实现 |

上述实现/用户文档提交共 44 个，另有 1 个共享交接、32 个任务/进度记录提交，以及范围内本报告的 10 个早期分段，合计 87。已逐个以父提交对比核对 32 个记录提交的文件元数据，均仅涉及 `docs/lexorder/review/`、`integration/` 或 `dispatch/`，没有依靠提交标题漏放产品代码。之后到达的 `83b5574/d3e45ff/f8044b8` 也已查明仅为交接和品牌报告；没有新的产品修复改变 §4 的最终状态。

### 9.2 本任务写入与验证边界

- 本任务唯一新增文件为 `docs/lexorder/review/CODE-REVIEW-B6.md`；创建后只更新此文件。没有创建分支/PR、强推、改代码或改共享文件。
- 已逐个读取前 11 个分段提交的文件清单，全部只有本报告；范围对比中本报告状态为 added。收尾仍用同一路径更新，最终提交 SHA 随交付回复给出。
- 分段提交记录：[`9dca1158`](https://github.com/zaenzhang/Lexorder-lw/commit/9dca1158c046961f132bb9c93a81d918845a3270)、[`98afcd3c`](https://github.com/zaenzhang/Lexorder-lw/commit/98afcd3cce74790acd1712572b1eaec63a128c25)、[`bc7ad544`](https://github.com/zaenzhang/Lexorder-lw/commit/bc7ad544781e96b21d411c0030e75d7b1c3008f0)、[`de89859c`](https://github.com/zaenzhang/Lexorder-lw/commit/de89859c1fb27131c10b058225852623623e6b21)、[`1e917062`](https://github.com/zaenzhang/Lexorder-lw/commit/1e917062591a54d03839b35e586bd9adf8ee40a5)、[`3987d735`](https://github.com/zaenzhang/Lexorder-lw/commit/3987d735b98fc6802ca875cc9ec75005a13e8c62)、[`558d1b90`](https://github.com/zaenzhang/Lexorder-lw/commit/558d1b90d3507f850dba0a6a8644519a11048962)、[`0cc23fc9`](https://github.com/zaenzhang/Lexorder-lw/commit/0cc23fc980860c69b498865ec042a7f93d193d53)、[`ba1dce48`](https://github.com/zaenzhang/Lexorder-lw/commit/ba1dce48142dfce485b44a12cf6e04c502c84307)、[`bd5b8fba`](https://github.com/zaenzhang/Lexorder-lw/commit/bd5b8fbae20674a3eb78bb03230c2452dd561765)、[`2ea4ed68`](https://github.com/zaenzhang/Lexorder-lw/commit/2ea4ed681e0653abdc3a941ce85bda09c14f6915)。本段之后的收尾提交可从本文件历史及交付回复定位。
- 核验以必要片段、变更、原编号、实际导入/路由、状态/修订/身份范围、三语查找、生成入口和固定 SHA 为依据。引用的文件行号属于对应固定版本，后续行号变化不影响该证据指向。
- 没有执行项目测试、类型检查、构建、文档生成、GUI/Office/WPS、引擎、网络平台操作、发行/npm 发布、证书库操作或工单/邮件发送。合成复现步骤均未执行，不以静态推导冒充运行结果。
- GitHub 写入结果和提交文件清单用于确认报告已进入 main；它们不构成产品测试结果。后续共享集成或缺陷修复应按新提交再复核，不能把本次关闭状态套用到尚未审查的未来改动。


## 进度

- 2026-12-07：完成 §1–2；B5-01、B5-02 静态已关闭。下一节：DOCS2/UIREVIEW2、SEC-01、UI3A/UI3B/SH-01 与期间新增 INT9/BRAND-A。

- 2026-12-07：完成 §3；SEC-01 与金额候选静态关闭，已追入 INT9 `ea71b2e`，明确保留取消／超时／解析器资源限制及未定级观察。下一节：DOCS2/UIREVIEW2、已到达 UI3A 接线、UI3B/SH-01 与 BRAND-A 增量。

- 2026-12-07：完成 §4；BRAND-A 新确认 B6-01/B6-02（均 P2），固定 `992aa82`，复现步骤未执行。仍继续 UI、文档与后续品牌增量。

- 2026-12-07：完成 §5 和 B6-03；INT9 `c9cf390` 后 UI3A 九项均静态关闭，收费 FAQ 为新 P2 文档缺口。下一节：UI3B/SH-01、DOCS2/3 与品牌后续增量。

- 2026-12-07：确认 B6-04（P2），固定 `d58e889`；任务默认时区解析新增全局日历的无关法域依赖。复现仅静态推导，未修改合成或真实案件文件。UI3B/SH-01 接线复核已收到，继续逐项入表。

- 2026-12-07：完成 §6；已追入 `4a57c21` 与 `894489a`，UI3B 十二项和 SH-01 静态关闭；连同 §5 已逐条覆盖 UI-REVIEW-3 全部22项。下一节：DOCS2/3、品牌汇总与最终截止。

- 2026-12-07：完成 §7.1–7.2；DOCS2 导航/帮助及 UIREVIEW2 六组增补静态闭合。DOCS3 等 INT9 第五项到达后按新增差异核对；继续品牌汇总与最终截止。

- 2026-12-07：追入 BRAND-A `c6d8d388`；B6-01 静态已关闭，B6-02 异版过滤已修但资产引用归属仍未校验，更新为部分关闭。保留初次发现的证据和后续复核，未执行包装器。

- 2026-12-07：完成 §7.3、§8；覆盖到品牌 `1636e8b/798442d`，保留 D01/S04/U10 等共享边界；未把缺少的 DOCS3/BRAND-SHARED 提交预先认定已完成。正在核对最终 main 增量及报告交付。

- 2026-12-07：完成 DOCS3 第五项接线和 9704082/50ea0ed/f0729e9/f1dad8c/82b8e96/80e6661 六组品牌增量；B6-03/B6-04 未关闭。最终产品快照固定为 `5b98a9c6040ee81d4f23b6050e3c4d9dc82da01d`，该快照内剩余品牌/手册增量及最终总评继续分段提交。

- 2026-12-07：完成 §8.4 最后 7 组品牌实现和英文手册；共享交接 `83b5574` 与品牌收尾 `f8044b8` 已到，最终截止顺延至 `f8044b83d7e5eb83f6f8eb6687c2133eb548936a`。仅交接未落地的共享项已更新，B6-01 已关闭、B6-02 部分关闭、B6-03/04 未关闭不变。下一段提交最终总评及范围/写入核验记录。

- 2026-12-07：**LW-REVIEW-B6 完成。** 最终产品截止 `f8044b83d7e5eb83f6f8eb6687c2133eb548936a`；25 个原正式编号静态已关闭，金额候选另已关闭；新问题 B6-01 已关闭、B6-02 部分关闭、B6-03/B6-04 未关闭（剩余 3 个 P2，未确认新增 P0/P1）。DOCS2/UIREVIEW2、INT9 五项、BRAND-A 23 组实现与最终共享交接均已覆盖；共享待实施/未生成/未发行边界已明确。本任务只新增并分段维护本报告，已提交 main；运行验收未执行。
