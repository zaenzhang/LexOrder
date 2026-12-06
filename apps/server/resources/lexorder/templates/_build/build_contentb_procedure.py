"""Build LW-CONTENT-B procedural applications with the existing DOCX helpers.

Only this module's six new template pairs are written. No application, test or
legacy template build is invoked. Legal sources checked on 2026-12-06.
"""

from build_templates import (
    CPL_INTERPRETATION,
    EVIDENCE_RULES,
    FIRM,
    LAWYERS_LAW,
    PLAINTIFF,
    Form,
    attachments,
    case_field,
    closing,
    court_field,
    court_sample,
    date_field,
    evidence_fields,
    item_heading,
    law,
    list_field,
    litigation_agent,
    narrative,
    parties,
    party_field,
    source,
    text,
)


INTERPRETATION_TITLE = "最高人民法院关于适用《中华人民共和国民事诉讼法》的解释（2022年修正）"
EVIDENCE_TITLE = "最高人民法院关于民事诉讼证据的若干规定（2019年修正）"
SAMPLE_NOTE = (
    "最高人民法院2016年文书样式仅作为结构参考；其说明中的旧民诉法条号已按2023年修正文本核对，"
    "本模板不是官方样式的逐页复刻。提交要求以受诉法院现行要求为准。"
)
COMMON_NOTES = [
    "本模板为中国内地民事程序草稿，字段示例均为虚构，不自动成为案件事实。",
    SAMPLE_NOTE,
]


def interpretation(article):
    return source(INTERPRETATION_TITLE, CPL_INTERPRETATION, article)


def evidence_rule(article):
    return source(EVIDENCE_TITLE, EVIDENCE_RULES, article)


def application(kind, title, description, sources, notes, *, role_description="据实填写原告、被告、第三人等当前诉讼地位。"):
    form = Form(kind, title, description, sources, notes=[*COMMON_NOTES, *notes])
    form.title(title)
    parties(form, [party_field("applicationParties", "申请人", *PLAINTIFF)])
    form.paragraph("申请人在本案中的诉讼地位：" + form.use(text(
        "proceduralRole", "申请人诉讼地位", role_description, "被告",
    )))
    litigation_agent(form)
    form.paragraph("案号：" + form.use(case_field()))
    form.paragraph("案由及当事人：" + form.use(text(
        "caseSummary", "案由及当事人", "写明案件双方或多方主体及案由，与案号相对应。",
        "张某与示例商贸有限公司买卖合同纠纷",
    )))
    return form


def supporting_evidence(form):
    item_heading(form, "支持本申请的证据", list_field(
        "supportingEvidence", "申请依据材料", "列明支持本申请的材料；不把尚待法院调取的证据写成已提交。",
        evidence_fields(), required=False,
    ), "{{@index}}. {{name}}；来源：{{source}}；内容：{{content}}；证明对象：{{purpose}}。")


def finish_application(form, attachment_example):
    supporting_evidence(form)
    court = form.use(court_field(label="本案受诉法院"))
    closing(form, "申请人", PLAINTIFF[0], court)
    attachments(form, attachment_example)
    return form


def jurisdiction_objection():
    form = application(
        "jurisdiction-objection-application", "管辖权异议申请书",
        "在民事一审答辩期间提出管辖异议，说明拟移送法院、管辖连接点及送达事实。",
        [law("第一百二十八条、第一百三十条"), interpretation("第八十二条"), court_sample("异议书（对管辖权提出异议用）", 6)],
        [
            "适用于民事一审管辖异议；行政诉讼、仲裁管辖、执行管辖或对异议裁定的上诉应分别处理。",
            "异议应在提交答辩状期间提出；境内通常答辩期间与在我国领域内没有住所的被告不同，不能统一套用十五日。",
            "管辖理由须核对级别管辖、专属管辖、协议管辖及真实连接点；本模板不预设任一法院必然有管辖权。",
            "未提出管辖异议而应诉答辩或提出反诉可能产生应诉管辖，但级别管辖、专属管辖例外仍须核对。",
            "民诉法司法解释第八十二条规定，一审无独立请求权第三人无权提出管辖异议，不适用本模板。",
        ],
        role_description="填写依法具有提出管辖权异议资格的当事人在本案中的地位；一审无独立请求权第三人不适用。",
    )
    target = form.use(text("requestedCourt", "请求移送法院", "填写主张具有管辖权的法院全称，不自动使用当前案件法院。",
                           "某市另一示例区人民法院"))
    form.heading("请求事项")
    form.paragraph("请求依法审查本案管辖权异议，将本案移送" + target + "审理。")
    form.section("起诉材料送达与提出异议的期间", narrative(
        "serviceAndTimeliness", "送达及期间事实",
        "填写起诉状副本法定送达日、送达凭证、答辩期间、是否存在涉外或延长情形，以及是否已应诉答辩或提出反诉。",
        "申请人于2026年11月20日收到起诉状副本，凭证见附件；现于答辩期间内提出异议，尚未作实体答辩或提出反诉。",
    ))
    form.section("事实和管辖理由", narrative(
        "jurisdictionGrounds", "事实和管辖依据",
        "逐项写明本院无管辖权、拟移送法院有管辖权的事实、法律全称和具体条号，附连接点证明。",
        "本案合同履行地点及被告住所均在另一示例区，相关登记和履行材料见附件；具体适用条款经核对后填写。",
    ))
    form.section("约定管辖或专属、级别管辖的相关情况", narrative(
        "specialJurisdiction", "特别管辖情况",
        "有管辖协议的写明条款全文及效力争议；涉及专属、级别或已指定、移送、发回重审等情形时据实说明。",
        "合同未约定争议管辖；是否涉及专属、级别管辖已结合争议标的和请求核对。", False,
    ))
    form.section("送达联系信息", narrative(
        "serviceContact", "申请人送达地址与联系方式", "填入申请人可实际接收法院通知的地址和联系方式；电子送达按已确认方式填写。",
        "通信地址及办公电话见随附送达地址确认材料。",
    ))
    return finish_application(form, "起诉材料送达凭证、合同、住所或履行地点证明、授权委托材料。")


def evidence_investigation():
    form = application(
        "evidence-investigation-application", "调查取证申请书",
        "因客观障碍申请人民法院调查收集特定证据，逐项提供保管主体、明确线索和待证事实。",
        [law("第六十七条第二款、第七十条"), interpretation("第九十四条、第九十五条"),
         evidence_rule("第二十条至第二十四条"), court_sample("申请书（申请人民法院调查收集证据用）", 76)],
        [
            "本模板用于申请法院调查收集证据，不等同于律师调查令或书证提出命令。",
            "应在举证期限届满前书面提出；旧版服务指引中的提前七日要求不作为本模板统一规则。",
            "说明无法自行取得的客观原因和已有取证行动，不能仅以希望法院代为搜集所有资料替代具体证据线索。",
        ],
    )
    form.section("请求事项", narrative(
        "investigationRequest", "请求调取的范围", "写明请求法院调查的具体事项、时间段和证据形式，避免无关主体及过宽范围。",
        "请求法院向下列保管单位调取与涉案交易有关的记录，并依法组织质证。",
    ))
    items = list_field("investigationItems", "拟调取证据明细", "每项证据分别填写保管人和可执行的线索。", [
        text("name", "证据名称", "能够识别拟调取的文书、记录或电子数据。", "涉案交易交付登记记录"),
        narrative("holder", "被调查人基本情况", "姓名或单位全称、住所地、联系方式；信息不详时说明已知内容及查找线索。",
                  "示例仓储有限公司，住所及档案保管部门联系方式见附件。"),
        narrative("clue", "证据内容与明确线索", "列明时间范围、档案编号、业务单号、账号或其他准确定位信息及来源。",
                  "2026年10月相关批次交付登记；批次号与仓单号见已经提交的合同附件。"),
        narrative("purpose", "证明事实及关联性", "说明与哪一争议焦点有关，以及该证据预计能反映的事实。", "证明争议货物实际交付的时间和数量。"),
        narrative("obstacle", "客观障碍及已作努力", "写明不能自行调取的原因、曾向谁何时申请及答复或其他凭证。",
                  "保管单位书面答复仅向法院提供原始登记，申请人此前申请及答复附后。"),
    ])
    item_heading(form, "拟调查收集的证据及线索", items,
                 "{{@index}}. {{name}}\n被调查人：{{holder}}\n内容与线索：{{clue}}\n证明对象：{{purpose}}\n客观障碍：{{obstacle}}")
    form.section("提出申请的时间", narrative(
        "evidenceDeadline", "举证期限及申请时间", "根据举证通知、延期通知写明当前截止日与本次申请时间，不以最低天数替代实际通知。",
        "本案当前举证期限至2026年12月10日，申请人在该期限届满前提出本申请。",
    ))
    form.section("原始载体、保密或技术要求", narrative(
        "collectionRequirements", "调取方式与保密事项", "涉及电子数据、可能需要鉴定的材料或保密内容时，说明原始载体、记录制作过程及适当的查阅安排。",
        "请求记录电子登记的提取来源和过程，并就无关第三人的个人信息采取必要的保护措施。", False,
    ))
    return finish_application(form, "举证通知、已申请调取及被拒绝的材料、具体证据线索清单。")


def appraisal_application():
    form = application(
        "appraisal-application", "鉴定申请书",
        "就待证事实中的专门性问题向法院申请鉴定，区分鉴定事项、材料、机构选择和法院指定期间。",
        [law("第七十九条、第八十条"), interpretation("第一百二十一条"),
         evidence_rule("第三十条至第三十四条、第三十七条、第四十条、第四十一条"),
         court_sample("申请书（申请鉴定用）", 87)],
        [
            "本模板以首次申请鉴定为基本场景；补充鉴定、重新鉴定或反驳自行委托意见须分别说明理由，不只填写“不认可”。",
            "鉴定申请须在法院指定期间内提出并预交费用；无统一的固定申请天数。拟送鉴材料须依法质证。",
            "鉴定针对专门性事实，不能让鉴定人代替法院裁判合同效力、法律责任等纯法律问题。",
            "鉴定人由双方协商确定具备相应资格者，协商不成由法院指定；模板中的机构建议不等于已获准。",
        ],
    )
    form.paragraph("申请类型：" + form.use(text(
        "appraisalType", "申请类型", "填写首次鉴定、补充鉴定、重新鉴定或对自行委托意见申请鉴定；只选本次真实场景。", "首次鉴定",
    )))
    items = list_field("appraisalItems", "拟鉴定事项", "逐项说明专业问题、范围及待证事实。", [
        text("discipline", "鉴定类别", "填写适当的专业类别。", "文书鉴定"),
        narrative("question", "具体鉴定事项与范围", "使用可检验的具体问题，避免只写“查明事实”或要求确定法律责任。", "鉴定争议收货单上签名字迹与依法提供样本的同一性。"),
        narrative("necessity", "待证事实与必要性", "说明争议焦点、现有证据不能解决的问题，以及所申请鉴定的作用。", "签名真实性直接关联交付争议，双方现有陈述不能排除分歧。"),
    ])
    item_heading(form, "申请鉴定的事项", items,
                 "{{@index}}. 类别：{{discipline}}\n事项与范围：{{question}}\n必要性：{{necessity}}")
    materials = list_field("appraisalMaterials", "拟送鉴材料", "如实记录原件、样本来源及质证情况，尚待取得的应明确。", [
        text("name", "材料名称", "填写检材或样本的具体名称。", "争议收货单原件"),
        narrative("sourceAndCustody", "来源、载体与保管人", "说明原件或复制件、形成时间、持有人和取样方式。", "由合同相对方持有原件，申请依法调取并核验。"),
        narrative("reviewStatus", "质证及争议状态", "说明是否已质证、双方争议和尚缺材料，不预填“真实无误”。", "尚未完成质证，请法院组织质证后依法确定送鉴材料。"),
    ])
    item_heading(form, "检材与样本", materials,
                 "{{@index}}. {{name}}\n来源及保管：{{sourceAndCustody}}\n质证与争议：{{reviewStatus}}")
    form.section("申请期间与费用安排", narrative(
        "periodAndCosts", "法院指定期间及预交费用", "写明法院指定的申请截止日、通知来源和费用预交情况；尚未指定时如实说明。",
        "法院通知鉴定申请期间至2026年12月10日；申请人于期间内提出，按法院通知办理费用预交。",
    ))
    form.section("鉴定人选择意见", narrative(
        "expertSelection", "鉴定人协商或指定意见", "列明已协商结果、候选机构资质及利害关系，或者请求法院依法指定。",
        "申请依法组织双方协商具备相应资质的鉴定人；协商不成时由法院指定。", False,
    ))
    form.section("已有鉴定意见及本次申请的特别理由", narrative(
        "existingOpinion", "补充或重新鉴定理由", "仅有既往意见时填写其名称、日期、机构、具体问题；重新鉴定应对应第四十条事由并说明不能补正的理由。",
        "如存在既往意见，逐项列明资格、程序或依据问题及支持材料；能通过补正等解决的另行说明。", False,
    ))
    return finish_application(form, "鉴定申请通知或庭审记录、拟送鉴材料目录、相关取样和争议说明。")


def evidence_extension():
    form = application(
        "evidence-deadline-extension-application", "延期举证申请书",
        "在举证期限届满前申请延长实际举证期限，说明客观困难、未完成材料及具体所需时间。",
        [law("第六十八条"), interpretation("第一百条"), evidence_rule("第五十一条、第五十二条、第五十四条、第五十五条"),
         court_sample("申请书（申请延长举证期限用）", 74)],
        [
            "申请须于当前举证期限届满前书面提出；提出申请本身不代表法院已经准许或自动延长。",
            "举证期限由法院确定或由当事人协商经法院准许，最低期间不能作为每案统一截止日。",
            "已经逾期的证据应另外说明逾期原因和相关证明，不能用本模板倒填申请日。",
        ],
    )
    form.paragraph("现行举证截止日：" + form.use(text(
        "currentEvidenceDue", "当前举证截止日", "从举证通知及后续变更通知中确认的当前日期。", "2026年12月10日",
    )))
    requested = form.use(text("requestedEvidenceDue", "申请延长至", "填写希望延长至的明确日期；该日期仅为申请，不是已批准结果。", "2026年12月20日"))
    form.heading("请求事项")
    form.paragraph("请求将本案举证期限适当延长至" + requested + "。")
    form.section("原期限、通知及以往延期情况", narrative(
        "periodHistory", "通知与延期记录", "写明举证通知的日期和来源、起止时间、已准许的延期或管辖异议等有关事件。",
        "依据2026年11月10日收到的举证通知，当前举证截止日为2026年12月10日，尚无已准许的延期。",
    ))
    form.section("不能按期完成举证的客观原因", narrative(
        "objectiveDifficulty", "客观困难与发生时间", "说明具体障碍、发生时间、申请人已采取的措施及支持材料；避免空泛称工作繁忙。",
        "有关原始登记由异地保管单位保存，该单位书面告知档案调取需要额外时间；申请和答复凭证附后。",
    ))
    pending = list_field("pendingEvidence", "尚需提交证据", "说明每项证据的待证事实、取得进度和预计完成时间。", [
        text("name", "证据名称", "填写尚未取得或尚待核验的具体证据。", "交付登记原始档案"),
        narrative("purpose", "证明对象", "关联本案具体争议事实。", "证明实际交付数量。"),
        narrative("progress", "取得进度与预计时间", "写明联系记录、预计取得时间及依据，估计日期应说明不确定性。", "保管单位回复预计2026年12月16日前完成调取，尚需核对和编制目录。"),
    ])
    item_heading(form, "未完成证据及时间安排", pending,
                 "{{@index}}. {{name}}；证明对象：{{purpose}}；进度：{{progress}}。")
    form.section("所申请延长时间的理由", narrative(
        "requestedPeriodReason", "延长天数的必要性", "解释所申请日期与材料预计取得、核验和提交所需时间的关系。",
        "申请的延长时间用于取得原始档案并核验、整理后提交；已取得的证据仍将及时提交。",
    ))
    return finish_application(form, "举证通知、档案调取申请、保管单位答复及其他客观困难证明。")


def witness_attendance():
    form = application(
        "witness-attendance-application", "证人出庭申请书",
        "在举证期限届满前申请通知证人出庭，分别列出证人身份、亲身感知事实及出庭必要性。",
        [law("第七十五条至第七十七条"), evidence_rule("第六十七条至第七十条、第七十二条、第七十六条"),
         court_sample("申请书（申请通知证人出庭作证用）", 82)],
        [
            "申请在举证期限届满前提出，不沿用旧版服务指引中统一提前十日的口径。",
            "写明拟证明的亲身感知事实，不替证人编造陈述或拟定要求照读的证词。",
            "一般由法院准许并通知证人；有法定不能出庭情形，或双方同意采用其他方式时，均须经法院依法准许。证人必要费用依法先行垫付。",
        ],
    )
    form.heading("请求事项")
    form.paragraph("请求依法通知以下证人就相应待证事实出庭作证。")
    witnesses = list_field("witnessList", "拟出庭证人", "每名证人分别写明法定所需的身份、联系信息、作证内容及关联性。", [
        text("name", "证人姓名", "据实填写姓名。", "王某"),
        text("occupation", "职业", "填写证人职业或工作单位和职务。", "仓储工作人员"),
        narrative("addressAndContact", "住所及联系方式", "提供法院可以联络和送达的具体信息，不使用模板示例号码。", "住所及联系方式见随附已核对的证人信息表。"),
        narrative("relationship", "与当事人的关系", "如实说明亲属、劳动、业务往来或其他利害关系。", "证人为案涉仓储单位员工，与双方无亲属关系；工作关系据实说明。"),
        narrative("knownFacts", "作证的主要内容", "仅列明证人亲身感知的事实范围，不编造完整证言。", "证人参与案涉批次货物的现场清点，可说明清点流程及其实际见闻。"),
        narrative("relevanceAndNeed", "关联性及出庭必要性", "说明对应争议焦点，以及为何需要接受询问。", "清点数量存在争议，需要证人就原始记录和当时观察接受询问。"),
    ])
    item_heading(form, "证人及拟证明事项", witnesses,
                 "{{@index}}. {{name}}；职业：{{occupation}}\n住所与联系：{{addressAndContact}}\n关系：{{relationship}}\n主要内容：{{knownFacts}}\n关联性及必要性：{{relevanceAndNeed}}")
    form.section("申请时间与出庭安排", narrative(
        "witnessPeriod", "举证期限与庭审安排", "填写举证通知确定的截止日、本次申请日期及已知庭审安排；不伪造尚未收到的通知。",
        "举证期限至2026年12月10日，本申请于期限届满前提出；具体作证时间地点请法院依法通知。",
    ))
    form.section("作证方式的特别申请及理由", narrative(
        "alternativeTestimony", "其他作证方式的理由或双方同意情况", "有法定不能出庭情形，或双方同意采用其他方式时，填写拟采用方式、具体理由或同意情况及实现条件；是否准许由法院决定。",
        "申请采用视听传输方式，具体不能现场出庭的原因及证明或双方同意情况另附，请法院依法决定。", False,
    ))
    form.section("费用安排", narrative(
        "witnessCosts", "必要费用的先行垫付", "记载依法承担先行垫付的安排，不将最终负担预定给对方或证人。",
        "申请人依法先行垫付证人出庭必要费用，具体支付事项按法院通知办理。", False,
    ))
    return finish_application(form, "证人联系信息、与待证事实有关的材料，申请其他作证方式时另附理由证明。")


def law_firm_letter():
    title = "律师事务所函"
    form = Form("law-firm-letter", title, "证明律所受托并委派律师承办具体事项，与授权委托书和律师执业证明配套使用。", [
        source("中华人民共和国律师法（2026年修正）", LAWYERS_LAW, "第二十八条、第三十一条、第三十三条"),
        law("第六十一条、第六十二条"), interpretation("第八十八条第一项、第八十九条"),
    ], notes=[
        "用于民事、行政诉讼代理或通常非诉事项的律所委派证明，不替代委托人的授权委托书，不自动授予特别权限。",
        "2026年9月1日起施行的律师法修正后，统一接受委托、业务范围、权限内履职分别对应第二十八条、第三十一条、第三十三条。",
        "涉及行政、仲裁或具体非诉机构的收件和证明要求应按该程序核对；刑事辩护、法律援助等专用公函另行使用。",
        "示例均为虚构；填写真实执业律师和有效证号，不以实习人员替代执业律师。",
    ])
    firm = form.use(text("firm", "律师事务所全称", "填写实际接受委托并出函的律师事务所全称。", FIRM))
    form.paragraph(firm, "LexorderLetterhead")
    form.title(title)
    form.optional_paragraph(text("referenceNumber", "律所文号", "填写本所实际登记的文号。", "示律函〔2026〕10号", False), "文号：{}")
    recipient = form.use(text("recipientInstitution", "受函法院或机构", "按实际程序填写受函机构全称，不自动将原案件法院作为其他程序的受函机构。", "某市示例区人民法院"))
    form.paragraph(recipient + "：")
    client = form.use(text("clientName", "委托人", "填写实际委托人的姓名或名称。", "示例设备有限公司"))
    matter = form.use(narrative("entrustedMatter", "案件或委托事项", "写明案由或非诉事项、相对方、案号（已有时）、代理身份和办理阶段。", "委托人与示例商贸有限公司买卖合同纠纷一审案件，案号和代理地位依受理材料填写。"))
    form.paragraph("本所已接受" + client + "的委托，就以下事项委派律师办理：")
    form.paragraph(matter)
    lawyers = list_field("assignedLawyers", "本次指派律师", "逐名填写真实执业信息，人数和资格依适用程序核对。", [
        text("name", "律师姓名", "填写实际指派的执业律师姓名。", "赵某"),
        text("licenseNumber", "律师执业证号", "按有效执业证填写，示例仅为提示。", "填写经核对的实际律师执业证号"),
        text("contact", "联系地址和方式", "填写业务联络地址、办公电话或邮箱。", "本所办公地址及电话见随附联系表。"),
    ])
    item_heading(form, "指派律师", lawyers, "{{@index}}. {{name}}，律师执业证号：{{licenseNumber}}；联系信息：{{contact}}。")
    form.section("委派事项及期间", narrative(
        "assignmentScope", "委派范围与期间", "与委托合同和授权委托书一致，写明事项、程序阶段及终止条件。",
        "办理本案一审诉讼代理事务，代理权限以委托人另行签署的授权委托书载明内容为准。",
    ))
    form.paragraph("特此函告。")
    form.paragraph(firm + "（盖章）", "LexorderSignature")
    form.paragraph(form.use(date_field()), "LexorderSignature")
    attachments(form, "授权委托书、律师执业证复印件及该程序依法要求的其他证明材料。")
    return form


def build():
    for create in (
        jurisdiction_objection,
        evidence_investigation,
        appraisal_application,
        evidence_extension,
        witness_attendance,
        law_firm_letter,
    ):
        create().save()


if __name__ == "__main__":
    build()
