/** Requests a case tool places in a new chat's input box; the lawyer reads, edits and sends them. */
export const tidyChronologyRequest = [
  "请用 lexorder_chronology 整理本案的事实时间线，只处理“待取舍”的事件：",
  "1. 把只有半句的原文片段改写成一句完整的话，写清谁、在何时、做了什么；不确定的地方照原文保留，不要补充原文没有的事实。",
  "2. 补上事件类型和人物；性质、是否有争议、是否关键、可信度和待核问题保持原值。",
  "3. 内容相同的事件用“同一事实”关联起来，不要合并，也不要删除。",
  "4. 不改原文引文、日期和出处；每条仍传 decision: pending，采用或排除由我决定；改过的事件传 generatedByAi: true。",
  "先读取时间线，事件多时分批保存。完成后告诉我改了几条、关联了几组，以及哪些条目你拿不准。",
].join("\n");

export const draftDocumentRequest = [
  "请根据本案材料起草文书：（在这里写文书类型，例如民事起诉状）",
  "1. 用 lexorder_document_templates 找本案法院地的对应模板，用 lexorder_matter_facts 读取案件信息，并阅读本案相关材料。",
  "2. 有模板时，先列出准备填入模板各栏的内容，每项注明出自哪份材料；材料里没有的栏目留空并标出来，不要编写。",
  "3. 等我确认或修改后，再用 lexorder_document_draft 生成文书，并告诉我文件路径和需要我核对的地方。",
  "4. 本案法院地没有模板时先告诉我，不要套用其他地区的模板；按该地区通行的文书结构列出提纲，我确认后用 lexorder_markdown_draft 保存草稿。",
].join("\n");

export const draftProofPurposeRequest = [
  "请为本案证据清单起草证明目的：",
  "1. 用 lexorder_evidence_list 读取清单，用 lexorder_matter_facts 读取案由和当事人，用 lexorder_claim_evidence 读取诉讼请求；读不到请求时先问我。",
  "2. 只给还没有证明目的的证据各写一句，说明这份证据证明什么事实、支持哪项请求；已经填写的不要改。",
  "3. 需要看内容才能判断的证据，先读原件；读不了的留空并告诉我。",
  "4. 不改证据的顺序、名称和来源；按读取到的修订保存为清单草稿，你起草的条目传 generatedByAi: true。",
  "完成后列出你起草的证明目的，供我逐条修改。",
].join("\n");

export const calculateDeadlineRequest = [
  "请计算本案的一项期限：（在这里写起算事件和日期，例如 3 月 2 日收到一审判决，计算上诉期限）",
  "1. 先读取本案法院地，只用该地区的期限规则或期限技能；该地区没有规则时直接告诉我，不要套用其他地区的规则。",
  "2. 缺少计算所需的事实（例如送达方式、法院所在地区）时先问我，不要假设。",
  "3. 给出到期日、计算过程和依据，等我确认后再登记到案件日历。",
].join("\n");
