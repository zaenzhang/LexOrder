"""Generate only the LW-P11-ARB additions with the phase-4 template helpers.

Run with the workspace Python runtime (python-docx 1.2). This does not rebuild or
modify existing templates. The bundled DOCX files contain template placeholders;
the existing drafting service writes per-output AIGC metadata after AI drafting.
"""

import build_templates as base


ARBITRATION_LAW = "https://legalinfo.moj.gov.cn/pub/sfbzhfx/zt/2025nzt0120/xcgvxxddzcf/202509/t20250915_525094.html"
LABOR_ARBITRATION_LAW = "https://chinajob.mohrss.gov.cn/h5/c/2022-07-15/356212.shtml"
LABOR_CASE_RULES = "https://www.shanghai.gov.cn/rcjygj/20250606/8f80874d90574693ac63c58af67a2dcd.html"
CIVIL_CODE = base.CIVIL_CODE
ENFORCEMENT_RULES = "https://www.court.gov.cn/zixun/xiangqing/81932.html"
ARBITRATION_REVIEW_RULES = "https://www.court.gov.cn/zixun/xiangqing/75872.html"
SET_ASIDE_FORM = "https://www.court.gov.cn/susongyangshi/xiangqing/560.html"
CARD_RULES = "https://www.court.gov.cn/zixun/xiangqing/304771.html"
AIGC_RULES = "https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm"
FORM_INDEX = "https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html"

COMMON_NOTES = [
    "法源核对日：2026-12-06；本资源状态为 draft，内容为律迹编排草稿，不是受理机关的原版示范表格。",
    "字段 example 均为虚构示例，只说明填写方式，不是案件事实，也不应直接代入真实案件。",
    "AI 撰写或改写的文书沿用既有导出流程写入 AIGC 隐式标识，生成时提示“草稿，待律师复核”。",
    "空白模板不预置某次生成的内容编号；手工填写、仅套版式和确定性编排不新增 AI 标识。导出标识未写入时会提示“标识未写入”。",
]

PERSON_A = ("张某", "女，1990年3月生，汉族，职员，工作单位为某公司，住所地为某市示例区，联系方式已核对。")
PERSON_B = ("李某", "男，1988年5月生，汉族，职员，工作单位为某公司，住所地为某市示例区，联系方式已核对。")
BUSINESS_A = ("示例设备有限公司", "住所地为某市示例区。法定代表人赵某，经理，联系方式已核对。")
BUSINESS_B = ("示例商贸有限公司", "住所地为某市示例区。法定代表人王某，经理，联系方式已核对。")
BANK = ("示例银行股份有限公司某支行", "住所地为某市示例区。负责人赵某，行长，联系方式已核对。")


def arb_law(articles):
    return base.source("中华人民共和国仲裁法（2025年修订，2026年3月1日起施行）", ARBITRATION_LAW, articles)


def labor_law(articles):
    return base.source("中华人民共和国劳动争议调解仲裁法", LABOR_ARBITRATION_LAW, articles)


def civil_law(articles):
    return base.source("中华人民共和国民法典", CIVIL_CODE, articles)


def form(kind, title, description, sources, *, variant=None, notes=()):
    return base.Form(kind, title, description, [
        *sources,
        base.source("人工智能生成合成内容标识办法", AIGC_RULES, "第五条"),
    ], variant=variant, notes=[*COMMON_NOTES, *notes])


def finish(document, role, signer, recipient=None, attachments="申请书副本、主体身份证明、授权委托书（有代理人时）及证据清单。", *,
           signature_note="签名或盖章", signer_description="填写实际签署的自然人姓名或单位全称，按提交要求签名或者盖章。"):
    if recipient:
        document.paragraph("此致")
        document.paragraph(recipient)
    signature = document.use(base.text("signer", "签署人", signer_description, signer))
    document.paragraph(f"{role}（{signature_note}）：{signature}", "LexorderSignature")
    document.paragraph(document.use(base.text("date", "落款日期", "填写实际落款日期。", "2026年12月6日")), "LexorderSignature")
    base.attachments(document, attachments)


def representative(document):
    document.optional_paragraph(base.narrative(
        "agentDetails", "委托代理人", "逐名填写代理人姓名、单位、联系方式和具体授权事项；有代理人时另附授权委托书。",
        "赵某，示例律师事务所律师，代理权限以授权委托书为准。", False,
    ), "委托代理人：{}")


def institution(document, *, labor=False):
    return document.use(base.text(
        "arbitrationInstitution", "劳动人事争议仲裁委员会" if labor else "仲裁机构",
        "填写有管辖权的劳动人事争议仲裁委员会全称。" if labor else "按仲裁协议及受理通知填写仲裁机构全称，分支机构名称按适用规则核对。",
        "某市某区劳动人事争议仲裁委员会" if labor else "某仲裁委员会",
    ))


def arbitration_parties(document, *, defense=False, labor=False):
    applicant = base.party_field("applicants", "申请人", *(PERSON_A if labor else BUSINESS_A))
    respondent = base.party_field("respondents", "答辩人（被申请人）" if defense else "被申请人", *BUSINESS_B)
    for descriptor in (applicant, respondent):
        descriptor["description"] = "按仲裁程序中的地位逐一填写，可增加多名自然人、法人或非法人组织。"
        if labor:
            for member in descriptor["fields"]:
                if member["key"] == "details":
                    member["description"] = "劳动者填写性别、出生日期、身份证件号码、住所、通讯地址和联系电话。用人单位填写住所、通讯地址、联系电话及法定代表人或者主要负责人的姓名、职务。对方信息以已知且本案需要的信息为限，缺失事项注明待核。"
    base.parties(document, [respondent, applicant] if defense else [applicant, respondent])
    representative(document)


def requested_items(document, label, example, *, amount_example="12000.00"):
    items = base.list_field("claims", label, "逐项写明请求、责任主体和具体范围；金额按项目列出并另附计算明细。", [
        base.narrative("text", "请求内容", "填写请求事项、相对方和请求范围。", example),
        base.amount("amount", "请求金额（人民币元）", "人民币金钱请求填写元数；非金钱请求留空，其他币种在请求内容中写明币种与数额。", amount_example, False),
    ])
    base.item_heading(document, label, items, "{{@index}}. {{text}}", include_amount=True)


def arbitration_application():
    document = form("arbitration-application", "仲裁申请书（商事仲裁）", "按仲裁协议申请境内机构商事仲裁，列明请求、事实、理由和证据。", [
        arb_law("第三条、第四条、第六条、第二十七条、第三十二条至第三十四条、第三十九条至第四十四条、第九十条、第九十三条"),
    ], notes=[
        "适用于平等主体间可仲裁的合同及其他财产权益争议；劳动争议使用劳动仲裁申请书，婚姻等身份争议不适用本模板。",
        "受理、送达、语言、仲裁地、程序类别和费用按协议、机构适用版本规则及通知填写；不把机构所在地当成法定地域管辖依据。",
    ])
    document.title("仲裁申请书")
    recipient = institution(document)
    arbitration_parties(document)
    document.optional_paragraph(base.text("caseNumber", "仲裁案号（已有时）", "已受理的填写受理通知载明的案号。", "（2026）某仲案字第123号", False), "案号：{}")
    requested_items(document, "仲裁请求", "请求裁决被申请人向申请人支付到期未付货款")
    document.section("仲裁协议及受理依据", base.narrative(
        "arbitrationAgreement", "仲裁协议及受理依据", "写明协议载体、签订主体和日期、条款原文、约定的机构与争议范围，并附协议；涉及补充协议或效力异议时分别说明。",
        "双方合同争议解决条款约定提交所填仲裁机构；协议及条款位置见证据1。",
    ))
    document.section("事实和理由", base.narrative(
        "facts", "事实和理由", "按时间写明法律关系、履行、违约或其他争议事实，逐项对应仲裁请求、合同条款及证据。",
        "申请人完成设备交付，被申请人支付部分价款后仍有余额未清，催告记录及付款流水随附。",
    ))
    document.optional_paragraph(base.narrative(
        "calculation", "金额计算明细", "分列本金、计息基数、利率、起止日期、违约金与费用；说明币种、依据和已付款抵扣，避免重复请求。",
        "本金及已付款按逐笔台账核对，利息请求另列合同依据与计算期间。", False,
    ), "金额计算：{}")
    document.optional_paragraph(base.narrative(
        "limitationFacts", "时效相关事实", "记录到期、知道权利受侵害、主张权利、对方同意履行等事实及凭证；适用特别时效时注明依据。",
        "最后一次书面催告及对方回复见证据4，时效适用由经办人结合案情核对。", False,
    ), "时效相关事实：{}")
    document.optional_paragraph(base.narrative(
        "procedurePreferences", "程序约定及申请", "有约定时填写适用规则版本、仲裁地、语言、仲裁庭人数及选定方式；需单独提交的选定仲裁员或保全申请另行办理。",
        "适用规则版本及组庭通知将按机构实际受理文件核对。", False,
    ), "程序约定及申请：{}")
    base.evidence_section(document)
    finish(document, "申请人", BUSINESS_A[0], recipient)
    return document


def arbitration_defense():
    document = form("arbitration-defense", "仲裁答辩书（商事仲裁）", "逐项答复商事仲裁请求，记录程序异议、事实理由及证据。", [
        arb_law("第三十一条、第三十六条、第三十八条、第三十九条、第四十条、第四十三条、第四十四条、第五十五条"),
    ], notes=[
        "答辩和选定仲裁员期限由适用机构规则及通知确定；本模板不预设统一的15日或30日期限。",
        "仲裁协议效力异议应注意首次开庭前的提出要求；反请求、选定仲裁员及保全申请按机构要求单独办理，填写本模板不表示已提交这些申请。",
    ])
    document.title("仲裁答辩书")
    recipient = institution(document)
    number = document.use(base.text("caseNumber", "仲裁案号", "填写本次受理通知中的完整仲裁案号。", "（2026）某仲案字第123号"))
    document.paragraph("案号：" + number)
    arbitration_parties(document, defense=True)
    document.section("收到申请及适用程序", base.narrative(
        "receiptAndRules", "收件日期与适用规则", "写明仲裁申请书副本收件日、应诉通知、规则名称版本、普通或简易程序，以及通知确定的答辩和选定仲裁员日期。",
        "收件日期及适用规则以送达凭证和应诉通知为准，相关文件随附。",
    ))
    document.optional_paragraph(base.narrative(
        "jurisdictionObjection", "仲裁协议效力或受理权限异议", "确有异议时写明协议、范围、提出时间及请求；没有异议时可留空，不预设放弃异议。",
        "就申请请求是否属于约定仲裁事项提出异议，具体条款、理由及提出时间见附件。", False,
    ), "仲裁协议效力或受理权限异议：{}")
    responses = base.list_field("responses", "答辩事项", "对应申请人的每项仲裁请求，分别填写认可范围、异议和相应理由。", [
        base.text("claim", "对应仲裁请求", "填写申请书请求的编号或简要内容。", "请求一：支付货款"),
        base.narrative("position", "答辩意见", "据实写明认可、部分认可或不认可及具体范围。", "对未付金额有异议，应扣除已付款项。"),
        base.narrative("reason", "事实和依据", "对应争点写明事实、证据编号、合同或法律依据。", "申请人的台账遗漏一笔付款，银行流水见答辩证据1。"),
    ])
    base.item_heading(document, "答辩事项", responses, "{{@index}}. 对{{claim}}的意见：{{position}}。理由：{{reason}}")
    document.section("补充事实和理由", base.narrative(
        "facts", "补充事实和理由", "补充履行经过、损失计算、时效或其他具体抗辩；未知事实说明待核，不作笼统承认。",
        "双方履行与对账情况应结合交付单、转账和沟通记录核对，未提交的材料另列。",
    ))
    document.optional_paragraph(base.narrative(
        "counterclaimStatus", "反请求另行提交情况", "确需提出反请求时说明是否已按规则单独提交及日期、编号；仅保留权利不等于提交反请求。",
        "另行反请求是否提出及其范围待当事人确定。", False,
    ), "反请求另行提交情况：{}")
    base.evidence_section(document)
    finish(document, "答辩人", BUSINESS_B[0], recipient, "答辩书副本、主体身份证明、授权委托书（有代理人时）及证据材料。")
    return document


def review_parties(document, *, enforcement=False):
    # Judicial-review roles may be the reverse of the arbitration's roles.
    # Distinct keys avoid silently reusing the phase-4 applicant/respondent prefill.
    applicants = base.party_field("reviewApplicants", "申请人（被执行人）" if enforcement else "申请人", *BUSINESS_B)
    respondents = base.party_field("reviewRespondents", "被申请人（申请执行人）" if enforcement else "被申请人", *BUSINESS_A)
    for descriptor in (applicants, respondents):
        descriptor["description"] = "按本次司法审查中的地位填写，并在基本信息中写明原仲裁地位；不要直接沿用原仲裁的申请人、被申请人顺序。"
        for member in descriptor["fields"]:
            if member["key"] == "details":
                member["description"] = "自然人填写性别、出生日期、国籍、住所和联系方式，其他身份信息按提交要求补充。法人或非法人组织填写住所及法定代表人或者代表人的姓名、职务和联系方式。注明原仲裁中的地位；缺失信息说明待核。"
    base.parties(document, [applicants, respondents])
    representative(document)


def award_fields(document):
    rows = []
    for key, label, description, example in (
        ("awardInstitution", "作出裁决的仲裁机构", "填写裁决书载明的仲裁机构全称。", "某仲裁委员会"),
        ("awardNumber", "仲裁裁决书编号", "填写完整裁决书编号及需审查的裁决主文项。", "（2026）某仲裁字第123号"),
        ("awardMadeOn", "裁决作出日", "填写裁决书载明的作出日期。", "2026年10月15日"),
        ("awardReceivedOn", "申请人收到裁决书日期", "填写申请人实际收到裁决书的日期，并附送达证明。", "2026年10月20日"),
    ):
        rows.append((label, document.use(base.text(key, label, description, example))))
    document.heading("被申请审查的仲裁裁决")
    document.table(("事项", "记载"), (45, 111), rows)
    document.section("裁决主要内容及生效日期", base.narrative(
        "awardSummary", "裁决主要内容及生效日期", "概述裁决主文、给付或履行义务、费用负担及生效日期；境内商事仲裁裁决自作出之日起生效，不把申请人收到裁决书的日期写成生效日期。",
        "裁决示例商贸有限公司支付所列货款并承担相应仲裁费用，具体主文及金额以随附裁决书为准；裁决于2026年10月15日作出并生效。",
    ))


def review_grounds(document):
    grounds = base.list_field("grounds", "法定事由及证据", "选择实际主张的法定事由逐项说明，不能只写对实体结果不服。", [
        base.text("legalGround", "法定事由和条款", "写明适用的法条款项及对应事由；涉外、劳动等裁决须另用相应规则。", "中华人民共和国仲裁法第七十一条第一款第二项"),
        base.narrative("facts", "对应事实", "说明本案具体事实、争议事项、关键时间及影响。", "裁决中一项争议是否超出仲裁协议范围，应结合协议和请求记录说明。"),
        base.narrative("evidence", "证据及对应位置", "填写能够证明该事由的材料编号、页码、笔录或裁决段落。", "仲裁协议、申请书及裁决书相关页，见证据1至3。"),
    ])
    base.item_heading(document, "事实、理由和证据对应", grounds, "{{@index}}. {{legalGround}}\n事实：{{facts}}\n证据：{{evidence}}")


def arbitration_set_aside():
    document = form("arbitration-set-aside-application", "撤销仲裁裁决申请书（境内非涉外商事仲裁）", "向有管辖权的法院申请撤销境内非涉外商事仲裁裁决。", [
        arb_law("第七十条至第七十四条、第七十七条、第八十三条、第九十三条、第九十六条"),
        base.source("最高人民法院关于审理仲裁司法审查案件若干问题的规定", ARBITRATION_REVIEW_RULES, "第六条、第七条"),
        base.source("最高人民法院诉讼文书样式：申请书（申请撤销仲裁裁决用）", SET_ASIDE_FORM, "申请人、被申请人、请求事项、裁决结果、事实和理由、受文法院、附件及签署栏"),
    ], notes=[
        "本模板仅用于境内非涉外机构商事仲裁；涉外裁决、境外裁决、劳动仲裁和案外人救济应另行选择适用程序。",
        "现行仲裁法第七十二条为收到裁决书之日起三个月，不沿用旧法六个月。跨2026年3月1日的新旧法适用、历史裁决及过渡处理应逐案核对，不自动追溯缩短期限。",
        "法定撤销事由、管辖法院与原仲裁请求分开填写；本次审查申请人可能是原仲裁被申请人。",
        "依仲裁司法审查规定第六条记载自然人的出生日期、国籍、住所，以及裁决主要内容和生效日期；附裁决书正本或者经证明无误的副本，外文材料附中文译本。",
        "最高法2016年撤裁样式仅作为格式要素参照；其说明中的旧仲裁法第五十八条、第五十九条及六个月期间不作为本模板现行依据。",
    ])
    document.title("撤销仲裁裁决申请书")
    recipient = document.use(base.text("reviewCourt", "受理撤裁申请的法院", "核对仲裁机构所在地的中级人民法院及依法适用的集中管辖规定，填写实际受理法院全称。", "某市中级人民法院"))
    review_parties(document)
    award_fields(document)
    document.section("申请事项", base.narrative(
        "relief", "撤销请求及范围", "写明申请撤销的裁决编号、全部或具体可分项以及申请费用负担请求；不将申请事项写成对实体争议重新判决。",
        "请求依法撤销所列仲裁裁决的相应裁决项；具体范围依裁决主文填写。",
    ))
    document.section("管辖与申请期间", base.narrative(
        "jurisdictionAndTimeliness", "管辖与期间事实", "写明机构所在地、受理法院依据、裁决收件日及提交日；涉及新旧法衔接时列明事实与适用依据。",
        "机构所在地、裁决收件凭证及拟提交日期已列明，按现行三个月规则核对期间。",
    ))
    review_grounds(document)
    document.optional_paragraph(base.narrative(
        "priorReview", "已有司法审查情况", "说明先前撤销、不予执行或重新仲裁程序、所提事由及结果，附已有裁判文书。",
        "此前未提出撤销或者不予执行申请。", False,
    ), "已有司法审查：{}")
    document.optional_paragraph(base.narrative(
        "executionStatus", "执行及中止申请情况", "已进入执行时写明执行法院、案号、采取措施及向执行法院提交受理证明的情况。",
        "执行案件是否立案及其案号以执行通知为准。", False,
    ), "执行情况：{}")
    base.evidence_section(document)
    finish(document, "申请人", BUSINESS_B[0], recipient, "裁决书正本或者经证明无误的副本、送达凭证、仲裁协议、仲裁程序材料、证明法定撤销事由的证据及相应副本；外文材料附中文译本。")
    return document


def arbitration_non_enforcement():
    document = form("arbitration-non-enforcement-application", "不予执行仲裁裁决申请书（被执行人用）", "在执行程序中按法定事由申请不予执行境内非涉外商事仲裁裁决。", [
        arb_law("第七十条、第七十一条、第七十五条至第七十七条、第八十四条、第九十三条"),
        base.law("第二百四十八条"),
        base.source("最高人民法院关于人民法院办理仲裁裁决执行案件若干问题的规定", ENFORCEMENT_RULES, "第二条、第七条、第八条、第十条、第十六条、第十七条、第二十条"),
    ], notes=[
        "本模板限被执行人对境内非涉外商事仲裁裁决提出申请；案外人、涉外裁决、劳动仲裁裁决和仲裁调解书不得直接套用。",
        "对于根据当事人和解或调解协议作出的仲裁裁决，另核对司法解释第十七条的特别限制及公共利益例外。",
        "一般期限为执行通知书送达之日起十五日；伪造证据或仲裁员违法等例外、撤裁申请已受理导致的重新起算须逐项符合司法解释第八条，不能笼统按裁决收件日起算。",
        "2018年司法解释网页保留旧民事诉讼法条号；本模板实体依据并列现行仲裁法第七十六条与民事诉讼法第二百四十八条，适用时核对后续司法解释及新旧法衔接。",
        "撤裁请求已被驳回后，再以相同事由请求不予执行，法院不予支持；多个不予执行事由原则上一并提出。本次请求、事由和此前裁判应完整披露。申请本身不等于执行已中止。",
    ])
    document.title("不予执行仲裁裁决申请书")
    recipient = document.use(base.text("reviewCourt", "负责不予执行审查的法院", "原则上为负责执行的中级人民法院；已指定基层法院执行的，核对移送审查的中级法院及实际提交要求。", "某市中级人民法院"))
    review_parties(document, enforcement=True)
    document.paragraph("执行案号：" + document.use(base.text("executionCaseNumber", "执行案号", "填写执行通知载明的执行案号。", "（2026）某01执123号")))
    document.paragraph("执行法院：" + document.use(base.text("executionCourt", "实际执行法院", "按执行通知填写实际执行法院全称，可能与负责审查的法院不同。", "某市中级人民法院")))
    document.paragraph("执行通知收件日：" + document.use(base.text("executionNoticeReceivedOn", "执行通知书送达日期", "填写执行通知书送达之日并附凭证；该日期不同于仲裁裁决收到日。", "2026年11月25日")))
    award_fields(document)
    document.section("申请事项", base.narrative(
        "relief", "不予执行请求及范围", "写明请求不予执行的裁决编号、全部或可分的裁决项；不将执行异议或实体再审请求混在此项。",
        "请求依法裁定对所列仲裁裁决的相关裁决项不予执行。",
    ))
    document.section("申请期间及既往审查", base.narrative(
        "timelinessAndPriorReview", "期间起算及既往撤裁情况", "一般写明执行通知送达日和提出申请日；依例外起算的，写明知悉日期、证据和执行尚未终结的事实；有撤裁受理或驳回裁判时写明日期、理由与生效情况。",
        "按执行通知送达凭证核对十五日期间，此前撤裁及不予执行申请情况如实列明。",
    ))
    review_grounds(document)
    document.optional_paragraph(base.narrative(
        "stayAndSecurity", "中止执行与担保", "确需申请中止执行时另列请求、法定条件及可提供的担保；是否准许由法院依法决定。",
        "拟另行提交中止执行申请，并根据法院要求提供相应材料。", False,
    ), "中止执行与担保：{}")
    base.evidence_section(document)
    finish(document, "申请人（被执行人）", BUSINESS_B[0], recipient, "执行通知及送达证明、裁决书、仲裁协议、相关仲裁卷宗、法定事由证据、已有司法审查裁判及副本。")
    return document


def labor_arbitration_application():
    document = form("labor-arbitration-application", "劳动仲裁申请书", "按劳动争议仲裁程序提出请求并说明劳动关系、管辖、时效事实和证据。", [
        labor_law("第二条、第六条、第二十一条至第二十四条、第二十七条、第二十八条、第四十七条至第五十三条"),
        base.source("劳动人事争议仲裁办案规则（人力资源和社会保障部令第33号）", LABOR_CASE_RULES, "第二十九条"),
        arb_law("第九十三条"),
    ], notes=[
        "劳动争议仲裁不以商事仲裁协议为前提；按劳动合同履行地或用人单位所在地及当地受理分工确定委员会。",
        "一年时效的起算、中断、中止及在职拖欠劳动报酬例外按劳动争议调解仲裁法第二十七条核对，不仅凭入职或离职日期推算。",
        "劳动仲裁不收费。对裁决不服的救济应区分终局与非终局、劳动者与用人单位；用人单位对终局裁决申请撤销为收到裁决书之日起三十日内的专门程序，不能套用商事撤裁三个月模板。",
        "本模板针对劳动争议；事业单位人事争议、工伤认定或待遇行政争议及社会保险征缴等事项，受理途径和特别规则需另行核对。",
    ])
    document.title("劳动仲裁申请书")
    recipient = institution(document, labor=True)
    arbitration_parties(document, labor=True)
    requested_items(document, "仲裁请求", "请求裁决被申请人支付列明期间的欠付工资")
    document.section("劳动关系及管辖事实", base.narrative(
        "employmentAndJurisdiction", "劳动关系及管辖事实", "写明入职、劳动合同主体、实际工作地点、用人单位所在地和选择该委员会的事实依据；劳务派遣等涉及共同当事人的说明各方关系。",
        "申请人于2026年1月入职示例用人单位，在某市某区仓库工作，合同及用工记录随附。",
    ))
    document.section("事实和理由", base.narrative(
        "facts", "事实和理由", "按请求逐项写明争议期间、约定、履行或解除事实、金额计算以及法律依据，区分劳动关系与劳务关系。",
        "争议期间的工资支付情况与约定不一致，已付款、差额及相关沟通均列入附件。",
    ))
    document.section("仲裁时效相关事实", base.narrative(
        "limitationFacts", "仲裁时效事实", "逐项写明知道权利受侵害的日期、主张权利或请求救济证据、对方同意履行的记录；主张在职欠薪例外或中止的说明具体情形及终止劳动关系日期。",
        "案涉为工资请求，劳动关系是否终止及主张权利的日期、材料另列，按各请求分别核对时效。",
    ))
    rows = []
    for key, label, description, example in (
        ("employmentContract", "劳动合同与履行", "填写合同签订、期限、岗位、用工类型和实际工作期间；未签书面合同则说明情况。", "有书面劳动合同，入职和岗位信息见合同及考勤。"),
        ("wagesAndAttendance", "工资与考勤", "分列工资标准、组成、已付未付期间、考勤、加班和年休假相关事实及计算。", "工资表、银行流水与考勤按月份对应。"),
        ("termination", "解除或终止", "填写通知主体、日期、送达、理由和工作年限；是否主张继续履行、补偿或赔偿分别说明。", "解除通知和收到日期以附件记录为准。"),
        ("injuryAndBenefits", "工伤与待遇（涉及时）", "记录工伤认定、劳动能力鉴定、待遇项目及已付金额；区分尚在行政认定程序的事项。", "本案不涉及工伤待遇。"),
        ("employerHeldEvidence", "用人单位掌握的证据", "说明由单位掌握的考勤、工资或规章制度资料、证据内容与拟证明事实。", "请求核对单位保管的相关月份考勤及工资签收记录。"),
    ):
        rows.append((label, document.use(base.narrative(key, label, description, example, False))))
    document.table(("争议要素", "事实与材料"), (39, 117), rows)
    base.evidence_section(document)
    finish(document, "申请人", PERSON_A[0], recipient, "按被申请人人数提交的申请书副本、身份证明、劳动关系材料、请求金额明细及证据清单。")
    return document


# Original local element lists, not reproductions of the official form pages.
# Each row collects facts needed for the cited legal issue, leaving conclusions
# and uncertain case-specific figures for the lawyer to enter.
VARIANTS = {
    "house-lease": {
        "cause": "房屋租赁合同纠纷", "parties": (PERSON_A, PERSON_B),
        "basis": [civil_law("第五百六十三条、第五百七十七条、第七百零三条至第七百零八条、第七百一十二条至第七百一十六条、第七百二十一条至第七百二十四条、第七百三十三条"),
                  base.source("最高人民法院关于适用《中华人民共和国民事诉讼法》的解释（2022年修正）", base.CPL_INTERPRETATION, "第二十八条")],
        "claim": "判令被告支付到期未付租金", "amount": "12000.00",
        "response": ("支付租金及违约金", "对欠付期间和部分金额有异议", "请求核对已付租金、维修支出及双方结算记录。"),
        "facts": ("双方签订房屋租赁合同，房屋交付后部分租金未按期支付，催告与结算记录随附。", "租金、维修及退租结算存在争议，本方提交付款和交接材料说明。"),
        "notes": ["核对不动产所在地专属管辖及仲裁协议；返还房屋、解除、租金、押金和损失分别表述，不把所有费用合并成单一租金。"],
        "rows": [
            ("propertyAndRight", "房屋与出租权", "写明地址、面积、用途、权属或出租依据及规划许可等效力争议。", "房屋位于某市某区，面积及出租依据见合同附件。"),
            ("leaseAgreement", "租赁约定", "列合同订立日期、租期、租金、支付节点、押金、维修及用途约定。", "租期一年，月付租金，另有押金约定。"),
            ("handoverAndUse", "交付与使用", "记载交付日、设施清单、实际占用、是否转租及同意情况。", "交接清单和钥匙交付日期见附件。"),
            ("rentLedger", "租金与费用明细", "按期间列应收、已收、余额、押金及水电物业等费用，附凭证。", "争议租金按月份列明，已付款均已扣除。"),
            ("repairsAndDefects", "维修、瑕疵与装修", "记录故障、通知、维修、影响使用期间及装修同意和费用。", "双方对一次维修费用承担有异议。"),
            ("terminationAndNotice", "解除及通知", "写明解除依据、催告和通知发出、到达日期及对方意见。", "书面催告及签收情况见证据。"),
            ("returnAndDeposit", "腾退与结算", "列实际返还日、房屋状态、押金扣退、占有使用费和损失依据。", "退租交接与押金结算尚有部分争议。"),
        ],
    },
    "house-sale": {
        "cause": "房屋买卖合同纠纷", "parties": (PERSON_A, BUSINESS_B),
        "basis": [civil_law("第二百零九条、第二百一十四条、第二百一十五条、第五百零九条、第五百六十三条、第五百七十七条、第五百九十五条、第五百九十八条、第六百零一条、第六百二十六条")],
        "claim": "判令被告依约交付房屋并配合办理产权转移登记", "amount": "",
        "response": ("交付房屋并承担违约责任", "对履行条件和违约期间有异议", "结合付款、贷款审批和交付通知说明实际履行情况。"),
        "facts": ("双方订立房屋买卖合同，对约定交付及登记义务的履行发生争议。", "本方对原告陈述的付款与交付节点提出不同意见，相关材料随附。"),
        "notes": ["区分商品房、存量房及政策性房屋；预售许可、限购、贷款、专属管辖及特别司法解释按具体交易核对。"],
        "rows": [
            ("saleAndParties", "合同与交易类型", "列订约日期、合同版本、买卖双方、商品房或存量房等类型以及代理事项。", "双方签署房屋买卖合同，合同版本和主体见附件。"),
            ("propertyStatus", "房屋与权利状态", "列房屋位置、登记号、面积、共有、抵押查封及预售许可等情况。", "房屋信息与登记资料对应，权利负担另列。"),
            ("priceAndFinancing", "价款与贷款", "区分定金、订金、首付款、尾款、贷款和税费，列日期、金额及支付条件。", "已付款及贷款审批情况按时间列明。"),
            ("deliveryAndAcceptance", "交付与验收", "写明约定和实际交付日、条件、钥匙交接、验收及拒收理由。", "收到交付通知后，双方就交付条件提出不同意见。"),
            ("registration", "产权登记", "写明登记约定、材料提交、受理情况、未登记原因及协助义务。", "登记材料准备及申请记录随附。"),
            ("defectsAndArea", "质量、面积与配套", "记录缺陷、面积差异、维修请求、鉴定及证据；不直接填入未经核实的赔偿比例。", "质量异议和整改记录另附。"),
            ("defaultAndRemedy", "违约、解除与救济", "分别列继续履行或解除请求、催告送达、返款、利息及损失计算，说明请求关系。", "请求与违约条款逐项对应，避免重复计算返款和损失。"),
        ],
    },
    "construction": {
        "cause": "建设工程施工合同纠纷", "parties": (BUSINESS_A, BUSINESS_B),
        "basis": [civil_law("第七百八十八条至第七百九十三条、第七百九十五条、第七百九十九条、第八百零一条、第八百零三条、第八百零七条"),
                  base.source("最高人民法院关于适用《中华人民共和国民事诉讼法》的解释（2022年修正）", base.CPL_INTERPRETATION, "第二十八条")],
        "claim": "判令被告支付已到期的工程价款", "amount": "100000.00",
        "response": ("支付工程款", "对结算金额和付款条件有异议", "提交签证、验收、付款及质量问题材料，说明争议项目。"),
        "facts": ("双方签订施工合同，工程履行后就结算及支付发生争议。", "争议涉及工程量确认、已付款扣减及质量处理，本方逐项提出意见。"),
        "notes": ["核对资质、招投标、合同效力、实际施工人地位及专属管辖；工程价款优先受偿的主体、范围和期间须单独论证，不默认全部请求均优先受偿。"],
        "rows": [
            ("projectAndQualification", "项目与主体资质", "列项目地址、性质、发承包主体、资质、招投标、许可及转分包关系。", "项目位于某市某区，主体及资质材料随附。"),
            ("contractVersions", "合同版本与计价", "列中标文件、施工合同、补充协议、承包范围、固定价或计量计价方式。", "按合同及补充协议确定计价口径，版本差异另列。"),
            ("scheduleAndDelay", "开竣工与工期", "列约定和实际开工竣工、停复工、工期顺延及责任证据。", "开工通知、停工记录和竣工材料按日期排列。"),
            ("quantitiesAndVariations", "工程量与变更", "逐项说明签证、设计变更、工程量确认和有争议部分。", "争议工程量及签证编号见明细表。"),
            ("acceptanceAndQuality", "验收与质量", "列验收、实际交付使用、质量问题、修复、鉴定及保修记录。", "验收文件与质量异议分别列出。"),
            ("settlementAndPayment", "结算与已付款", "列结算提交确认、审价、到期节点、已付价款、质保金及余额。", "结算款扣除已付款，质保金单列。"),
            ("interestAndPriority", "利息与优先受偿", "请求利息或工程价款优先受偿时，列基数、起算、范围、行使日期及依据。", "对具体欠付工程价款主张的范围和日期另附说明。"),
            ("terminationAndLoss", "解除与损失", "说明解除通知、停窝工、修复和其他损失的因果关系及计算凭证。", "有相应请求时逐项附事实和金额证据。"),
        ],
    },
    "divorce": {
        "cause": "离婚纠纷", "parties": (PERSON_A, PERSON_B),
        "basis": [civil_law("第一千零七十九条至第一千零八十二条、第一千零八十四条至第一千零九十二条"), base.law("第二十二条、第二十三条、第六十五条")],
        "claim": "请求判决原告与被告离婚", "amount": "",
        "response": ("解除婚姻关系及子女安排", "分别陈述对离婚和各附随请求的意见", "依据实际婚姻生活、抚养情况及财产材料逐项答复。"),
        "facts": ("双方婚姻登记及婚后共同生活情况已列明，原告主张感情破裂的具体事实和证据随附。", "本方就双方婚姻现状、子女利益及财产债务分别说明意见。"),
        "notes": ["婚姻身份争议不能以商事仲裁替代。子女直接抚养、抚养费、探望、财产与债务分别提出具体请求；不把离婚登记冷静期当作诉讼离婚前置期。"],
        "rows": [
            ("marriageHistory", "婚姻登记与共同生活", "填写登记时间、地点、婚前相识、婚后生活和是否有既往离婚诉讼。", "婚姻登记及共同生活起止情况见材料。"),
            ("breakdownFacts", "感情状况与分居", "列具体事实、日期、分居或其他主张及证据，区分陈述和已证明事实。", "双方对分居原因和期间存在不同意见。"),
            ("specialCircumstances", "法定特别情形", "涉现役军人、怀孕分娩、家庭暴力或其他特别情形时据实说明；无需填不相关隐私。", "是否存在特别情形以当事人提供资料为准。"),
            ("children", "子女与抚养安排", "逐名列年龄、现实际照料、学习居住、本人意愿（适用时）、抚养费及探望方案。", "子女现生活安排、费用和双方方案分别列明。"),
            ("property", "夫妻财产", "区分共同与个人财产，列取得时间、资金来源、权属、价值及分割方案。", "房屋、存款等依清单逐项说明归属及分割意见。"),
            ("debts", "债权债务", "逐笔列发生时间、签署主体、用途、余额、债权人和共同债务争议。", "债务清单附合同及资金用途材料。"),
            ("compensationAndAssistance", "补偿、帮助与损害赔偿", "有请求时说明家务负担、生活困难或法定过错事实、金额和依据，避免混同。", "是否提出相应请求及具体依据另列。"),
        ],
    },
    "traffic-accident": {
        "cause": "机动车交通事故责任纠纷", "parties": (PERSON_A, PERSON_B),
        "basis": [civil_law("第一千一百六十五条、第一千一百七十三条、第一千一百七十九条、第一千一百八十三条、第一千二百零八条至第一千二百一十三条")],
        "claim": "判令被告按依法应承担的责任赔偿列明的交通事故损失", "amount": "12000.00",
        "response": ("赔偿事故损失", "对部分项目、金额和责任分担有异议", "请结合事故材料、票据、鉴定及保险合同核对责任范围。"),
        "facts": ("交通事故造成损失，各方对责任范围及赔偿明细存在争议，事故和损失材料随附。", "本方按事故责任、损失项目、保险及已付款分别提出意见。"),
        "notes": ["驾驶人、所有人或管理人、用人单位与保险人地位需分别核对；交强险、商业险和侵权人的责任不预设为一律连带。赔偿标准按适用年度和地区核对。"],
        "rows": [
            ("accident", "事故经过", "列时间、地点、车辆、道路情况、经过及公安交管处理文书。", "事故经过与现场记录、认定书对应。"),
            ("responsibility", "责任认定与争议", "记录事故认定内容、复核或异议以及本方对民事责任的意见和理由。", "对责任比例是否有异议及理由另列。"),
            ("participants", "驾驶与车辆关系", "区分驾驶人、所有人、管理人、雇佣或职务行为、租借转让等关系。", "车辆登记人与实际驾驶人及使用关系见附件。"),
            ("insurance", "保险及赔付", "分别列交强险、商业险保险人、保单、期间、限额及免责抗辩和赔付记录。", "两类保险分别核对保单与事故发生日。"),
            ("injuryAndTreatment", "伤情、治疗与鉴定", "列就医、诊断、住院、护理及误工等事实，鉴定结论与异议。", "病历、医嘱、鉴定及相关期间材料随附。"),
            ("losses", "损失项目与计算", "逐项列费用、基数、期间、适用标准出处及证据；避免重复计入垫付和保险已赔部分。", "各项目按赔偿明细表逐项核对。"),
            ("paymentsAndSettlement", "先行支付与协商", "列各方垫付、保险理赔、救助款、和解及抵扣关系。", "已付款与收款凭证逐笔对应。"),
        ],
    },
    "property-services": {
        "cause": "物业服务合同纠纷", "parties": (("示例物业服务有限公司", BUSINESS_A[1]), PERSON_B),
        "basis": [civil_law("第五百七十七条、第九百三十七条至第九百四十四条、第九百四十六条至第九百五十条")],
        "claim": "判令被告支付列明期间的物业服务费", "amount": "3600.00",
        "response": ("支付物业费及违约金", "对收费期间、标准和部分履行情况有异议", "提交收费凭证、服务记录及沟通材料逐项说明。"),
        "facts": ("物业服务期间双方对费用支付和履行情况发生争议，合同及收费明细随附。", "本方对服务履行、费用计算及已付金额分别提出意见。"),
        "notes": ["前期物业合同与业委会选聘合同应区分；服务质量异议须指向具体事实及请求，不能仅凭房屋空置自动推导免缴费用。"],
        "rows": [
            ("propertyAndOwner", "物业与缴费主体", "列物业地址、面积、权属、交付时间、业主或实际使用人与缴费关系。", "房屋面积和交付时间见权属及交接材料。"),
            ("serviceAgreement", "合同与服务范围", "列前期或后续合同、签约主体、选聘依据、期限、项目、标准及变更。", "合同版本、服务区域和期间分别列出。"),
            ("feeCalculation", "收费标准与明细", "按期间列收费依据、面积、单价、减免、到期日及欠费，区分专项费用。", "欠费逐月核算，专项费用不混入基础物业费。"),
            ("servicePerformance", "履行与质量异议", "对应保洁、秩序维护、维修等列具体履行或缺陷、通知和处理记录。", "双方服务记录与投诉处理材料随附。"),
            ("payments", "已付费用", "逐笔列支付、收据、冲抵期间及仍有争议的余额。", "缴费凭证与账单逐项比对。"),
            ("demandAndPenalty", "催告与违约金", "列书面催告到达、合理期限、违约条款和计算；请求减少违约金时说明理由。", "催告凭证、期限和计算明细另附。"),
            ("handover", "终止与交接", "合同终止或更换服务人时说明终止日、交接及过渡服务期间。", "本案是否涉及更换物业与交接以材料为准。"),
        ],
    },
    "financial-loan": {
        "cause": "金融借款合同纠纷", "parties": (BANK, BUSINESS_B),
        "basis": [civil_law("第六百六十七条至第六百七十六条、第六百八十条、第六百八十一条、第六百八十五条至第六百九十四条")],
        "claim": "判令被告偿还到期未还借款本金", "amount": "100000.00",
        "response": ("偿还借款本息", "对余额及部分利息费用有异议", "请求按实际放款、还款与有效合同条款重新核对明细。"),
        "facts": ("贷款发放后部分债务到期未清偿，合同、放款及还款明细随附。", "本方对已还金额、到期条件和费用计算分别提出意见。"),
        "notes": ["本模板针对金融机构贷款，机构资质、利率费用规则和担保效力须分别核对，不直接搬用民间借贷利率上限。"],
        "rows": [
            ("creditAgreement", "授信及借款合同", "列贷款人资质、借款人、合同编号、授信额度、用途、期限及展期。", "授信与单笔借款合同分别列明。"),
            ("disbursement", "实际放款", "逐笔列到账日期、金额、收款主体及受托支付情况。", "实际放款以银行凭证为准。"),
            ("interestAndFees", "利息及费用约定", "区分固定或浮动利率、重定价、罚息、复利及费用；列提示说明和计算口径。", "按合同列明各计费项目、基数、期间及标准。"),
            ("repayment", "还款与余额", "列到期计划、各次还款、抵充顺序及本金利息余额。", "全部还款逐笔扣除后形成争议余额。"),
            ("acceleration", "到期或提前到期", "主张提前到期或解除时写明触发事由、通知到达和合同依据。", "有关通知和送达材料随附。"),
            ("security", "保证与物保", "列保证方式、范围、期间、签署与追索；物保列标的、登记、顺位及最高额。", "每份担保文件及履行请求日期分别核对。"),
            ("recoveryCosts", "实现债权费用", "请求费用时列合同依据、实际发生凭证及与本案的关联。", "已实际发生的相关费用按凭证列明。"),
        ],
    },
    "credit-card": {
        "cause": "信用卡纠纷", "parties": (BANK, PERSON_B),
        "basis": [base.source("最高人民法院关于审理银行卡民事纠纷案件若干问题的规定", CARD_RULES, "第一条至第七条"), civil_law("第四百九十六条、第五百零九条、第五百七十七条")],
        "claim": "判令被告偿还核对后的信用卡透支本金", "amount": "12000.00",
        "response": ("支付透支本息及费用", "对交易归属和部分费用有异议", "请求核对授权交易、实际还款、格式条款提示及总费用。"),
        "facts": ("双方信用卡合同履行中产生透支还款争议，账单、交易和催收材料随附。", "本方对账单交易及费用提出具体异议，相关凭证随附。"),
        "notes": ["区分普通透支、分期和疑似盗刷；利息、复利、费用、违约金逐项列明。不能仅以使用密码即当然认定持卡人本人或授权交易。"],
        "rows": [
            ("cardAgreement", "申领与合同", "记录申领、核验、发卡激活、合同版本及利息费用条款的提示说明。", "申领资料、领用合约和提示证据分别提交。"),
            ("transactions", "交易与授权", "列争议交易日期、类型、金额、商户或渠道和授权情况，保留必要的账号脱敏。", "按交易明细标明有无异议，不在文书公开完整卡号。"),
            ("billing", "账单与计算", "分本金、利息、复利、费用、违约金列基数、期间及累计金额。", "计算表分别列出各项，扣除已还款。"),
            ("repayment", "还款与抵充", "列各笔还款、扣划日期及抵充顺序，对账差异单列。", "还款流水与账单逐期对应。"),
            ("collection", "到期与催收", "列逾期、催收方式、发送和收件记录、分期取消或加速到期通知。", "催收凭证及约定地址按实际材料填写。"),
            ("unauthorizedUse", "盗刷或非授权争议", "涉及争议时列真卡所在地、交易地、报警、挂失、通知及银行保全证据情况。", "不存在此类争议则说明不涉及；有争议时附具体证据。"),
            ("feeObjection", "条款与费用异议", "对提示说明、总费用过高或其他争议分别写明事实与请求。", "是否请求调整相关费用以及依据由本方明确。"),
        ],
    },
    "finance-lease": {
        "cause": "融资租赁合同纠纷", "parties": (("示例融资租赁有限公司", BUSINESS_A[1]), BUSINESS_B),
        "basis": [civil_law("第七百三十五条至第七百四十二条、第七百四十五条、第七百四十六条、第七百五十一条、第七百五十二条、第七百五十五条至第七百五十八条")],
        "claim": "判令被告支付依约到期未付的租金", "amount": "12000.00",
        "response": ("支付租金并承担损失", "对租金范围和租赁物处置价值有异议", "请求结合交付、租金支付、收回财产及损失明细核对。"),
        "facts": ("融资租赁履行中出现租金支付争议，合同、购买与交付材料随附。", "本方对实际租赁交易、到期金额及租赁物处理提出具体意见。"),
        "notes": ["核对租赁物真实存在、所有权与融资租赁实质；全部租金请求与解除收回租赁物后的损失计算应说明关系，避免重复受偿。"],
        "rows": [
            ("structure", "交易结构与合同", "区分直租、售后回租等，列出租人、承租人、出卖人及各合同日期。", "购买和租赁合同的主体与关系分别列出。"),
            ("assetAndOwnership", "租赁物与权属", "列名称、型号、编号、价值、真实存在证明、权属转移与登记。", "租赁物清单与所有权材料对应。"),
            ("purchaseAndDelivery", "购买与交付", "列购买价支付、实际交付、验收、拒收和质量异议及索赔安排。", "付款、验收及交付文件随附。"),
            ("rentalTerms", "租金与其他费用", "列本金成本、租期、租金计划、保证金、留购价、服务费及计算依据。", "应付项目按合同和计划表分类列明。"),
            ("payments", "履行与余额", "逐期列已到期、已支付、抵扣、剩余租金及逾期情况。", "余额已扣除实际租金与保证金抵扣款。"),
            ("defaultAndNotice", "违约与通知", "列催告、合理期限、提前到期或解除通知及到达。", "违约触发与催告送达均有对应材料。"),
            ("returnAndLoss", "收回、处置与损失", "列是否收回、估值、变价、残值和损失计算，说明与租金请求的关系。", "租赁物处置与抵扣金额单列。"),
            ("security", "担保与其他主体", "有关担保人时列方式、范围、期间与追索记录，出卖人责任另行说明。", "担保文书及请求履行的日期另附。"),
        ],
    },
}


def elements_form(variant, *, defense):
    data = VARIANTS[variant]
    kind = "civil-defense" if defense else "civil-complaint"
    title = "民事答辩状" if defense else "民事起诉状"
    document = form(kind, f"{title}（{data['cause']}）", "按争议要素填写当事人、请求或答辩、事实理由和证据。", [
        base.law("第六十条、第一百二十八条" if defense else "第六十条、第一百二十二条至第一百二十四条"),
        base.court_sample("民事答辩状（公民对民事起诉提出答辩用）" if defense else "民事起诉状（公民提起民事诉讼用）", 216 if defense else 181),
        base.court_sample("民事答辩状（法人或者其他组织对民事起诉提出答辩用）" if defense else "民事起诉状（法人或者其他组织提起民事诉讼用）", 224 if defense else 187),
        base.ELEMENTS_SOURCE,
        base.source("法院发布的常用案件两状示范文本目录", FORM_INDEX, f"{data['cause']}两状；本资源为本地重编草稿"),
        *data["basis"],
    ], variant=variant, notes=[
        "参考现行示范文本的要素分类重新编写。未宣称逐字复刻官方表格；提交时按受诉法院提供的当期格式、材料和上传要求调整。",
        "依法应由法定代理人代为诉讼的，在该当事人基本信息中另列法定代理人的姓名、身份、住所、联系方式及代理关系；委托诉讼代理人另填代理人栏目。",
        "自然人按最高法样式签名；法人或其他组织按相应样式加盖公章，并由法定代表人或主要负责人签名。",
        "2026-12-06核验已确认2025年两状示范文本发布通知；官方完整附件及目录所列分份表格本次未取得可读版本，与附件逐栏对应关系仍待核。保留草稿，提交前按受诉法院现行表格核对。",
        *data["notes"],
    ])
    document.title(title, f"（{data['cause']}）")
    court = document.use(base.court_field())
    cause = document.use(base.cause_field(data["cause"]))
    document.paragraph("案由：" + cause)
    if defense:
        document.paragraph("案号：" + document.use(base.case_field()))
    plaintiff, defendant = data["parties"]
    groups = [
        base.party_field("plaintiffs", "原告", *plaintiff, details_required=not defense),
        base.party_field("defendants", "答辩人（被告）" if defense else "被告", *defendant),
    ]
    if defense:
        groups.reverse()
    if variant != "divorce":
        groups.append(base.party_field("thirdParties", "第三人（涉及时）", *base.THIRD, required=False, details_required=False))
    document.heading("当事人信息")
    base.parties(document, groups, table=True)
    base.litigation_agent(document)
    if defense:
        base.defenses(document, *data["response"], table=True, guidelines="对认可范围与有异议的具体项目分别写明；需要反诉的另行办理。")
    else:
        requested_items(document, "诉讼请求", data["claim"], amount_example=data["amount"])
    document.optional_paragraph(base.narrative(
        "jurisdictionFacts", "管辖相关事实", "写明受诉法院的管辖依据及有关住所、履行地或不动产所在地；存在协议或管辖异议的如实说明。",
        "管辖依据与相应住所或标的所在地材料另列。", False,
    ), "管辖相关事实：{}")
    document.optional_paragraph(base.narrative(
        "priorPreservation", "既有保全或相关程序", "已采取保全或存在相关案件时填写法院、案号、时间及关联范围。",
        "未申请保全，其他相关程序如实列明。", False,
    ), "既有保全或相关程序：{}")
    document.section("事实和理由", base.narrative("facts", "事实和理由", "以真实材料串联主要事实和各项请求或答辩依据；不明之处明确说明。", data["facts"][int(defense)]))
    rows = []
    for key, label, description, example in data["rows"]:
        if defense:
            description = "说明对原告该项陈述的认可范围、异议及证据。" + description
            example = "本方就该项事实及证据分别说明意见，未核实内容明确标注待核。"
        rows.append((label, document.use(base.narrative(key, label, description, example, False))))
    document.table(("争议要素", "本方陈述"), (39, 117), rows)
    document.optional_paragraph(base.narrative(
        "legalBasis", "法律及其他依据", "按请求或答辩事项列明现行法律具体条款、合同条款（适用时）以及版本与适用时间。",
        "依据与相应争议项目逐项对应，未核实的条号不填作确定依据。", False,
    ), "法律及其他依据：{}")
    base.evidence_section(document)
    document.optional_paragraph(base.text(
        "mediationPreference", "纠纷解决意愿", "按当事人真实意愿填写，不预先替当事人同意调解。", "具体意愿由当事人填写。", False,
    ), "对纠纷解决方式的意愿：{}")
    finish(document, "答辩人" if defense else "具状人", defendant[0] if defense else plaintiff[0], court, "文书副本、主体材料及按请求或答辩逐项整理的证据清单。",
           signature_note=base.CIVIL_SIGNATURE_NOTE, signer_description=base.CIVIL_SIGNER_DESCRIPTION)
    return document


def build():
    for factory in (
        arbitration_application, arbitration_defense, arbitration_set_aside,
        arbitration_non_enforcement, labor_arbitration_application,
    ):
        factory().save()
    for variant in VARIANTS:
        for defense in (False, True):
            elements_form(variant, defense=defense).save()


if __name__ == "__main__":
    build()

