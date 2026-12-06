# LW-P7A 阶段 7A：数据去向显示、国内转写、密钥存储（长任务）
目标：看得见每类数据发往哪里（域名、地域、本机或远程），只显示不拦截不弹确认；中文转写可用（本地模型和国内云各至少一种）；保管库密钥优先进系统密钥链。
代码现状：云转写只有 Gemini 欧盟/美国（apps/server/src/cloud-transcription.ts）；OCR 可把整页图像发到配置地址（ocr/server-engine.ts）；搜索地域只有欧盟/美国（agent-sandbox/search-provider.ts）；转写语言只有 auto|en|de（packages/types/src/audio.ts 约 157 行）；本地语音模型目录已有 whisper-large-v3（apps/desktop/electron/audio/model-catalog.mjs）；两个保管库认环境变量 LEGALWORK_ENCRYPTION_KEY（file-storage/oauth/vault.ts、ocr/vault.ts）；沙箱默认关、网络默认放行（agent-sandbox/settings-schema.ts）。
## 你的范围
1. apps/server/src/lexorder/destinations.ts + GET /lexorder/destinations：按当前配置列出每条外发通道的目的地：对话模型、OCR、云转写、网页搜索、连接器、检索数据库、快递查询、元典查询、模型下载源、消息推送、邮箱服务器。每条给域名、地域（能判断时）、本机/远程、发送内容类型。做成可注册的表，别的模块（推送、邮箱）以后追加一行即可。
2. apps/app/src/lexorder/destinations-section.tsx：设置页「数据去向」表；同时写明各类数据存在本机哪里、怎么删除（案件目录、配置目录、模型目录、脱敏映射表），带「打开所在文件夹」按钮。
3. apps/app/src/lexorder/destination-chip.tsx：对话输入框旁小标签，显示当前模型目的地（如「发送至 api.deepseek.com」或「本机」），点开看完整表。
4. 沙箱默认值做成发行配置一项（packages/types/src/lexorder-flags.ts 本对话允许追加），默认保持上游行为，设置页显示当前值。
5. apps/desktop/electron/lexorder-vault-key.mjs：保管库密钥优先存进 Electron safeStorage，通过 LEGALWORK_ENCRYPTION_KEY 注入，不改保管库代码；已有 .key 文件的继续用原文件。
6. 转写语言加中文（audio.ts 一行，写进 INTEGRATION）。
7. apps/desktop/electron/audio/lexorder-models.mjs：追加中文 sherpa-onnx 模型（SenseVoice、Paraformer 中文），下载源用阶段 1B 的镜像；并入目录一行写进 INTEGRATION。
8. 国内云转写：apps/server/src/lexorder/transcription/provider.ts（适配层，留讯飞、腾讯云位）、dashscope.ts（阿里云百炼，和 1B 模型预设共用密钥）；录音页服务选择并入，选中时显示目的地。
9. resources/lexorder/skills/cn-transcript/SKILL.md：把转写整理成「问/答」或「审判员/原告代理人」笔录格式。
10. 中文手册 docs/user-guide-zh/10-destinations.md、11-transcription.md：提示（不拦截）数据安全法第三十六条、个人信息保护法第四十一条；用远程模型时材料离开本机；密钥链换机迁移办法。

## 共同约定（本批 9 个并行对话都适用）
1. 环境：你在 ChatGPT 聊天模式，用你自己的云端环境 + GitHub 插件操作私有仓库 zaenzhang/Lexorder-lw（分支 main）。先把仓库拉下来，用相对路径读写；不要引用任何 D: 盘路径。这是律迹国内版，基于 eigenweltlabs/legalwork（Electron + Vite React 前端 apps/app + Node 服务 apps/server + 共享类型 packages/types）。老仓库 zaenzhang/LexOrder（下文 LexOrder-ref）是参考代码，能读就读，纯函数可以直接搬（许可证不用管）；读不到就按计划自己实现，并在交付里写明。
2. 先读：docs/lexorder/registration-points.md、docs/lexorder/integration/INTEGRATION-P2/P4/P5/P5C/P6.md、apps/server/src/lexorder/、apps/app/src/lexorder/、packages/types/src/lexorder-*.ts，学已有写法，复用已有接口（期限 deadlines/service.ts 的 calculateCnDeadline、cn-periods.ts、lexorder-dates.ts、calc/cn-amount.ts 的 toChineseUppercaseAmount、案件信息 matter/store.ts、法域 legal-context-store.ts），别重定义。
3. 长任务：把「你的范围」每一项都做完再交付，不要做一小段就停下来问。不确定处自己按计划原则选合理做法，写进「我替你做的决定」。做完自己通读复查两轮（类型自洽、导入路径真实存在、严格模式能过）。
4. 只新增文件（除非「你的范围」明确允许改某个已有文件）。需要改已有文件的地方（routes/lexorder.ts 路由、opencode-plugins/lexorder-tools.ts 工具注册、project-home.tsx 等入口、设置页、i18n apps/app/src/i18n/*、main.mjs、registration-points.md），不要改，而是写进 docs/lexorder/integration/INTEGRATION-<编号>.md：逐个文件给出完整代码块和插入位置。之后由一个集成对话统一接入。fork 代码放 apps/server/src/lexorder/、apps/server/resources/lexorder/、apps/app/src/lexorder/、packages/types/src/lexorder-*.ts、docs/user-guide-zh/。
5. 不跑测试（单个测试也不跑）。只能跑 typecheck 检查自己的新文件。
6. 法律数据一律标 "status": "draft"，每条带依据（法规全称+条号）和官方来源链接；可联网核对；不确定写进 notes，不要编。
7. 界面文字中文；沿用 apps/app/src/components/ui/ 组件和 --lw-* 样式变量，不自创样式。不加审批、确认弹窗、白名单之类的门槛；数据外发只显示、不拦。
8. 不建分支、不开 PR。提交直接进 main：先 git pull --rebase origin main（其它 8 个对话也在往 main 加新文件，文件不重叠），再 git push origin main。不能 git push 就用 GitHub 插件把文件直接提交到 main。实在推不上，立刻在回复里说清卡在哪一步。
9. 交付回复：第一行「【Codex 完成】<编号> <提交 sha>」；然后文件清单（每个一句话）、核对过的来源、我替你做的决定、尚存疑点、集成者要做的事摘要。
