"""Generate only the LW-CONTENT-B enforcement, preservation and retrial forms.

Reuses the existing JSON contract, document styles, block helpers and stable ZIP
writer. Importing this module does not regenerate any template.
"""

from build_templates import (
    Form, amount, attachments, claims, closing, court_sample, item_heading,
    law, list_field, litigation_agent, narrative, parties, party_field, source, text,
)


CPL_INTERPRETATION = "https://ipc.court.gov.cn/zh-cn/news/view-6228.html"
EXECUTION_2020 = "https://www.court.gov.cn/fabu/xiangqing/282661.html"
OBJECTION_RULES = EXECUTION_2020
OBJECTION_ACTION = "https://www.court.gov.cn/fabu/xiangqing/471731.html"
TERMINATION_RULES = "https://www.court.gov.cn/fabu/xiangqing/30111.html"
EVIDENCE_RULES = "https://ipc.court.gov.cn/zh-cn/news/view-6230.html"
IP_CONDUCT_RULES = "https://www.court.gov.cn/fabu/xiangqing/135341.html"

BASE_NOTES = (
    "本模板为中国内地文书草稿；示例均为虚构，不会代替真实案件事实。法源核对日：2026-12-06。",
    "本次程序的法院、案号及当事人使用独立字段，不自动继承原审原被告或原审法院。",
    "AI 撰写或改写的实际文书沿用 generateDocumentDraft 的 generatedByAi 与稳定 draftId 标识；空白模板不写入虚构 AIGC 内容编号。",
    "所引旧版司法解释、官方样式中的民事诉讼法条号须映射至2023年修正文本；本模板 sources 的民事诉讼法条号已按现行文本列明。",
)


def interpretation(article):
    return source("最高人民法院关于适用《中华人民共和国民事诉讼法》的解释（2022年修正）", CPL_INTERPRETATION, article)


def make_form(identifier, title, description, sources, notes=()):
    form = Form(identifier, title, description, sources, notes=(*BASE_NOTES, *notes))
    form.title(title)
    return form


def filing_court(form, description="仅填写本次申请实际受理法院全称；管辖依据在相应事实栏说明，不直接使用原审法院。"):
    return form.use(text("filingCourt", "本次受理法院", description, "某市示例区人民法院"))


def person(key, label, name="张某", required=True):
    return party_field(key, label, name,
                       "女，1990年3月生，汉族，职员，住所地为某市示例区某路，送达地址及联系方式另附。",
                       required=required)


def company(key, label, required=True):
    return party_field(key, label, "示例商贸有限公司",
                       "住所地为某市示例区某街，法定代表人李某，经理，送达地址及联系方式另附。",
                       required=required)


def case_details(form, key="executionCaseNumber", label="执行案号", required=True):
    description = "填写本次程序对应的完整案号。" if required else "填写关联案件完整案号；尚未立案时可留空。"
    example = "（2026）某0101执123号" if key == "executionCaseNumber" else "（2026）某0101民初123号"
    descriptor = text(key, label, description, example, required)
    if required:
        form.paragraph(label + "：" + form.use(descriptor))
    else:
        form.optional_paragraph(descriptor, label + "：{}")


def supporting_evidence(form, example, purpose):
    collection = list_field("supportingEvidence", "支持本次申请的材料", "每份材料对应本次请求及待证事实，可增加多项。", [
        text("name", "材料名称", "填写证据或法律文书名称和编号。", example),
        text("source", "材料来源", "填写出具机关、形成途径或取得方式。", "由申请人提交原件核对的复印件"),
        narrative("purpose", "证明事项", "指向本次程序需要证明的事实。", purpose),
    ], required=False)
    item_heading(form, "证据和相关材料", collection, "{{@index}}. {{name}}。来源：{{source}}。证明事项：{{purpose}}。")


def finish(form, recipient, role="申请人", signer="张某", annex="身份证明、授权委托材料、相关法律文书、证据目录及证据材料各一组。"):
    attachments(form, annex)
    closing(form, role, signer, recipient)
    for descriptor in form.metadata["fields"]:
        if descriptor["key"] == "date":
            descriptor["example"] = "2026年12月6日"
    form.save()


def enforcement_application():
    form = make_form("enforcement-application", "强制执行申请书",
        "向有管辖权的法院申请执行已生效法律文书确定的给付义务，分列履行、余额和财产线索。",
        [law("第二百三十五条、第二百四十七条至第二百五十条、第二百六十四条"),
         source("最高人民法院关于人民法院执行工作若干问题的规定（试行）（2020年修正）", EXECUTION_2020, "第十六条、第十八条、第二十条"),
         court_sample("最高人民法院诉讼文书样式：申请书（申请执行用）", 639)],
        ("执行依据须已经生效、有明确给付义务且履行期限届满；不得把原审请求或未获支持的费用直接作为执行请求。",
         "仲裁裁决、公证债权文书等的管辖及提交材料另按相应特别规定核对；行政非诉执行和境外裁判承认不使用本通用民事执行模板。",
         "申请执行通常为二年；分期履行从最后一期届满日起算。中止、中断、权利承受、履行期未约定等情形须分别核对，模板不自动给出时效结论。",
         "迟延履行利息与一般债务利息分列，基数、利率、期间和已付抵扣据实填写；模板不将判决利率直接翻倍。"))
    recipient = filing_court(form)
    parties(form, [person("enforcementApplicants", "申请执行人"), company("enforcementRespondents", "被执行人")])
    litigation_agent(form)
    form.section("执行依据及生效、履行情况", narrative("enforcementTitle", "生效法律文书与履行情况",
        "逐项写明制作机关、文书类型、案号、作出及送达日期、生效依据、履行期限；分期的注明最后一期。",
        "某市示例区人民法院（2026）某0101民初123号民事判决已生效，履行期于2026年11月20日届满，被执行人尚未全部履行。"))
    claims(form, "申请执行事项", "请求执行生效判决确定的尚未清偿货款本金", guidelines="只能列生效文书确定的给付义务及依法应负的迟延履行责任，已履行部分应扣除；交付财产或行为义务写明对象、范围。")
    form.section("已履行、抵扣及剩余义务", narrative("performanceBalance", "履行及剩余义务",
        "按本金、利息、费用、非金钱义务分别列原确定数、已履行数和剩余数；说明款项抵充顺序及凭证。",
        "判决确定本金15000元，已支付3000元，尚欠12000元；利息、费用与其他义务另按判决及付款凭证列明。"))
    form.section("利息和迟延履行责任说明", narrative("interestStatement", "利息计算说明",
        "有利息请求才填，区分一般债务利息与加倍部分债务利息，写基数、期间、标准、计算截至日和附表。",
        "一般债务利息按判决确定的口径计算；加倍部分债务利息另依法计算，暂计至2026年12月6日，详见计算附表。", False))
    form.section("管辖与申请期间事实", narrative("jurisdictionAndLimitation", "管辖与时效事实",
        "写明选择法院依据、履行期届满或生效时间以及中止中断事实；权利承受人同时写承受依据。",
        "向第一审人民法院申请；履行期限届满日在申请前二年内，未主张中止、中断。"))
    form.section("已知财产线索", narrative("assetClues", "被执行人财产线索",
        "填写已知财产种类、位置、账户或登记线索、权属负担、相关保全案号；不掌握时写明。",
        "被执行人名下某设备存放于某市示例区仓库，设备序列号及保全情况见附件。", False))
    supporting_evidence(form, "生效判决、送达及生效证明、付款凭证", "证明执行依据、履行期限及未履行范围")
    finish(form, recipient, "申请执行人")


def enforcement_objection():
    form = make_form("enforcement-objection", "执行异议书",
        "在一次申请中明确执行行为异议或案外人标的异议的类型、具体请求、程序状态和支持证据。",
        [law("第二百三十六条、第二百三十八条"),
         source("最高人民法院关于人民法院办理执行异议和复议案件若干问题的规定（2020年修正）", OBJECTION_RULES, "第一条、第六条至第八条、第二十四条"),
         court_sample("最高人民法院诉讼文书样式：执行异议书（当事人、利害关系人提出异议用）", 642),
         court_sample("最高人民法院诉讼文书样式：执行异议书（案外人提出异议用）", 651)],
        ("一次文书以所选异议类型及其请求为主；同时涉及两类事由时按执行异议复议规定第八条分别识别，不把执行行为异议与案外人实体权利异议当作同一种救济。",
         "执行行为异议适用民事诉讼法第二百三十六条，异议裁定的实体救济通常为送达后十日内向上一级法院申请复议；案外人对标的的实体异议适用第二百三十八条，与原裁判无关时方走十五日内异议之诉。",
         "不得把法院十五日审查期限当作提出初次异议的统一期限；初次异议的程序终结、标的执行终结和当事人受让等边界见第六条。",
         "本模板不用于对财产分配方案异议、罚款拘留决定复议或直接申请撤销生效裁判；这些程序另有规定。"))
    recipient = filing_court(form, "填写负责执行并有权审查本次异议的法院；有指定、提级或委托执行时核对具体审查法院。")
    parties(form, [person("objectors", "异议人"), person("originalEnforcementApplicants", "申请执行人", "王某", False), company("originalEnforcementRespondents", "被执行人", False)])
    litigation_agent(form)
    case_details(form)
    form.section("异议类型和身份", narrative("objectionRoute", "本次异议类型及异议人身份",
        "明确填写其一：执行行为异议（申请执行人、被执行人或利害关系人）／案外人对执行标的的实体权利异议；写身份理由。不同异议另列且按第八条核对处理程序。",
        "案外人对执行标的的实体权利异议；异议人主张对被查封设备享有所有权，并非本案被执行人。"))
    form.section("异议对象与执行状态", narrative("challengedActionOrProperty", "异议对象和当前状态",
        "行为异议填写具体行为、实施日期、裁定或通知编号；案外人异议填写特定标的、查封处分日期及有无转让、交付、受让人身份、程序是否终结。",
        "异议指向执行法院查封的编号为示例A001的设备；该设备尚未拍卖交付，执行程序未终结。"))
    form.section("请求事项", narrative("objectionRequests", "异议请求",
        "行为异议写请求撤销或改正何种具体行为；案外人标的异议写中止对何项标的执行。不得混填撤销原判决、十日复议和十五日起诉。",
        "请求依法中止对编号为示例A001的设备的执行。"))
    form.section("事实、理由和法律依据", narrative("objectionReasons", "事实和理由",
        "对应所选类型写执行行为违法之处及利害关系，或者案外人权利取得、真实性及足以排除执行的依据；说明与原裁判的关系。",
        "异议人提交设备购买及交付材料，主张设备并非被执行人财产；该权属争议与执行依据确定的货款债务无关。"))
    form.section("提出异议的程序阶段", narrative("objectionTiming", "提出时点与知悉事实",
        "写知悉日期、具体执行阶段及符合第六条提出时点的理由；此处不自动套用十日或十五日。",
        "2026年12月1日获知查封，设备尚未执行终结；现向负责执行的法院提出书面异议。"))
    form.section("送达地址和联系方式", narrative("serviceDetails", "异议人送达资料", "填写本次异议人的准确送达地址、联系人和联系方式。", "送达地址、联系人及联系方式见随附送达地址确认材料。"))
    supporting_evidence(form, "查封清单、设备购买及交付凭证", "证明异议对象、权利来源及提出异议时的执行状态")
    finish(form, recipient, "异议人")


def enforcement_objection_complaint():
    form = make_form("enforcement-objection-complaint", "执行异议之诉起诉状",
        "案外人或申请执行人对标的异议裁定不服时，明确排除或准许执行的请求、主体地位与十五日起诉事实。",
        [law("第一百二十二条至第一百二十四条、第二百三十八条"),
         interpretation("第三百零二条至第三百零六条、第三百零九条至第三百一十三条"),
         source("最高人民法院关于审理执行异议之诉案件适用法律问题的解释", OBJECTION_ACTION, "第一条至第七条、第二十二条、第二十三条")],
        ("2025年执行异议之诉司法解释自2025年7月24日起施行；本模板纳入作出异议裁定的执行法院、轮候查封当事人及解除措施的请求字段。",
         "案外人起诉通常以申请执行人为被告；被执行人的地位按是否反对案外人主张及有无确权、给付请求确定。申请执行人起诉通常以案外人为被告，被执行人的地位按其主张确定。",
         "存在轮候查封时，案外人起诉依2025年解释第二条列首先查封、享有担保物权等优先受偿权的申请保全人或申请执行人为被告，其他已知轮候查封人为第三人。",
         "案外人请求不得执行并解除相关措施时，列明具体标的及全部已知查封、扣押、冻结裁定书案号；同时确权以被执行人为被告，给付请求是否合并按第四条、第五条核对。",
         "仅针对与原判决、裁定无关的实体权利争议；认为原裁判错误的依法走审判监督程序。不得用此模板替代执行行为异议复议。",
         "案外人异议被驳回或申请执行人所涉标的被裁定中止执行等前置条件、送达日起十五日期限须核实；起诉不等于已获准解除查封。"))
    recipient = filing_court(form, "填写作出所诉执行异议裁定的执行法院全称，按2025年解释第一条核对。")
    parties(form, [person("objectionActionPlaintiffs", "原告（注明案外人或申请执行人）"), company("objectionActionDefendants", "被告（注明执行程序地位）"), person("objectionActionThirdParties", "第三人（注明执行程序地位）", "王某", False)])
    litigation_agent(form)
    case_details(form)
    form.section("起诉方向与当事人列明依据", narrative("actionDirection", "起诉方向及主体",
        "明确案外人请求排除执行或申请执行人请求准许执行，列被执行人态度、轮候查封、优先受偿权，以及确权或给付请求对主体的影响。",
        "原告为案外人，请求排除执行；申请执行人列为被告，被执行人不反对且无对其确权请求，列为第三人。经查询暂无其他轮候查封人。"))
    form.section("执行异议裁定及送达", narrative("objectionDecision", "异议裁定与起诉期间",
        "写异议提出日期、裁定法院、案号、日期、主文、送达日及凭证、拟提交起诉状日期；说明法定前置条件。",
        "某市示例区人民法院（2026）某0101执异45号裁定驳回案外人异议，2026年12月1日送达，拟于2026年12月6日起诉。"))
    claims(form, "诉讼请求", "判决不得执行原告主张权利的编号为示例A001的设备，并解除相应查封措施，查封裁定案号详见标的清单", guidelines="案外人写不得执行特定标的及解除对应措施；申请执行人写准许执行；确权、给付、变价款返还按案件情况单列，不写相反方向的请求。")
    form.section("执行标的、措施与权利负担", narrative("objectAndMeasures", "标的与全部已知执行措施",
        "列具体标识、位置、权属、全部已知查封等裁定案号与法院、优先受偿权、轮候措施、是否拍卖交付及受让主体。",
        "示例A001设备位于某市仓库；被（2026）某0101执123号之一裁定查封，尚未处分；其他权利负担及查封查询情况见附件。"))
    form.section("事实、理由和权利依据", narrative("actionReasons", "实体权利及排除或准许执行理由",
        "按权利取得、对抗执行效力、查封和登记先后等展开，说明诉争事项与原裁判无关；针对具体财产权适用相应实体规则，不泛用所有权结论。",
        "原告主张设备由其购买并交付，仅交被执行人保管，提交合同、付款、交付及保管材料证明其权利足以排除执行。"))
    form.section("相关案件及处分变化", narrative("relatedProceedings", "关联诉讼及执行最新状态",
        "有确权诉讼、第三人撤销之诉、再审、继续执行担保、拍卖成交或执行结案时写明；无则写无。",
        "暂无已知确权诉讼或原裁判再审申请，执行标的尚未拍卖交付。"))
    supporting_evidence(form, "异议裁定及送达凭证、权属证据、查封查询材料", "证明异议前置、起诉期间、当事人范围和实体权利")
    form.optional_paragraph(narrative("objectionActionWitnesses", "证人信息",
        "有证人证言的，列明证人姓名、住所、联系方式和拟证明的事实；没有证人的可留空。",
        "王某，住所地某市示例区，联系方式另据真实材料填写，拟证明设备交付及保管经过。", False), "证人：{}")
    finish(form, recipient, "原告")


def enforcement_resumption():
    form = make_form("enforcement-resumption-application", "恢复执行申请书",
        "按终结本次执行后发现财产、中止事由消失或执行和解未履行等具体情形申请恢复原生效文书执行。",
        [law("第二百四十一条、第二百五十条、第二百六十五条、第二百六十七条、第二百六十八条"),
         source("最高人民法院关于严格规范终结本次执行程序的规定（试行）", TERMINATION_RULES, "第八条至第十条"),
         source("最高人民法院关于执行和解若干问题的规定（2020年修正）", EXECUTION_2020, "第九条至第十一条、第十三条至第十七条")],
        ("终结本次执行程序不等于终结执行；撤销执行依据、执行完毕、一般终结执行等情形不能仅凭发现财产直接套用终本恢复规则。",
         "终本后发现可供执行财产，依终本规定第九条申请恢复不受申请执行时效限制；该结论不能直接外推到执行和解不履行等其他恢复事由。",
         "执行和解不履行可申请恢复原生效法律文书或另诉履行和解协议；须核对二者衔接、履行期限、时效及已履行扣除，不按和解新增债务直接恢复执行。",
         "中止事由消失的须说明消失事实与证明；是否恢复以及采取何种措施由执行法院依法处理。"))
    recipient = filing_court(form, "填写原执行法院或依法承接执行的法院全称。")
    parties(form, [person("resumptionApplicants", "申请执行人"), company("resumptionRespondents", "被执行人")])
    litigation_agent(form)
    case_details(form)
    form.section("原执行依据及结案、中止情况", narrative("priorExecution", "原执行和程序状态",
        "写原生效文书、执行案号、结案或中止裁定文号、日期及准确类型，不把终本简称为终结执行。",
        "执行依据为（2026）某0101民初123号判决，执行案号为（2026）某0101执123号；法院于2026年10月20日裁定终结本次执行程序。"))
    claims(form, "申请事项", "请求恢复对原生效判决未履行义务的执行，并核查所附新财产线索", guidelines="仅列原执行依据中未履行部分，已履行、和解履行及已回款项均应核扣。")
    form.section("恢复事由及证明", narrative("resumptionGrounds", "恢复执行的具体事由",
        "选择并写清：终本后发现财产／中止情形消失／和解未履行及相应法定事实。写发现或消失日期和证据，不混用各情形的时效规则。",
        "终本后于2026年12月1日发现被执行人新登记车辆，车辆及登记查询材料见附件，现申请核实并恢复执行。"))
    form.section("已执行与尚欠明细", narrative("resumptionBalance", "履行抵扣和剩余义务",
        "按执行回款、自行履行、和解履行等逐笔扣除，注明剩余本金、利息口径及非金钱义务。",
        "原本金15000元，已执行3000元，暂无其他履行；剩余本金12000元，利息和费用按附表另计。"))
    form.section("新财产线索或中止消失材料", narrative("newAssetsOrFacts", "财产和事由线索",
        "终本恢复填财产名称、位置、登记及处置条件；其他事由填中止消失或和解到期不履行证据。",
        "某车辆登记于被执行人名下，号牌、登记时间和停放位置列于随附财产线索表。"))
    form.section("期间与关联程序说明", narrative("resumptionTimeAndProceedings", "期间及另诉情况",
        "终本恢复明确依据第九条；和解恢复写履行期末日、中止中断事实及是否已另诉；其他事由据实说明。",
        "本次系终本后发现财产，依据终本规定第九条提出；无执行和解另诉。"))
    supporting_evidence(form, "终本裁定、新财产登记材料、执行回款记录", "证明原程序状态、可供执行财产及剩余债务")
    finish(form, recipient, "申请执行人")


def evidence_preservation():
    form = make_form("evidence-preservation-application", "证据保全申请书",
        "在诉讼中或紧急诉前申请保存可能灭失、以后难以取得的特定证据，说明措施、线索和担保。",
        [law("第八十四条、第一百零三条、第一百零四条"),
         source("最高人民法院关于民事诉讼证据的若干规定（2019年修正）", EVIDENCE_RULES, "第二十三条至第二十九条")],
        ("诉讼中的申请应在举证期限届满前提出；诉前须说明紧急性，并核对证据所在地、被申请人住所地或案件管辖法院。仲裁中的证据保全转交另按适用规定办理。",
         "申请须指向具体证据及灭失、以后难以取得的风险；不能仅把无法自行调取证据写作保全理由，调查取证申请另用相应模板。",
         "查封扣押等限制使用、流通或者可能造成持有人损失时，担保方式、数额由法院综合确定，不能固定按争议金额30%或100%套算。",
         "诉前保全后的起诉或申请仲裁等程序依民事诉讼法第八十四条第三款参照保全规定，并核对具体专门规则。"))
    recipient = filing_court(form)
    parties(form, [person("preservationApplicants", "申请人"), company("preservationRespondents", "被申请人")])
    litigation_agent(form)
    case_details(form, "relatedCaseNumber", "关联诉讼案号", False)
    form.section("申请阶段与管辖", narrative("preservationStage", "阶段及法院管辖",
        "写诉讼中或起诉、申请仲裁前；诉中写举证届满日，诉前写管辖连接点及拟提起的争议。",
        "诉讼中，举证期限届满日为2026年12月20日；本次向受理本案的法院申请。"))
    form.section("请求保全的证据和措施", narrative("evidenceAndMeasures", "证据基本情况及具体保全措施",
        "逐项列名称、内容、载体、数量、位置、持有人、保存期限及可执行定位线索；选择录制、复制、勘验、查封等必要且影响较小的措施。",
        "请求复制并封存某仓库2026年11月10日指定时段的监控原始文件及系统时间信息，原存储设备由示例仓储公司持有。"))
    form.section("待证事实及关联", narrative("factsToPreserve", "证明对象",
        "说明证据拟证明何项争议事实、重要性以及对应请求。", "拟证明涉案设备于争议日期交付的具体状况，与交付是否完成有关。"))
    form.section("灭失风险与紧急事实", narrative("lossRisk", "灭失或难以取得的风险",
        "说明风险发生时间、自动覆盖或拟销毁等具体事实；诉前需说明为何来不及通过通常诉讼程序取得。",
        "持有人说明录像按固定周期覆盖，争议片段即将覆盖，已向其询问保存状况并保留回复。"))
    form.section("担保、损害及措施影响", narrative("preservationSecurity", "担保和持有人影响",
        "说明拟采取措施对使用流通的影响、可能损失、可供担保方案及证明；应担保与否由法院依法确定。",
        "申请优先采用现场复制和记录校验值方式，减少对系统使用影响；可按法院要求提交相应担保。"))
    form.section("诉前后续程序安排", narrative("followupProceedings", "拟起诉或申请仲裁安排",
        "仅诉前填写拟争议、受理机关、准备情况；采取措施后依法及时起诉或申请仲裁并提交凭证。",
        "拟就交付争议向有管辖权法院起诉，采取保全后依法提交起诉及受理材料。", False))
    supporting_evidence(form, "监控保存说明、当事人沟通材料", "证明证据位置、待证事项及即将灭失风险")
    finish(form, recipient)


def conduct_preservation():
    form = make_form("conduct-preservation-application", "行为保全申请书",
        "申请责令作出或禁止特定行为，列明紧急损害、请求范围、持续期限、比例影响及担保。",
        [law("第一百零三条至第一百零五条、第一百零八条"), interpretation("第一百五十二条"),
         source("最高人民法院关于审查知识产权纠纷行为保全案件适用法律若干问题的规定", IP_CONDUCT_RULES, "第三条至第七条、第十一条至第十三条、第十六条、第十九条")],
        ("普通民事行为保全与知识产权、人格权禁令、人身安全保护令等专门程序须区分。本模板为一般民事行为保全，涉及专门程序时逐项适用其特别规定。",
         "诉前保全须具备紧急及难以弥补损害等条件并提供担保；诉中是否担保依法由法院决定。知识产权行为保全另按专门规定第十一条提供担保。",
         "提出申请不等于已获禁令，不将预期实体判决作为既定结果。请求行为、对象、范围、期限应当明确可执行。",
         "知识产权来源仅适用于知识产权与竞争纠纷，不把其中专门标准宣称为所有案件的法定条件；诉前采取措施后三十日内应依法起诉或申请仲裁。"))
    recipient = filing_court(form)
    parties(form, [person("conductApplicants", "申请人"), company("conductRespondents", "被申请人")])
    litigation_agent(form)
    case_details(form, "relatedCaseNumber", "关联案件案号", False)
    form.section("申请阶段、争议及管辖", narrative("conductStageAndVenue", "程序阶段及管辖依据",
        "写诉中或诉前、争议类型、受理情况与管辖连接点；仲裁中或知识产权案件核对专门转交和管辖规则。",
        "诉讼中，双方就设备保管合同发生争议，向受理合同纠纷的法院提出本次申请。"))
    form.section("申请采取的行为措施", narrative("requestedConduct", "请求行为、对象和期限",
        "逐项写责令作出或禁止的具体行为、财产或信息标识、地域和主体范围、起止时间或终止条件。",
        "请求责令被申请人在法院确定期间内停止拆卸并保持编号为示例A001的特定设备现状，具体范围及持续期限以所附清单为限。"))
    form.section("权利基础与事实依据", narrative("conductRightsAndFacts", "权利基础和争议事实",
        "写请求保护的民事权益、关系及证据；知识产权案件写权利效力和许可主体资格。", "申请人依保管合同主张返还特定设备，合同与设备清单能够识别标的。"))
    form.section("紧急性、损害和必要性", narrative("conductUrgency", "损害与紧急事由",
        "写发生中的行为、时间证据、不采取措施造成的难以执行或其他损害，诉前写难以弥补及不能等待的理由。",
        "被申请人已通知近期拆卸设备，可能导致特定设备不能按现状返还；拆卸安排及无法恢复的风险见附件。"))
    form.section("请求范围与各方影响", narrative("conductProportionality", "措施范围与影响",
        "说明措施与请求的关系、可替代方案、双方损失及公共利益影响；仅保留必要范围。",
        "申请仅涉及争议设备，不影响其他设备运转；已比较临时移交与保持现状方案。"))
    form.section("担保方案", narrative("conductSecurity", "担保方式、范围和材料",
        "写拟供担保财产、资信或保函及金额依据；诉前和知识产权依法提供，其他诉中案件无须担保的主张须说明依据。",
        "拟按法院确定的方式及数额提供担保，可能造成的合理损失测算与财产资料见附件。"))
    form.section("诉前后续起诉或仲裁安排", narrative("conductFollowup", "后续程序安排",
        "仅诉前填写；写拟起诉或申请仲裁的事项与机关，并依法跟进采取措施后的三十日期限。",
        "拟依法提起民事诉讼，并在法院采取措施后三十日内提交相应起诉材料。", False))
    supporting_evidence(form, "保管合同、拆卸通知、设备状态材料", "证明权利基础、紧急风险及拟采取措施范围")
    finish(form, recipient)


def preservation_guarantee():
    form = make_form("preservation-guarantee", "担保书（财产保全用）",
        "为财产保全申请提供财产担保或第三人保证，明确担保方式、范围、财产价值和责任。",
        [law("第一百零三条、第一百零四条、第一百零八条"), interpretation("第一百五十二条、第一百六十四条"),
         source("最高人民法院关于人民法院办理财产保全案件若干问题的规定（2020年修正）", EXECUTION_2020, "第五条至第九条")],
        ("本书用于申请保全人为可能的错误保全损害提供担保，不是民事借款保证合同、被保全人解除保全反担保或暂缓执行担保。",
         "申请人或第三人提供财产担保与第三人提供保证的方式须明确；担保范围、承担条件、金额、期间据真实承诺及法院要求填写，不预填无限连带责任或直接强制执行承诺。",
         "保险人保全责任险、金融机构独立保函应采用其正式出具的文件并核对第七条、第八条，本通用模板不代为出具保函。",
         "不能把诉中财产保全担保上限、诉前财产保全担保标准或行为、证据保全标准混同；担保财产权属、处分权限与公司决议等证明按实际主体依法提交。"))
    recipient = filing_court(form, "填写接受本次财产保全担保的法院全称。")
    parties(form, [person("securityProviders", "担保人"), person("securedApplicants", "申请保全人", "王某"), company("preservedRespondents", "被保全人")])
    case_details(form, "preservationCaseNumber", "保全或关联案件案号", False)
    form.section("保全事项与担保方式", narrative("guaranteeMode", "所担保的申请及方式",
        "写申请保全人、申请日期、争议标的、请求保全金额及担保方式；第三人保证需明确保证方式，财产担保需明确财产。",
        "为王某申请的财产保全提供自有存款财产担保，担保对应错误保全可能造成的损失。"))
    form.paragraph("本次承诺担保金额：人民币 " + form.use(amount("guaranteeAmount", "担保金额（元）", "填写实际承诺并据法院要求核对的金额，不自动按保全金额推算。", "10000.00")) + " 元（大写：{{cnAmount guaranteeAmount}}）。")
    form.section("担保范围和责任承担", narrative("guaranteeLiability", "具体责任条款",
        "明确担保范围、金额限额、承担责任的条件及方式、期限；由担保人据真实意思表示填写，不把保全债权本身当然作为赔偿责任。",
        "本人以所列担保财产，在人民币10000元范围内，为申请人因申请财产保全错误依法应赔偿的损失提供担保，具体责任依本担保书及法院依法审查确定的范围承担。"))
    form.section("担保期间及衔接", narrative("guaranteePeriod", "担保期间或责任持续约定",
        "据实际担保方式、正式文件及法院要求填写起止或终止条件；不能用解除保全当然替代全部责任终止。",
        "担保期限及责任持续安排依法院审查的担保文件明确记载；不因保全措施解除而当然免除已发生的担保责任。"))
    form.section("担保财产及价值", narrative("guaranteeAssets", "担保财产和权属证明",
        "财产担保填财产名称、位置或账户、权利人、价值依据、已有负担、可处分情况；第三人保证不适用时留空。",
        "本人名下存款10000元，账户及存款证明另附，无已知质押冻结；愿依法办理必要控制手续。", False))
    form.section("资格、权限和资信材料", narrative("guaranteeAuthority", "担保资格与权限",
        "法人或非法人组织写章程、决议、授权及资信；自然人写身份与处分权证明，第三人共有财产写相应同意。",
        "本人具备相应民事行为能力并对所提供财产享有处分权，身份及权属证明随附。"))
    form.section("送达和联系", narrative("guaranteeService", "担保人送达信息", "填写担保人送达地址、联系人和联系方式。", "担保人的送达地址及联系方式见随附确认材料。"))
    finish(form, recipient, "担保人", annex="担保人身份证明、权属与价值证明、处分权限或决议授权材料、资信材料等。")


def civil_retrial():
    form = make_form("civil-retrial-application", "民事再审申请书",
        "针对已生效民事判决、裁定或调解书，分列再审请求、法定事由、事实证据、期限及既往救济。",
        [law("第二百一十条至第二百一十四条、第二百一十六条、第二百二十条"),
         interpretation("第三百七十五条至第三百八十二条"),
         court_sample("最高人民法院诉讼文书样式：民事再审申请书（申请再审用）", 613)],
        ("仅为民事再审申请；行政再审、刑事申诉和案外人特殊救济须另核对，不直接套用本模板期限或事由。",
         "通常向上一级法院申请；一方人数众多或双方均为公民的案件可依法向原审法院申请，具体按民事诉讼法第二百一十条及解释第三百七十七条核对。",
         "判决、裁定通常在生效后六个月内申请；第二百一十一条第一、三、十二、十三项为知道或应当知道之日起六个月。调解书按解释第三百八十二条核对六个月期限。",
         "生效调解书以违反自愿原则或内容违法的法定事由申请，不机械套用判决、裁定的全部再审事由。",
         "解除婚姻关系的生效判决或调解书不得申请再审；特别程序等非讼案件、重复申请、再审裁判后的救济分别按现行规定分流。",
         "申请再审本身不停止执行，既有再审或检察监督情况必须据实列明。"))
    recipient = filing_court(form, "按再审级别管辖及法定选择情形填写法院，不自动沿用原审法院。")
    parties(form, [person("retrialApplicants", "再审申请人（注明一、二审地位）"), company("retrialRespondents", "被申请人（注明一、二审地位）"), person("otherOriginalParties", "原审其他当事人（注明诉讼地位）", "王某", False)])
    litigation_agent(form)
    form.section("原审及申请再审对象", narrative("challengedJudgments", "原审文书与生效情况",
        "按一审、二审分列法院、类型、案号、日期、主文、送达和生效日期，明确此次请求再审的生效文书。",
        "一审为某市示例区人民法院（2026）某0101民初123号判决，二审为某市中级人民法院（2026）某01民终456号判决；拟对二审生效判决申请再审，送达和生效材料随附。"))
    claims(form, "再审请求", "依法再审并撤销原生效判决中关于争议债务的相应判项，改判支持申请人具体请求", guidelines="写明确切文书及判项、所求改判内容和范围，勿仅笼统请求纠错；不超出原争议范围随意新增实体请求。")
    grounds = list_field("retrialGrounds", "法定再审事由及事实", "逐项对应现行民事诉讼法条款，分别陈述事实、证据及对结果的影响。", [
        text("article", "法定事由条项", "判决裁定填第二百一十一条具体项；调解书填第二百一十二条具体情形。", "中华人民共和国民事诉讼法第二百一十一条第六项"),
        narrative("facts", "具体事实和理由", "说明错误如何成立，不能只列抽象法条。", "申请人主张原审适用法律错误，拟具体说明争议规范、对应事实及其影响。"),
        narrative("evidence", "证据与裁判影响", "列材料名称、原审位置或新发现情况以及证明力。", "原审卷宗中的合同与付款凭证，结合具体规范论证对相应判项的影响。"),
    ])
    item_heading(form, "事实、理由与法定事由", grounds, "{{@index}}. {{article}}\n事实和理由：{{facts}}\n证据与影响：{{evidence}}")
    form.section("申请期间与管辖", narrative("retrialTimeAndVenue", "六个月期间及法院选择依据",
        "写生效日、申请日；依特别知悉起算时写具体法定事由、知悉或应知日期及证据；说明本次法院管辖。",
        "二审判决生效时间、送达凭证和申请日期见附件，本次向作出生效判决法院的上一级法院申请，并按生效后六个月核对。"))
    form.section("既往救济、关联程序及执行", narrative("retrialHistory", "既往再审和检察监督情况",
        "据实写有无曾申请再审、驳回、再审裁判、检察建议或抗诉申请及决定；说明执行和关联救济现状。",
        "此前未提出再审或检察监督申请；原生效文书目前执行情况另附。"))
    supporting_evidence(form, "一、二审裁判、送达证明、卷宗关键证据", "证明再审对象、期限、法定事由及具体事实")
    finish(form, recipient, "再审申请人", annex="再审申请书副本（按被申请人及原审其他当事人人数）、主体及代理证明、一二审文书、关键证据与期间证明。")


def build():
    enforcement_application()
    enforcement_objection()
    enforcement_objection_complaint()
    enforcement_resumption()
    evidence_preservation()
    conduct_preservation()
    preservation_guarantee()
    civil_retrial()


if __name__ == "__main__":
    build()

