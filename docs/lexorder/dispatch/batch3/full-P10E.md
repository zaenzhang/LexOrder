# LW-P10E 引擎侧：给 Lexorder 开宿主动作入口、草稿档案照常运行（长任务，Rust，老仓库）
仓库：zaenzhang/LexOrder（不是 Lexorder-lw），分支 lexorder/electron-main。用 GitHub 插件读写；不要新建分支，直接提交到 lexorder/electron-main。
## 你的范围
1. 宿主动作入口：crates/lexorder-mcp/src/plugin.rs（约 8–55、85–115 行）和 server.rs（约 673–684 行）。给 Lexorder 开一个精简入口，放开首批动作：创建核引运行、读候选、律师标记、导出。这些动作不再返回 HUMAN_ACTION_REQUIRED，状态和链接改成指向 Lexorder（用宿主传入的回调或纯状态，不再指旧工作台 URL）。旧配置脚本里「必须是律师角色」的要求不带过来。记录里写明发起人（律师点击 / 助手按律师指示）。其余动作保持现状，以后按需要加。
2. 草稿档案照常运行：crates/lexorder-jurisdiction/ 和 crates/lexorder-mcp/src/availability.rs。大陆档案 0.1.4（status draft）能加载规则、通过可用性检查、做提引，结果里带档案版本和「草稿」标记；缺规则、没有适用年份、缺原文时返回一条说明缺什么的结果，不报错退出。香港仍只占位。
3. 写 docs 或 crates 内 README 一节说明改动；如果你能在自己的环境里 cargo check / cargo clippy（只这两个，不跑 cargo test），就跑并把结果写进回复；跑不了就写明。
4. 不碰 Goose 相关 crate，不改 Windows 打包。
## 规则
不跑任何测试；不建分支、不开 PR；不加门禁、确认、白名单。完成回复第一行「【Codex 完成】LW-P10E <提交 sha>」，再列改动文件、行为变化、cargo check 结果、尚存疑点。整个任务做完再回复。
