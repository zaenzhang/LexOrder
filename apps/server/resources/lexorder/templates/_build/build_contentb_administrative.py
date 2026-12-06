"""Generate only the four LW-CONTENT-B administrative template pairs."""

from build_templates import (
    Form, amount, attachments, closing, item_heading, list_field,
    narrative, parties, party_field, source, text,
)


ADMIN_LAW = "https://ipc.court.gov.cn/zh-cn/news/view-396.html"
ADMIN_INTERPRETATION = "https://ipc.court.gov.cn/zh-cn/news/view-397.html"
ADMIN_TIME_LIMITS = "https://www.court.gov.cn/zixun/xiangqing/498801.html"
RECONSIDERATION_LAW = "https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/fgs/art/2023/art_70518816df484be18f6b38fa295750bb.html"
RECONSIDERATION_REGULATION = "https://xzfg.moj.gov.cn/front/law/detail?LawID=1817"
RECONSIDERATION_GUIDE = "https://xzfy.moj.gov.cn/c/2024-04-29/502305.shtml"
RECONSIDERATION_FORMS = "https://xzfy.moj.gov.cn/c/2025-08-15/515511.shtml"
RECONSIDERATION_FORMS_TEXT = "https://www.zgwg.gov.cn/contents/36443/727704.html"

COMMON_NOTES = [
    "本模板按中国内地现行程序法及官方样式的必要要素重新编排，为草稿，不是官方表格的逐字逐页复刻；提交格式以受理机关的现行要求为准。",
    "全部字段示例均为虚构，不作为案件预填值。案情、请求、证据及期间事实由实际材料填写。",
    "行政机关、复议机关、受诉法院和各阶段当事人分别填写；不以原案件的法院、案号或民事诉讼地位推定本次地位。",
    "AI 撰写或改写文书时沿用既有草稿生成流程的隐式标识；空白模板不预设虚构的生成内容编号。",
]


def admin_source(article):
    return source("中华人民共和国行政诉讼法（2017年修正）", ADMIN_LAW, article)


def interpretation_source(article):
    return source("最高人民法院关于适用《中华人民共和国行政诉讼法》的解释", ADMIN_INTERPRETATION, article)


def reconsideration_source(article):
    return source("中华人民共和国行政复议法（2023年修订，2024年1月1日起施行）", RECONSIDERATION_LAW, article)


def court_sample(title, number):
    return source(title, f"https://www.court.gov.cn/susongyangshi/xiangqing/{number}.html")


def person_group(key, role, *, required=True):
    group = party_field(
        key, role, "张某",
        "女，1990年3月生，住某市示例区某路；身份及联系方式另附已核对的材料。",
        required=required,
    )
    group["description"] = "按本次程序地位逐一填写，可增加自然人、法人或其他组织；上诉时注明原审地位。"
    group["fields"][1]["description"] += "需要记载有效身份证件号码或统一社会信用代码的，按材料填写；不得以示例替代。"
    return group


def authority_group(key, role, *, required=True):
    return list_field(key, role, "逐一填写本次程序中的机关或者依法被授权组织，不自动沿用民事案件当事人。", [
        text("name", "机关或组织名称", "填写法定全称；委托、共同作出、撤销或职权变更等情形应依法律确定主体。", "某市示例区某行政局"),
        narrative("details", "主体基本信息及本次地位", "填写住所、法定代表人或负责人、职务、联系方式和作出行政行为的身份；诉讼中有共同被告的，区分原行政行为机关和复议机关。",
                  "住所地某市示例区某街；负责人李某，局长，联系方式已核对；系作出原行政行为的机关。"),
    ], required=required)


def agent_section(form, *, reconsideration=False):
    role = "行政复议代理人" if reconsideration else "诉讼代理人"
    form.optional_paragraph(narrative(
        "administrativeAgents", role, "按人填写姓名、工作单位、身份、联系方式及授权事项；法定代理人与委托代理人分别注明。"
        + ("委托代理人限一至二名，授权委托书记载事项、权限和期限。" if reconsideration else "委托代理人限一至二名。"),
        "赵某，示例律师事务所律师；代理事项、权限及期限见随附授权委托书。", False,
    ), role + "：{}")


def requests(form, key, heading, example):
    item_heading(form, heading, list_field(key, heading, "逐项写明请求对象、具体处置及范围；有主次或备位关系的应说明，不将互斥请求并列为必然结果。", [
        narrative("text", "请求内容", "填写明确的撤销、变更、确认、履行、赔偿等请求及所针对的行为或裁判项。", example),
        amount("amount", "人民币金额（元）", "仅可独立列明的人民币给付请求填金额；非金钱请求留空，其他币种直接在请求正文说明。", "1200.00", False),
    ]), "{{@index}}. {{text}}", include_amount=True)


def evidence_section(form, *, required=False):
    item_heading(form, "证据及来源", list_field("administrativeEvidence", "证据清单", "逐项记载名称、来源、证明目的及对应材料位置；由被告举证的事项不转为原告当然承担。", [
        text("name", "证据名称", "填写可识别的证据或卷宗材料名称。", "行政决定书及送达凭证"),
        text("source", "证据来源", "填写制作、保管或取得主体，区分原件、复印件、电子件。", "示例区某行政局制作，申请人保存的纸质副本"),
        narrative("purpose", "证明目的", "填写对应待证事实，必要时列明页码。", "证明争议行政行为的内容、实施主体及送达时间。"),
    ], required=required), "{{@index}}. {{name}}。来源：{{source}}。证明目的：{{purpose}}。")
    form.optional_paragraph(narrative("administrativeWitnesses", "证人信息", "有证人的，写明姓名、住所、联系方式与拟证明的事实。", "王某，住所地某市示例区，拟证明现场告知的经过，联系方式另附。", False), "证人：{}")


def challenged_act(form):
    form.section("争议行政行为", narrative(
        "challengedAdministrativeAct", "争议行政行为或不履职事项",
        "写明作出或应当履职的主体、行为名称、文号、作出日期和内容；无书面文号或不履职的，据实描述行为、法定职责和具体请求。",
        "某市示例区某行政局于2026年11月10日作出示行处字〔2026〕10号行政处罚决定。",
    ))


def administrative_complaint():
    form = Form("administrative-complaint", "行政起诉状", "提出行政诉讼请求，说明被诉行为、利害关系、复议前置及起诉期间事实。", [
        admin_source("第二十五条、第二十六条、第三十一条、第三十八条、第四十四条至第五十条、第五十三条"),
        interpretation_source("第五十四条、第六十四条、第六十五条、第六十八条、第一百四十六条"),
        source("最高人民法院关于适用行政诉讼起诉期限若干问题的解释", ADMIN_TIME_LIMITS, "第二条至第七条、第十一条"),
        reconsideration_source("第二十三条、第二十九条、第三十四条"),
        source("中华人民共和国行政复议法实施条例（2026年修订）", RECONSIDERATION_REGULATION, "第三十条、第三十一条、第七十七条"),
        court_sample("最高人民法院诉讼文书样式：行政起诉状", 752),
    ], notes=[*COMMON_NOTES,
        "起诉前核对行政复议前置及复议、诉讼的衔接；不能仅依据行政诉讼法第四十七条的两个月表述跳过现行行政复议法第二十三条的前置要求。",
        "2026年7月1日起施行的行政复议法实施条例第三十条区分未履职与明确答复不予受理、明示拒绝履行、不完全履行；后三类不属于行政复议法第二十三条第一款第三项的未履职前置情形，但仍须核对其他前置依据。政府信息不予公开按条例第三十一条核对。",
        "经复议维持的案件按行政诉讼法第二十六条核对共同被告；变更、逾期未作复议决定等情形分别确定被告。",
        "2026年5月1日起适用的起诉期限解释明确行为内容和实施主体的知悉事实；未告知、告知错误、扣除或延长及最长期间须逐案核对，不自动认定未超期。",
        "一般起诉、复议后起诉和特殊法定期间应分别选择既有期限规则；本模板只记载事实，不自行计算日期。",
    ])
    form.title("行政起诉状")
    parties(form, [person_group("administrativePlaintiffs", "原告"), authority_group("administrativeDefendants", "被告"), person_group("administrativeThirdParties", "第三人", required=False)])
    agent_section(form)
    challenged_act(form)
    requests(form, "administrativeClaims", "诉讼请求", "撤销被告作出的示行处字〔2026〕10号行政处罚决定。")
    form.section("事实和理由", narrative("administrativeFacts", "事实和理由", "按时间说明争议形成、行政程序、被诉行为对权益的影响，以及事实、程序或法律适用方面的具体争议。", "原告提交材料后收到所涉决定；对决定认定的事实和适用依据存在异议，具体以随附材料和逐项理由说明为准。"))
    form.section("利害关系与管辖", narrative("standingAndJurisdiction", "原告资格与管辖事实", "说明原告与被诉行为的利害关系及受诉法院的级别、地域或集中管辖依据。", "原告是所涉决定载明的相对人；被告所在地、受诉法院级别和集中管辖安排以已核对的现行规则为依据。"))
    form.section("复议及其他程序情况", narrative("priorReviewProceedings", "复议前置及既往处理", "说明是否依法应先复议、是否已经复议或诉讼受理；有复议的列明机关、案号、申请日、决定及送达或届满日，并据此确定被告。", "已核对本案是否属于法定复议前置；本示例未经过行政复议，具体程序选择及理由另据实际案情填写。"))
    form.section("起诉期间事实", narrative("filingPeriodFacts", "知悉、送达与期间事实", "分别写明行政行为作出日、知道或应当知道行为内容及实施主体之日及证明、期限告知情况；经复议的列明决定送达日或复议期限届满日。主张扣除、延长或特殊期限的列事实、依据与材料。", "2026年11月12日收到决定书并知悉其内容及实施主体，送达凭证附后；期限告知和是否存在特殊情形据实核对。"))
    form.section("履职申请及答复", narrative("dutyApplicationFacts", "不履职案件的先行申请", "不履职争议填写法定职责、先行申请内容、行政机关收到时间、履行期限及答复情况；依法无须申请或不能提供凭证的说明依据和理由。", "曾书面请求履行特定职责，签收回执及后续答复附后。", False))
    form.section("规范性文件一并审查", narrative("incidentalNormReview", "一并审查请求及理由", "提出该项请求时填写文件名称、文号、制定机关、被援引条款及违法理由；不把规章纳入行政诉讼法第五十三条的附带审查对象，并核对提出阶段。", "请求一并审查被诉行为依据的某规范性文件具体条款，文件全文与争议条款说明附后。", False))
    form.section("赔偿、补偿及相关请求说明", narrative("administrativeLosses", "损害及金额依据", "提出金钱请求时列具体项目、金额、计算口径、因果关系和证明材料；实体依据另按案件核对。", "相关损失项目、计算明细与因果关系证据另列附件。", False))
    evidence_section(form)
    court = form.use(text("administrativeCourt", "受诉法院", "填写本次行政诉讼有管辖权的法院全称，不自动沿用原案件法院。", "某市示例区人民法院"))
    closing(form, "原告", "张某", court)
    attachments(form, "按被告人数提交的起诉状副本、主体身份证明、被诉行为及利害关系材料、送达凭证、授权委托材料和证据清单。")
    return form


def administrative_defense():
    form = Form("administrative-defense", "行政答辩状", "行政诉讼被告或被上诉人逐项回应请求，并列明行政行为证据与规范依据。", [
        admin_source("第二十六条、第三十一条、第三十四条至第三十八条、第六十七条、第八十七条"),
        interpretation_source("第一百零七条、第一百零八条、第一百三十五条"),
        court_sample("最高人民法院诉讼文书样式：行政诉讼答辩状", 753),
    ], notes=[*COMMON_NOTES,
        "一审被告收到起诉状副本后，按行政诉讼法第六十七条在十五日内提交答辩及行政行为证据、规范性文件；二审答辩另按司法解释第一百零八条及通知核对。",
        "提出程序抗辩不免除依法及时提交行政行为证据和依据的义务；依法申请延期或补充证据时说明法定事由及是否获准，不默认可以诉后补证。",
        "复议维持原行政行为时，原机关与复议机关对原行政行为是否合法共同举证，可由其中一个机关提交；复议机关还须证明复议决定的合法性。分别列明两类审查对象及材料，不据此免除共同举证责任。",
    ])
    form.title("行政答辩状")
    parties(form, [
        party_field("administrativeDefenders", "答辩人", "某市示例区某行政局",
                    "住所地某市示例区某街，负责人李某，局长；本示例系一审被告，其他答辩身份据实填写。"),
        person_group("administrativeOpposingParties", "原告或上诉人"),
        person_group("otherAdministrativeParticipants", "其他当事人", required=False),
    ])
    agent_section(form)
    stage = form.use(text("defenseStage", "答辩阶段及身份", "注明一审被告或二审被上诉人；其他身份据实列明。", "一审被告"))
    case = form.use(text("administrativeCaseNumber", "本次诉讼案号", "填写本次审理法院的行政案件完整案号，不能以行政决定文号替代。", "（2026）某0101行初10号"))
    form.paragraph(f"答辩人就{case}一案，以{stage}身份提出以下答辩意见。")
    challenged_act(form)
    form.section("收件与提交情况", narrative("defenseServiceFacts", "起诉状或上诉状副本收件情况", "列明收到何种文书、法定送达日、送达凭证及答辩、证据提交安排；延期举证另说明申请、理由和法院处理。", "2026年11月16日收到起诉状副本及应诉通知，送达凭证和提交材料清单附后。"))
    form.section("答辩请求", narrative("administrativeDefenseRequests", "答辩请求", "区别驳回起诉、驳回诉讼请求和二审驳回上诉等处理，写明具体请求及适用理由。", "请求依法驳回原告关于撤销所涉决定的诉讼请求，具体理由如下。"))
    item_heading(form, "逐项答辩", list_field("administrativeResponses", "逐项答辩事项", "对应对方各项请求填写，不以概括否认替代证据和理由。", [
        text("claim", "对应请求", "标明起诉状或上诉状中的请求序号和内容。", "第一项撤销决定请求"),
        narrative("position", "答辩意见与理由", "说明认定事实、程序、职权或适用规范方面的答辩立场。", "对方关于主要事实不清的主张与提交的行政卷宗记录不符，具体逐项说明。"),
        text("evidenceReference", "对应证据或依据", "写明证据目录编号、文件名称、页码和具体条款。", "证据目录第1至3项及所依据规范的对应条款"),
    ]), "{{@index}}. 对{{claim}}：{{position}}。对应材料：{{evidenceReference}}。")
    form.section("职权、事实与行政程序", narrative("administrativeDefenseFacts", "作出行政行为的事实与程序", "行政机关答辩时说明法定职权、事实调查、告知、听证或陈述申辩、决定和送达等相关程序，并对应证据；其他被上诉人说明其对这些事项的意见，不据此转移举证责任。", "答辩人的职权依据、调查记录、告知及意见处理、决定和送达过程按卷宗顺序列明。"))
    item_heading(form, "适用依据", list_field("administrativeLegalBases", "作出行政行为的规范依据", "行政机关依法提交所依据的规范性文件，分别列法律、法规、规章等适用版本、条款及事项；其他被上诉人可列本方依据。", [
        text("title", "依据全称", "填写正式全称和文号（如有）。", "与所涉行政行为对应的现行法律或规范文件全称"),
        text("article", "适用条款与版本", "填写条、款、项及行为作出时适用的版本。", "对应条、款、项及施行日期，待按实际事项填写"),
        narrative("application", "适用说明", "说明规范对应何项职权、事实认定或程序要求，并附依法应提交的规范性文件。", "该规范对应本案行政职权及具体处理标准，相关文本随附。"),
    ], required=False), "{{@index}}. {{title}}，{{article}}。适用说明：{{application}}。")
    form.section("程序抗辩及复议说明", narrative("administrativeProceduralDefense", "程序问题或复议机关意见", "如有受案范围、原告资格、期间、管辖或复议程序问题，分别写明事实及依据。复议维持时列明两机关就原行政行为共同举证的材料及实际提交机关，并另列复议机关证明复议决定合法性的材料。", "有关程序问题与复议处理意见按各自依据及事实列明。", False))
    form.section("证据形成和补充情况", narrative("administrativeEvidenceTiming", "证据形成时间及延期、补充情况", "区分作出行政行为前已收集证据与后续材料；延期或补充提交时说明法定事由及法院处理，不能把诉讼中自行收集材料视为原有行政证据。", "本次行政卷宗材料形成时间见证据目录；需要延期或补充的事项另依法说明。", False))
    evidence_section(form)
    court = form.use(text("administrativeDefenseCourt", "审理法院", "填写本次一审或二审的审理法院全称。", "某市示例区人民法院"))
    closing(form, "答辩人", "某市示例区某行政局", court)
    attachments(form, "答辩状副本、主体及负责人证明、授权委托材料、行政卷宗证据目录与材料、作出行政行为所依据的规范性文件。")
    return form


def administrative_appeal():
    form = Form("administrative-appeal", "行政上诉状", "就可上诉的一审行政判决或裁定列明上诉请求、理由、送达事实及原审处理。", [
        admin_source("第二十九条、第三十一条、第八十五条、第八十七条、第八十九条"),
        interpretation_source("第一百零七条、第一百零八条"),
        court_sample("最高人民法院诉讼文书样式：上诉状（行政案件）", 754),
    ], notes=[*COMMON_NOTES,
        "分别核对可上诉性和本人法定送达日：一审判决上诉一般十五日，一审裁定一般十日；判决作出日、网页公开日不能替代送达日。",
        "各方均上诉时分别列为上诉人；其他当事人按司法解释第一百零七条确定本次地位，不能把原告、被告一律改名为上诉人、被上诉人。",
        "受理上诉法院、原审法院、原审案号使用独立字段；原审裁判和被诉行政行为分别记载，二审请求须对应原审处理范围。",
        "本模板用于一审裁判的普通上诉，不用于已生效裁判的再审申请或对行政机关的行政复议申请。",
    ])
    form.title("行政上诉状")
    parties(form, [person_group("administrativeAppellants", "上诉人"), person_group("administrativeAppellees", "被上诉人", required=False), person_group("administrativeOriginalParticipants", "原审其他当事人", required=False)])
    agent_section(form)
    original_court = form.use(text("administrativeOriginalCourt", "原审法院", "填写被上诉裁判的作出法院全称。", "某市示例区人民法院"))
    original_case = form.use(text("administrativeOriginalCaseNumber", "原审案号", "填写被上诉裁判的完整案号，不填行政决定文号。", "（2026）某0101行初10号"))
    kind = form.use(text("administrativeDecisionKind", "原审裁判种类", "填写行政判决或行政裁定，并核对是否依法可上诉。", "行政判决"))
    decision_date = form.use(text("administrativeDecisionDate", "原审裁判作出日期", "填写裁判正文载明的作出日期；上诉期间另以法定送达事实核对。", "2026年11月12日"))
    form.paragraph(f"上诉人不服{original_court}于{decision_date}作出的{original_case}{kind}，提出上诉。")
    form.section("原审处理及争议范围", narrative("administrativeAppealedDisposition", "原审裁判项与被诉行政行为", "列明原审主文中不服的项目、原审诉讼请求、被诉行政行为及本次上诉范围。", "原审驳回了上诉人要求撤销所涉行政决定的请求，本次上诉针对该裁判项及相应被诉行政行为。"))
    requests(form, "administrativeAppealClaims", "上诉请求", "撤销原审判决相关项，并依法改判；具体处理请求按原审主文及上诉理由写明。")
    form.section("上诉理由", narrative("administrativeAppealReasons", "事实、法律及程序理由", "围绕争议裁判项及被诉行政行为分别说明事实认定、证据评价、适用依据或程序方面的错误，附对应材料。", "原审对关键送达材料的认定与卷宗记载存在差异，相关证据位置及其对裁判结果的影响逐项说明。"))
    form.section("裁判送达与上诉期间", narrative("administrativeAppealPeriodFacts", "送达日及上诉期间事实", "写明本上诉人收到判决或裁定的日期、送达方式及凭证，分别核对十五日或十日期间；特殊情况依实际材料说明。", "上诉人于2026年11月16日收到一审行政判决书，送达凭证附后，按判决上诉期间核对递交日期。"))
    form.section("新增材料说明", narrative("administrativeAppealNewMaterials", "二审新增证据或说明", "如提交新材料，列明形成、取得时间及未在原审提交的原因；不自行认定已被法院采纳。", "拟提交材料的来源、形成日期及取得过程另附说明。", False))
    evidence_section(form)
    court = form.use(text("administrativeAppealCourt", "受理上诉法院", "填写有权受理上诉的上一级人民法院全称，不自动取案件原审法院。", "某市中级人民法院"))
    closing(form, "上诉人", "张某", court)
    attachments(form, "按其他当事人或诉讼代表人人数提交的上诉状副本、原审裁判及送达凭证、主体与代理材料、拟提交的新材料。")
    return form


def administrative_reconsideration_application():
    form = Form("administrative-reconsideration-application", "行政复议申请书", "对单一行政行为提出行政复议申请，说明请求、利害关系、期限、管辖及相关证据。", [
        reconsideration_source("第十一条至第十七条、第十九条至第三十条、第四十二条、第四十四条、第九十条"),
        source("中华人民共和国行政复议法实施条例（2026年修订）", RECONSIDERATION_REGULATION, "第十七条、第二十条至第二十八条、第三十条至第三十三条、第五十三条、第七十七条"),
        source("司法部全国行政复议服务平台：申请行政复议文书指导手册", RECONSIDERATION_GUIDE, "第1项行政复议申请书"),
        source("司法部行政复议文书示范文本（2025年8月）", RECONSIDERATION_FORMS, "示范文本1至3：行政复议申请书"),
        source("司法部行政复议文书示范文本（2025年8月，舞钢市人民政府公开全文）", RECONSIDERATION_FORMS_TEXT, "示范文本1至3：行政复议申请书及说明"),
    ], notes=[*COMMON_NOTES,
        "本法于2023年9月1日修订，2024年1月1日起施行；不将施行年份标为修订年份。",
        "行政复议法实施条例于2026年4月29日修订，自2026年7月1日起施行；书面申请依第二十七条完整填写身份、送达、请求、事实理由及申请日期，签名、盖章或者按指印并提交身份证明；代理申请另附代理人身份和权限证明。",
        "依行政复议法第二十二条，对两个以上行政行为不服的分别申请；不得用一个文号字段把不同主体或不同日期的行为合并为一次申请。",
        "一般申请期间为知道或应当知道行政行为之日起六十日，法律另定更长期限、未告知、正当障碍及最长保护期间分别核对；模板不自动作出未超期结论。",
        "送达及不履职起算依实施条例第二十三条、第二十四条核对；未告知复议前置而先起诉的，符合第二十六条时，起诉日至驳回起诉裁定送达日的期间不计入复议申请期限。",
        "前置范围依实施条例第三十条、第三十一条核对；明确答复不予受理、明示拒绝履行、不完全履行不属于行政复议法第二十三条第一款第三项的未履职前置情形，但须另查其他前置依据。",
        "按行政复议法第二十四条至第二十八条确定复议机关，特别核对垂直领导机关及履行复议机构职责的司法行政部门；不沿用旧法的一般部门或政府任选规则。",
        "通过指定互联网渠道提交的，以材料到达特定系统之日为收件日；材料符合法定要求时，行政复议机关不得要求另交纸质材料，依实施条例第二十八条核对。",
        "同一行为的复议与诉讼受理情况据实记录，申请本身不等于行政行为已经停止执行。附带规范性文件审查不包含规章。",
    ])
    form.title("行政复议申请书")
    parties(form, [list_field("reconsiderationApplicants", "申请人", "按行政复议申请人逐一填写，可增加自然人、法人或其他组织；身份及送达资料按实施条例第二十七条完整记载。", [
        text("name", "姓名或名称", "自然人填写姓名，法人或非法人组织填写登记全称。", "张某"),
        narrative("details", "当事人基本信息", "公民填写性别、身份证号码、住所、送达地址和联系方式；法人或者其他组织填写统一社会信用代码、住所、送达地址、联系方式及法定代表人或者主要负责人的姓名、职务。另附身份证明材料，不能仅写身份资料另附而省略申请书应载明的信息。", "女，1990年3月生，住某市示例区某路；身份证号码、送达地址及联系方式按已核对的真实材料填写。"),
    ]), authority_group("reconsiderationRespondents", "被申请人"), person_group("reconsiderationThirdParties", "第三人", required=False)])
    form.optional_paragraph(narrative("reconsiderationRepresentatives", "法定代理人或代表人", "有法定代理人的写明身份及权限依据；同一案件申请人超过10人的，依实施条例第十七条推选2至5名代表人，写明代表范围并附全体申请人签名、盖章或者按指印的推选书。", "本示例由申请人本人申请；如有法定代理人或代表人，另按实际材料填写。", False), "法定代理人或代表人：{}")
    agent_section(form, reconsideration=True)
    form.section("联系与送达信息", narrative("reconsiderationServiceContact", "接收复议文书的地址和联系方式", "填写各申请人或依法指定收件人的有效邮寄地址、收件人和联系电话；与证件住所不同时分别记载。", "申请人张某的接收地址为某市示例区某路，收件人张某，联系电话按真实联系资料填写。"))
    challenged_act(form)
    requests(form, "reconsiderationRequests", "行政复议请求", "撤销被申请人作出的示行处字〔2026〕10号行政处罚决定。")
    form.section("事实和理由", narrative("reconsiderationFactsAndReasons", "事实和理由", "按时间说明行为经过、申请人与行为的利害关系，分别阐明合法性或适当性争议，并对应请求。", "申请人系所涉决定的相对人，对事实认定及处理幅度存在异议，具体事实、依据及说明按材料逐项列明。"))
    form.section("申请期间事实", narrative("reconsiderationPeriodFacts", "知悉日期、告知及障碍情况", "写明知道或应当知道行为的日期、具体送达方式及证明；不履职案件列履职申请收件日和法定履行期限。未告知救济事项的另列知道复议权利、机关、期限的日期；主张实施条例第二十六条扣除先行诉讼期间的，列起诉日、驳回起诉裁定送达日和未告知前置的证据；正当障碍及消除日期、最长期间因素另行说明。", "2026年11月12日收到行政决定书，相关送达凭证附后；复议权利、机关和期限的告知内容已逐项核对。"))
    form.section("管辖与程序情况", narrative("reconsiderationJurisdiction", "复议机关管辖依据及前置情况", "列明被申请人的机关类型、隶属关系、拟受理复议机关及对应管辖条款；共同作出、授权内设机构等同时核对实施条例第三十二条、第三十三条，前置范围核对第三十条、第三十一条。", "所涉机关为某区人民政府工作部门，拟依适用条款向有管辖权的政府申请行政复议，机关关系以核对材料为准。"))
    form.section("既往申请及诉讼情况", narrative("reconsiderationPriorProceedings", "同一行政行为的复议或诉讼受理情况", "如无既往程序填写无；如有，列明机关、案号、申请及受理情况、处理结果，不把撤回自动视为可重新申请。", "就同一行政行为，本示例尚无已被复议机关或人民法院受理的其他申请或诉讼。"))
    form.section("先行履职申请", narrative("reconsiderationDutyApplication", "不履职争议的先行申请", "涉及不履行法定职责时写明职责依据、先行申请、接收凭证和答复；依法应主动履职或有不能提供证据的正当理由时据实说明。", "曾申请履行特定法定职责，申请书、接收凭证与答复材料另附。", False))
    form.section("行政协议争议说明", narrative("reconsiderationAgreementFacts", "行政协议及订立、履行争议", "涉及行政协议时写明协议名称、订立主体、主要条款、各方履行及争议的订立、履行、变更或解除行为，并使复议请求与争议对应。", "所涉行政协议版本、履行资料、争议通知与请求之间的对应关系另列说明。", False))
    form.section("规范性文件附带审查", narrative("reconsiderationNormReview", "附带审查的对象与理由", "有此请求时列被诉行为所依据的规范性文件全称、制定主体、文号、条款及违法理由，并按行政复议法第十三条核对对象范围；初次申请时尚不知道依据文件的，按实施条例第五十三条在复议决定作出前提出。", "请求附带审查所涉行为依据的某规范性文件具体条款，文件和理由另附。", False))
    form.section("停止执行请求", narrative("reconsiderationStayRequest", "是否申请停止执行及理由", "提出请求时说明拟停止的行为、范围和合理理由；是否停止由有权机关按第四十二条处理，不写成申请即自动停止。", "申请在复议期间停止特定执行措施，具体范围及理由据实另列。", False))
    form.section("赔偿及损害说明", narrative("reconsiderationLosses", "赔偿请求的具体项目与证据", "有行政赔偿请求时列明项目、金额、损害、因果关系和证据；请求范围及实体依据按个案核对。", "所涉损失的项目、金额和因果关系材料另附。", False))
    evidence_section(form)
    authority = form.use(text("reconsiderationAuthority", "行政复议机关", "填写依法有管辖权的复议机关全称；复议机构名称与复议机关不当然相同。", "某市示例区人民政府"))
    closing(form, "申请人", "张某", authority)
    attachments(form, "行政复议申请书副本、申请人身份证明、所涉行政行为和知悉日期材料、其他证据；有代理人或代表人的另附授权、身份或推选材料。")
    return form


def build():
    for form in (
        administrative_complaint(), administrative_defense(), administrative_appeal(),
        administrative_reconsideration_application(),
    ):
        form.save()


if __name__ == "__main__":
    build()

