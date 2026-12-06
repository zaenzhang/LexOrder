# Lexorder 上游文件接入点

## 0A 第一步 · 独立发行

| 文件与起始行 | 行数 | 用途 |
| --- | ---: | --- |
| `apps/desktop/electron/main.mjs:1` | 1 | 先加载发行配置，使应用标识读取到 Lexorder 默认值。 |
| `apps/desktop/electron/main.mjs:188` | 1 | 系统协议使用 Lexorder 名称。 |
| `apps/desktop/electron/main.mjs:1071` | 1 | 接收 Lexorder 深链接并保留旧协议入口。 |
| `apps/desktop/scripts/electron-dev.mjs:11` | 2 | 在准备 macOS 开发包和启动子进程前应用开发身份及路径。 |
| `apps/desktop/electron/updater.mjs:7` | 1 | 读取发行配置。 |
| `apps/desktop/electron/updater.mjs:383` | 1 | 更新源为空时返回现有的不可用状态。 |
| `apps/desktop/package.json:18` | 1 | 使用叠加配置生成本地包。 |

## 0A 第二步 · 更新源配置

| 文件与起始行 | 行数 | 用途 |
| --- | ---: | --- |
| `apps/desktop/electron/updater.mjs:38` | 1 | Alpha 使用配置的更新源。 |
| `apps/desktop/electron/updater.mjs:57` | 1 | 覆盖 stable 和 prerelease 的主地址。 |
| `apps/desktop/electron/updater.mjs:60` | 4 | 计算 GitHub 回退地址并识别仅设置更新目录的情况。 |
| `apps/desktop/electron/updater.mjs:72` | 1 | 覆盖 stable 和 prerelease 的回退地址。 |
| `apps/desktop/electron/updater.mjs:159` | 3 | 只有更新目录时直接读清单。 |
| `apps/desktop/electron/updater.mjs:173` | 2 | 优先使用配置地址并合并重复 URL。 |
| `apps/desktop/electron/updater.mjs:183` | 1 | 保留最后一个下载源的失败结果。 |
| `apps/desktop/electron/updater.mjs:204` | 2 | 同一目录只检查一次。 |
| `apps/desktop/electron/updater.mjs:480` | 1 | 只有更新目录时省去额外的 GitHub 重试。 |
| `apps/desktop/electron/updater.mjs:533` | 1 | 下载失败沿用所配置的更新源。 |
| `apps/desktop/electron/release-feeds.mjs:2` | 1 | 读取 GitHub 仓库设置。 |
| `apps/desktop/electron/release-feeds.mjs:4` | 2 | 选择 GitHub 仓库和安装包名前缀。 |
| `apps/desktop/electron/release-feeds.mjs:41` | 3 | 在不同平台上使用所选前缀。 |
| `apps/desktop/electron/release-feeds.mjs:80` | 1 | 原数字仓库路径只用于上游默认仓库。 |
| `apps/desktop/electron/release-feeds.mjs:92` | 2 | 配置仓库的分页保持相同仓库地址。 |
| `apps/desktop/electron/main.mjs:63` | 1 | 与发布元数据共用仓库设置。 |
| `apps/desktop/electron/main.mjs:204` | 1 | 架构不匹配的发布页跟随仓库设置。 |
| `apps/desktop/electron/main.mjs:3132` | 1 | 架构下载只读取一次相同的源。 |

## 0B 第三步 · 订阅与遥测开关

两个开关在 `packages/types/src/lexorder-flags.ts` 定义，默认关闭。表中列出接线的源码行。历史文件按 `6169cb99` 恢复，路由保留后续中文的内容语言映射，服务端保留后续配置写入修复。

| 文件与行号 | 列出的行数 | 用途 |
| --- | ---: | --- |
| `packages/types/package.json:38、39、42` | 3 | 导出两个开关以及恢复的用量和结账类型。 |
| `packages/types/src/main-assistant.ts:2、148` | 2 | 订阅关闭时，助手立即可用。 |
| `apps/server/src/native-shared-values.ts:4、5` | 2 | 复用服务器已有的 JavaScript 打包出口。 |
| `apps/server/src/assistant-subscription.ts:1、7、12、18、25` | 5 | 保留四个服务端入口在订阅关闭时的放行语义。 |
| `apps/server/src/eigenwelt-auth.ts:3、55` | 2 | 从已有打包出口读取结账配置，按开关选择登录超时提示。 |
| `apps/server/src/server.ts:34、2249、2960、2961、2962、3199` | 6 | 仅在启用对应功能时注册分析身份和用量接口，保留普通登录。 |
| `apps/server/src/word-addin.ts:8、455` | 2 | 仅在启用遥测时生成 Office 分析身份。 |
| `apps/server/src/eigenwelt-paid-manifest.ts:1、196` | 2 | 遥测关闭时省去网关分析请求头。 |
| `apps/app/src/app/lib/analytics.ts:26、51、104、123、180、199、254` | 7 | 遥测关闭时密钥为空，保留本地事件镜像。 |
| `apps/app/src/react-app/kernel/local-provider.tsx:2、223` | 2 | 遥测关闭时跳过本地身份同步。 |
| `apps/app/src/word-addin/index.tsx:2、117` | 2 | 遥测关闭时跳过 Office 的身份读取和轮询。 |
| `apps/app/src/react-app/domains/onboarding/welcome-page.tsx:2、119` | 2 | 按遥测开关挂载欢迎页同意选项。 |
| `apps/app/src/react-app/shell/welcome-route.tsx:2、50、92` | 3 | 遥测关闭时省去欢迎页同意写入。 |
| `apps/app/src/react-app/domains/settings/pages/preferences-view.tsx:2、64` | 2 | 按遥测开关挂载隐私设置选项。 |
| `apps/app/src/react-app/shell/session-route.tsx:1、1201、1203、1227、1235、1283、1284、1293、1306、1567、1571、2732、3199、3202` | 14 | 按订阅开关挂载计划、助手升级和录音升级入口，关闭时继续原引导流程。 |
| `apps/app/src/react-app/domains/session/surface/session-surface.tsx:1、368、563、568、571、584、596、609、630、632、2130、2137` | 12 | 关闭订阅时保留通用模型连接和错误通知。 |
| `apps/app/src/components/chat/message-list.tsx:1、838` | 2 | 按订阅开关挂载旧会话的付费用量恢复。 |
| `apps/app/src/react-app/domains/session/sync/eigenwelt-provider-error.ts:1、79` | 2 | 按订阅开关显示计划到期提示。 |
| `apps/app/src/react-app/domains/connections/usage-control/provider-limit-message.tsx:2、60` | 2 | 订阅关闭时返回通用用量提示。 |
| `apps/app/src/react-app/domains/session/sidebar/eigenwelt-account-menu.tsx:1、38、55、65、71、76、82` | 7 | 订阅关闭时保留当前设置菜单。 |
| `apps/app/src/react-app/shell/settings-route.tsx:1、2029、2561` | 3 | 按订阅开关挂载账户和录音升级入口。 |
| `apps/app/src/react-app/domains/settings/shell/settings-page.tsx:2、276、277、278、280` | 5 | 按订阅开关显示账户标签并保留标签顺序。 |
| `apps/app/src/react-app/domains/settings/pages/ai-view.tsx:2、106` | 2 | 按订阅开关挂载账户管理入口。 |
| `apps/app/src/react-app/domains/settings/pages/systemone-view.tsx:2、206` | 2 | 按订阅开关挂载托管服务管理入口。 |
| `apps/app/src/react-app/domains/settings/pages/hub-download-section.tsx:2、292` | 2 | 按订阅开关挂载团队资料库升级提示。 |
| `apps/app/src/react-app/domains/recorder/model-tiers.ts:6、86、99` | 3 | 订阅关闭时开放所有转写档位。 |
| `apps/app/src/onboarding-preview.tsx:4、88、91、93、131` | 5 | 按订阅开关切换开发预览的引导内容。 |
| `apps/app/src/session-preview.tsx:1、85、86、1006、1169` | 5 | 按订阅开关挂载会话内升级预览。 |
| `apps/desktop/electron/runtime.mjs:47、49、50、51` | 4 | 从已有服务端打包产物读取相同的开关。 |
| `apps/desktop/electron/main.mjs:52、205、1841、3071` | 4 | 把开关传给桌面窗口的上游支付帧处理。 |
| `apps/desktop/electron/app-url.mjs:81、93、95、98` | 4 | 按订阅开关恢复原有支付帧处理。 |
| `scripts/release/report-download-stats.mjs:28、30` | 2 | 遥测关闭时在下载统计联网前退出。 |
| `apps/app/src/app/lib/provider-usage-limit.ts:91` | 1 | 接回订阅方案选项并保留通用限额中断处理。 |
| `apps/app/src/app/lib/eigenwelt-budget.ts:2、4、73` | 3 | 复用通用限额中断状态。 |
| `apps/app/scripts/i18n-check.ts:75` | 1 | 恢复上游允许德文沿用英文的键。 |

`33074997` 中与功能有关的支付帧支持随订阅开关恢复，README 和隐私手册按默认功能状态编写。套餐价格和订阅入口说明未写回默认用户手册。`21743d90` 移除的独立结账构建入口保持删除状态，结账校验由现有 `native-shared-values.js` 构建产物提供。

## 简体中文英文占位

下列 388 个键已于 2026-12-06 补译为简体中文（原为英文占位）。

```text
account.benefit_models
account.connect_body
account.connect_title
account.connected_title
account.connecting
account.credit_usage
account.credit_usage_amount
account.disconnect_failed
account.disconnected
account.eyebrow
account.included_usage
account.manage
account.managed_notice
account.models_count_one
account.models_count_other
account.models_label
account.models_not_in_plan
account.no_models
account.organization
account.plan_inactive
account.plan_label
account.reconnecting
account.reconnecting_description
account.refresh
account.refresh_failed
account.refresh_loaded
account.refresh_none
account.refresh_uptodate
account.server_required
account.sign_in
account.sign_out
account.sign_out_anyway
account.sign_out_keep
account.sign_out_pending_body_one
account.sign_out_pending_body_other
account.sign_out_pending_title
account.signed_in
account.signed_out
account.status_unavailable
account.trial_ended_body
account.trial_ended_cta
account.trial_ended_eyebrow
account.trial_ends_in
account.trial_ends_in_one
account.trial_ends_today
account.usage_left
account.usage_not_included
account.usage_unavailable
ai_plans.ai_tier
ai_plans.back_to_sign_in
ai_plans.byo_cta
ai_plans.byo_feature_requirement
ai_plans.byo_name
ai_plans.byo_price
ai_plans.byo_price_suffix
ai_plans.byo_tagline
ai_plans.cancel
ai_plans.confirm_add_seat
ai_plans.confirm_after_trial
ai_plans.confirm_change
ai_plans.confirm_continue
ai_plans.confirm_footnote
ai_plans.confirm_interval
ai_plans.confirm_month
ai_plans.confirm_monthly
ai_plans.confirm_monthly_note
ai_plans.confirm_remove_seat
ai_plans.confirm_saving
ai_plans.confirm_seats
ai_plans.confirm_title
ai_plans.confirm_total
ai_plans.confirm_trial
ai_plans.confirm_trial_footnote
ai_plans.confirm_year
ai_plans.confirm_yearly
ai_plans.confirm_yearly_note
ai_plans.connecting
ai_plans.everything_in_plus
ai_plans.everything_in_sync
ai_plans.feature_admin
ai_plans.feature_ai_tasks
ai_plans.feature_confidentiality
ai_plans.feature_hosting_retention
ai_plans.feature_hub
ai_plans.feature_matter_management
ai_plans.feature_model_controls
ai_plans.feature_models
ai_plans.feature_office
ai_plans.feature_priority_support
ai_plans.feature_pro_headroom
ai_plans.feature_usage
ai_plans.features_title
ai_plans.free_banner
ai_plans.free_description
ai_plans.get
ai_plans.included_usage
ai_plans.open_again
ai_plans.other_options
ai_plans.per_month
ai_plans.per_seat_month
ai_plans.price_note
ai_plans.provider_description
ai_plans.provider_openai
ai_plans.provider_other
ai_plans.provider_title
ai_plans.restart
ai_plans.server_starting
ai_plans.sign_in_again
ai_plans.sign_in_cta
ai_plans.sign_in_expired_body
ai_plans.sign_in_expired_checkout
ai_plans.sign_in_expired_title
ai_plans.sign_in_link
ai_plans.sign_in_prompt
ai_plans.signed_in_as
ai_plans.subtitle
ai_plans.subtitle_ended
ai_plans.subtitle_no_models
ai_plans.subtitle_returning
ai_plans.summary_admin
ai_plans.summary_team
ai_plans.sync_no_usage
ai_plans.sync_own_ai
ai_plans.tagline_max
ai_plans.tagline_plus
ai_plans.tagline_pro
ai_plans.tagline_sync
ai_plans.title
ai_plans.title_ended
ai_plans.title_no_models
ai_plans.try
ai_plans.upgrade
ai_plans.upgrade_include_ai
ai_plans.upgrade_ready
ai_plans.upgrade_timeout
ai_plans.use_other_account
ai_plans.view_features
ai_plans.waiting_body_plan
ai_plans.waiting_body_sign_in
ai_plans.waiting_body_upgrade
ai_plans.waiting_title
ai_plans.welcome_account
ai_plans.welcome_body
ai_plans.welcome_title
ai_plans.your_firm
assistant.upgrade_action
assistant.upgrade_description
assistant.upgrade_eyebrow
assistant.upgrade_follow_up
assistant.upgrade_included
assistant.upgrade_organise
assistant.upgrade_personal
assistant.upgrade_plans_description
assistant.upgrade_plans_title
assistant.upgrade_title
budget.exceeded_body
budget.exceeded_title
budget.upgrade_label
chat.no_ai_plan_body
chat.no_ai_plan_title
chat.no_ai_plan_upgrade
chat.no_model_login
chat.no_model_trial
chat.signed_out_body
chat.signed_out_title
firm_hub.billing
firm_hub.free_plan
firm_hub.learn_more
firm_hub.locked_body
firm_hub.locked_eyebrow
firm_hub.locked_feature_integrations
firm_hub.locked_feature_workflows
firm_hub.locked_title
firm_hub.members
firm_hub.org_body
firm_hub.seats
firm_hub.subscription_title
firm_hub.upgrade
firm_hub.upsell_body
firm_hub.upsell_title
firm_hub.usage_label
firm_hub.usage_label_month
firm_hub.usage_label_week
firm_hub.usage_resets
firm_hub.usage_this_month
firm_hub.usage_this_week
firm_hub.usage_today
limits.action_error
limits.add_card
limits.admin_plan_required
limits.amount
limits.back_to_chat
limits.blocked
limits.blocked_disabled
limits.blocked_disabled_admin
limits.blocked_member
limits.blocked_member_admin
limits.blocked_organization
limits.blocked_organization_admin
limits.blocked_seat
limits.blocked_seat_admin
limits.blocked_wallet
limits.blocked_wallet_admin
limits.cancel_member_payment
limits.cancel_topup
limits.cancel_topup_hint
limits.card_declined
limits.card_expires
limits.card_security
limits.change_card
limits.change_topup_amount
limits.check_credits
limits.check_payment
limits.complete_payment
limits.confirm_change
limits.confirm_topup
limits.continue_checkout
limits.credits_added
limits.credits_ready
limits.done
limits.due_today
limits.intent_checking
limits.intent_current
limits.intent_enable
limits.intent_enable_hint
limits.intent_enabled
limits.intent_increase
limits.intent_increased
limits.intent_invalid_limit
limits.intent_new_limit
limits.intent_organization_hint
limits.intent_personal_hint
limits.intent_ready
limits.intent_refresh_error
limits.intent_saved
limits.intent_unlimited
limits.invalid_amount
limits.invalid_topup
limits.kind
limits.load_error
limits.loading
limits.manage_platform
limits.member_card_required
limits.member_change_error
limits.member_payment_canceled_hint
limits.member_payment_check_error
limits.member_payment_hint
limits.no_card_checkout
limits.organization_total
limits.other_payment
limits.payment_changed
limits.payment_load_error
limits.payment_loading
limits.payment_processing
limits.pending
limits.pending_topup_hint
limits.per_month
limits.per_year
limits.preview_purchase
limits.quote_hint
limits.reason
limits.recurring
limits.refresh
limits.request
limits.request_hint
limits.request_member
limits.request_member_admin
limits.request_organization
limits.request_organization_admin
limits.request_ready
limits.request_service
limits.request_wallet
limits.request_wallet_admin
limits.resume_topup
limits.review_topup
limits.saved_card_charge_hint
limits.seat
limits.send
limits.tax
limits.temporary
limits.topup
limits.topup_amount
limits.topup_confirmed_hint
limits.topup_external_hint
limits.topup_hint
limits.topup_paid
limits.topup_paid_hint
limits.topup_quote_expired
limits.topup_ready_hint
limits.topup_refresh_error
limits.topup_retry_hint
limits.topup_verify_hint
limits.total_charge
limits.trial_admin_hint
limits.trial_allowance_ready
limits.trial_cancel_payment
limits.trial_card_required
limits.trial_confirmation
limits.trial_due_today
limits.trial_pay_start
limits.trial_payment_canceled
limits.trial_payment_pending
limits.trial_price_month
limits.trial_price_year
limits.trial_start
limits.trial_start_error
limits.trial_start_hint
limits.trial_start_title
limits.trial_started
limits.trial_started_hint
limits.trial_topup_hint
limits.trial_topup_permission
limits.trial_used_body
limits.trial_used_title
limits.try_payment_again
limits.updating_credits
limits.upgrade
limits.usable_credits
limits.usage_attention
premium_upsell.audio_body
premium_upsell.audio_title
premium_upsell.checkout_link
premium_upsell.copy_link
premium_upsell.cta
premium_upsell.cta_upgrade
premium_upsell.dismiss
premium_upsell.eu_body
premium_upsell.eu_title
premium_upsell.eyebrow
premium_upsell.headline
premium_upsell.headline_upgrade
premium_upsell.intro
premium_upsell.intro_signin
premium_upsell.intro_upgrade
premium_upsell.open_again
premium_upsell.share_body
premium_upsell.share_title
premium_upsell.sign_in
premium_upsell.signing_in
premium_upsell.success_body
premium_upsell.success_title
premium_upsell.timeout_body
premium_upsell.timeout_dismiss
premium_upsell.timeout_title
premium_upsell.waiting_body
premium_upsell.waiting_cancel
premium_upsell.waiting_title
provider_limit.admin_hint
provider_limit.back_to_chat
provider_limit.choose_ai
provider_limit.disabled_title
provider_limit.eigenwelt_admin_body
provider_limit.eigenwelt_body
provider_limit.eigenwelt_unknown_body
provider_limit.enable_extra
provider_limit.error
provider_limit.manage_member
provider_limit.manage_organization
provider_limit.member_request_title
provider_limit.member_title
provider_limit.organization_request_title
provider_limit.organization_title
provider_limit.plan_now
provider_limit.plan_price
provider_limit.plan_updated
provider_limit.plans_body
provider_limit.plans_title
provider_limit.refreshing_usage
provider_limit.request
provider_limit.request_title
provider_limit.search_body
provider_limit.search_ready
provider_limit.upgrade_pro
provider_limit.upgrade_refresh_error
provider_limit.usage_available
provider_limit.usage_ready
provider_limit.waiting
provider_limit.wallet_request_title
provider_limit.wallet_title
subscription_ended.admin_body
subscription_ended.member_body
subscription_ended.restart
subscription_ended.restored
subscription_ended.view_plans
systemone.manage
trial.notice_body
trial.notice_cta
trial.notice_title
```

## 阶段 1 · 案件底座后端

| 文件与行号 | 行数 | 用途 |
| --- | ---: | --- |
| `packages/types/package.json:39、40` | 2 | 导出法域和案件信息的共享类型。 |
| `apps/server/src/server.ts:177、178、2057、2058` | 4 | 挂载 Lexorder 接口，在服务启动时安装随包技能。 |
| `apps/server/scripts/build-opencode-plugins.ts:14` | 1 | 构建 Lexorder OpenCode 插件。 |
| `apps/server/src/legalwork-extensions-plugin-path.ts:55` | 1 | 解析开发版和安装包的插件入口。 |
| `apps/server/src/legalwork-runtime-config.ts:57、373` | 2 | 在运行时加载三个工具和法域提醒。 |
| `apps/server/src/wiki/agent-access.ts:219、220` | 2 | 复用现有会话所属案件和访问范围，供案件工具读写。 |

## 阶段 1 · 案件底座界面

| 文件与行号 | 行数 | 用途 |
| --- | ---: | --- |
| `apps/app/src/app/lib/legalwork-server.ts:1768` | 1 | 沿用已有服务器客户端和凭据发送 Lexorder 请求。 |
| `apps/app/src/react-app/domains/workspace/project-home.tsx:5、6、169、170` | 4 | 把法域和案件信息入口放在项目标题旁。 |
| `apps/app/src/react-app/domains/settings/pages/shell-view.tsx:18、19、39、40` | 4 | 在语言下方挂载默认法域和外部法规目录。 |
| `apps/app/src/react-app/domains/workspace/create-project-modal.tsx:5、6、7、37、69、70、71、98、156、168` | 10 | 预填并传递本次新建项目的法域。 |
| `apps/app/src/react-app/shell/session-route.tsx:183、2407、2408、2412` | 4 | 创建项目成功后独立保存法域，随后进入项目。 |
| `apps/app/src/react-app/shell/welcome-route.tsx:12、76、77、81` | 4 | 首次创建项目成功后保存默认适用法域。 |
| `apps/app/src/i18n/locales/zh.ts:9–50` | 42 | 登记简体中文案件界面文案。 |
| `apps/app/src/i18n/locales/en.ts:8–49` | 42 | 登记英文案件界面文案。 |

## 阶段 1B · 国内模型与下载源

| 文件与行号 | 行数 | 用途 |
| --- | ---: | --- |
| `packages/types/package.json:41` | 1 | 导出共享下载源类型及错误标记读取函数。 |
| `packages/types/src/ocr.ts:22` | 1 | 让 OCR 下载状态携带来源校验错误。 |
| `apps/server/src/server.ts:179、928` | 2 | 向 OCR 安装器传入按当前设置选择来源的传输函数。 |
| `apps/server/src/embedded.ts:50` | 1 | 向桌面录音下载器提供同一来源设置和取文件逻辑。 |
| `apps/server/src/ocr/models.ts:34–35` | 2 | 区分传输失败和文件超出预期大小，保留原始校验标准。 |
| `apps/server/src/ocr/runtime.ts:6、92–95` | 5 | 把确认属于下载源的失败原因送到已有 OCR 状态界面。 |
| `apps/desktop/electron/runtime.mjs:32` | 1 | 复用当前开发版或安装包中的服务端模块路径。 |
| `apps/desktop/electron/audio/model-manager.mjs:22、199、362、415、426` | 5 | 在语音和说话人模型下载链路读取当前来源、校验固定版本和检查续用文件。 |
| `apps/app/src/react-app/domains/connections/provider-auth/provider-auth-modal.tsx:68–69、147、1106、1446` | 5 | 接入供应商列表、模型表单预选及域名与地域显示。 |
| `apps/app/src/react-app/domains/settings/pages/shell-view.tsx:20、41` | 2 | 在设置的自定义页挂载模型下载源。 |
| `apps/app/src/react-app/domains/settings/pages/ocr-settings-section.tsx:3、268` | 2 | 在 OCR 安装状态显示校验失败或缺少离线文件的说明。 |
| `apps/app/src/react-app/domains/recorder/model-manager.tsx:20、108` | 2 | 在语音模型管理里显示本地文件和校验错误。 |
| `apps/app/src/react-app/domains/recorder/recorder-setup.tsx:32、528` | 2 | 在首次录音设置里显示同样的来源错误。 |
| `apps/app/src/i18n/locales/zh.ts:51–80` | 30 | 登记简体中文模型与下载源文案。 |
| `apps/app/src/i18n/locales/en.ts:50–79` | 30 | 登记英文模型与下载源文案。 |
