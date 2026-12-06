---
name: cn-legal-drafting
description: 根据中国内地案件资料起草和排版民事诉讼文书、律师函及法律意见书，保存到当前案件目录。
---

# 中文法律文书起草

1. 用 `lexorder_matter_facts` 读取当前案件信息，与本轮会话和已提供的材料交叉核对。以原始证据、裁判文书或经确认的信息为准。遇到未知当事人身份、送达信息、案号、法院、金额或日期，列出待补项目。依法定程序和本次委托范围处理。
2. 无参数调用 `lexorder_document_templates` 查看模板和版式。选定模板后带 `templateId` 调用，取得该模板的字段说明、案件预填值和本次 `draftId`，再补齐必填项。起诉状、答辩状可按案件选择通行文本、通用要素式或买卖合同、民间借贷、劳动争议要素式。模板状态为草稿。提交前对照受诉法院现用文书和提交要求。[最高人民法院民事诉讼文书样式](https://www.court.gov.cn/susongyangshi/75.html) [法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html) [两状示范文本原文](https://www.court.gov.cn/upload/file/2025/06/22/17/43/202506221742_01.pdf)
3. 当事人按诉讼地位逐一记录。把请求和答辩意见逐项列出，区分本金、利息、违约金与费用，并注明纳入计算的基数、日期、标准和依据。引用法条前用 `lexorder_statute_get` 检索原文，用 `lexorder_statute_verify` 核对引文。把主张、已查明事实、证据来源和待证事项写清楚。律师函和法律意见书的律所抬头、经办律师、日期及用途使用经确认的信息，签名和盖章由出具人完成。
4. 调用 `lexorder_document_draft`，传入 `draftId`、`templateId`、`fields`、`generatedByAi`，需要切换时传入 `styleId`。助手起草实质内容传 `generatedByAi: true`，由服务处理隐式标识及回读。律师自写、模板机械填充、确定性计算或证据目录机械导出传 `generatedByAi: false`。源证据和证据合订本按原样保留。使用同一模板、版式和字段值重试时复用本次 `draftId`，修改字段或版式则重新领取。
5. 仅对已有 DOCX 套版时调用 `lexorder_document_restyle`，传入案件内的 `sourcePath` 和可选 `styleId`，从返回路径打开副本。
6. 在对话中提供生成文书的 `relativePath`，如实转述工具的 `message` 及 `warnings`。助手生成内容时注明「草稿，待律师复核」。回读失败时把「标识未写入」转述给用户，并提供文件。草稿提示通过对话传达，文件正文保持文书原有内容与版式。
