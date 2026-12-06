"""Rebuild bundled templates with Python 3 and python-docx 1.2.0."""

from datetime import datetime, timezone
from io import BytesIO
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from docx import Document
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Mm, Pt


DIRECTORY = Path(__file__).resolve().parents[1]
CPL = "https://ipc.court.gov.cn/zh-cn/news/view-6231.html"
CPL_TITLE = "中华人民共和国民事诉讼法（2023年修正）"
CPL_INTERPRETATION = "https://ipc.court.gov.cn/zh-cn/news/view-6228.html"
CIVIL_CODE = "https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html"
LAWYERS_LAW = "https://sfj.beijing.gov.cn/sfj/zwgk/2024zcwj/744120751/fl91/744123073/index.html"
EVIDENCE_RULES = "https://www.court.gov.cn/fabu/xiangqing/212721.html"
FORM_NOTICE = "https://www.court.gov.cn/fabu/xiangqing/468671.html"
FORM_COLLECTION = "https://www.court.gov.cn/upload/file/2025/06/22/17/43/202506221742_01.pdf"
COURT = "某市示例区人民法院"
CASE = "（2026）某0101民初123号"
DATE = "2026年11月30日"
FIRM = "示例律师事务所"
LAWYER = "赵某"
CIVIL_SIGNATURE_NOTE = "自然人签名；单位盖章并由法定代表人或主要负责人签名"
CIVIL_SIGNER_DESCRIPTION = "自然人填写本人姓名并签名；法人或其他组织填写单位全称及法定代表人或主要负责人姓名，加盖单位公章并由该代表人或负责人签名。"


def source(title, url, article=None):
    entry = {"title": title, "url": url}
    if article:
        entry["article"] = article
    return entry


def law(article):
    return source(CPL_TITLE, CPL, article)


def court_sample(title, number):
    return source(title, f"https://www.court.gov.cn/susongyangshi/xiangqing/{number}.html")


def field(key, label, description, example, *, required=True, kind="text"):
    return {
        "key": key, "label": label, "description": description,
        "type": kind, "required": required, "example": example,
    }


def list_field(key, label, description, members, *, required=True):
    return {
        **field(key, label, description, [{item["key"]: item["example"] for item in members}],
                required=required, kind="list"),
        "fields": members,
    }


def token(key):
    return "{{" + key + "}}"


def paragraph_style(document, name, size, font, align, indent=0, *, bold=False, keep=False):
    style = document.styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH)
    style.base_style = document.styles["Normal"]
    style.font.name = font
    style.font.size = Pt(size)
    style.font.bold = bold
    style.element.get_or_add_rPr().get_or_add_rFonts().set(qn("w:eastAsia"), font)
    properties = style.paragraph_format
    properties.alignment = align
    properties.first_line_indent = Pt(indent)
    properties.space_after = Pt(0)
    properties.line_spacing = Pt(24 if size >= 14 else 18)
    properties.keep_with_next = keep


def new_document(title):
    document = Document()
    section = document.sections[0]
    section.page_width = Mm(210)
    section.page_height = Mm(297)
    section.top_margin = section.bottom_margin = Mm(25)
    section.left_margin = section.right_margin = Mm(27)
    left, center, right = WD_ALIGN_PARAGRAPH.LEFT, WD_ALIGN_PARAGRAPH.CENTER, WD_ALIGN_PARAGRAPH.RIGHT
    paragraph_style(document, "LexorderBody", 14, "仿宋", left, 28)
    paragraph_style(document, "LexorderTitle", 22, "黑体", center, bold=True, keep=True)
    paragraph_style(document, "LexorderSubtitle", 14, "仿宋", center, keep=True)
    paragraph_style(document, "LexorderHeading1", 14, "黑体", left, bold=True, keep=True)
    paragraph_style(document, "LexorderHeading2", 14, "楷体", left, bold=True, keep=True)
    paragraph_style(document, "LexorderLetterhead", 18, "黑体", center, bold=True, keep=True)
    paragraph_style(document, "LexorderSignature", 14, "仿宋", right)
    paragraph_style(document, "LexorderTable", 12, "仿宋", left)
    core = document.core_properties
    core.title = title
    core.author = "律迹"
    core.created = core.modified = datetime(2026, 12, 6, tzinfo=timezone.utc)
    return document


class Form:
    def __init__(self, kind, title, description, sources, *, variant=None, notes=()):
        identifier = f"{kind}-{variant}" if variant else kind
        self.metadata = {
            "id": identifier, "title": title, "kind": kind, "description": description,
            "status": "draft", "sources": sources, "notes": list(notes), "fields": [],
        }
        if variant:
            self.metadata["variant"] = variant
        self.document = new_document(title)

    def use(self, descriptor):
        self.metadata["fields"].append(descriptor)
        return token(descriptor["key"])

    def paragraph(self, text, style="LexorderBody"):
        self.document.add_paragraph(text, style)

    def heading(self, text):
        self.paragraph(text, "LexorderHeading1")

    def title(self, text, subtitle=None):
        self.paragraph(text, "LexorderTitle")
        if subtitle:
            self.paragraph(subtitle, "LexorderSubtitle")

    def optional_paragraph(self, descriptor, content, style="LexorderBody"):
        value = self.use(descriptor)
        self.paragraph(token("#if " + descriptor["key"]))
        self.paragraph(content.format(value), style)
        self.paragraph(token("/if"))

    def section(self, title, descriptor):
        value = self.use(descriptor)
        if not descriptor["required"]:
            self.paragraph(token("#if " + descriptor["key"]))
        self.heading(title)
        self.paragraph(value)
        if not descriptor["required"]:
            self.paragraph(token("/if"))

    def table(self, headers, widths, rows):
        table = self.document.add_table(rows=0, cols=len(headers))
        table.style = "Table Grid"
        table.autofit = False
        width = table._tbl.tblPr.find(qn("w:tblW"))
        width.set(qn("w:type"), "pct")
        width.set(qn("w:w"), "5000")
        for column, mm in zip(table.columns, widths):
            column.width = Mm(mm)
        for index, values in enumerate([headers, *rows]):
            row = table.add_row()
            if index == 0:
                row._tr.get_or_add_trPr().append(OxmlElement("w:tblHeader"))
            for cell, value, mm in zip(row.cells, values, widths):
                cell.width = Mm(mm)
                paragraph = cell.paragraphs[0]
                paragraph.style = "LexorderTable"
                paragraph.add_run(value).bold = True if index == 0 else None

    def save(self):
        path = DIRECTORY / self.metadata["id"]
        payload = json.dumps(self.metadata, indent=2, ensure_ascii=False) + "\n"
        path.with_suffix(".json").write_text(payload, encoding="utf-8")
        archive = BytesIO()
        self.document.save(archive)
        # Normalize ZIP entry timestamps so a rebuild preserves the generated artifact.
        with ZipFile(archive) as source_zip, ZipFile(path.with_suffix(".docx"), "w", ZIP_DEFLATED) as result:
            for name in sorted(source_zip.namelist()):
                result.writestr(ZipInfo(name), source_zip.read(name), compress_type=ZIP_DEFLATED)


def text(key, label, description, example, required=True):
    return field(key, label, description, example, required=required)


def narrative(key, label, description, example, required=True):
    return field(key, label, description, example, required=required, kind="multiline")


def amount(key, label, description, example, required=True):
    return field(key, label, description, example, required=required, kind="amount")


def cause_field(example):
    return text("cause", "案由", "填写案件适用的正式案由。", example)


def case_field(required=True):
    return text("caseNumber", "案号", "填写法院已登记的完整案号，保留括号和案件类型代字。", CASE, required)


def court_field(example=COURT, label="法院"):
    return text("court", label, "填写受文法院全称。", example)


def date_field():
    return text("date", "落款日期", "填写文书落款日期。", DATE)


def lawyer_field():
    return text("lawyer", "经办律师", "填写实际经办律师姓名，多名以顿号分隔。", LAWYER)


def party_field(key, role, name, details, *, required=True, details_required=True):
    return list_field(
        key, role, "按诉讼地位逐一填写，可增加多名自然人、法人或非法人组织。",
        [
            text("name", "姓名或名称", "自然人填写姓名，法人或非法人组织填写登记全称。", name),
            narrative(
                "details", "当事人基本信息",
                "自然人填写性别、出生日期或年龄、民族、职业、工作单位、住所和联系方式。"
                "法人或非法人组织填写住所及法定代表人或主要负责人的姓名、职务和联系方式。"
                "对方信息以已知且本案需要的信息为限。",
                details, details_required,
            ),
        ], required=required,
    )


PLAINTIFF = ("张某", "女，1990年3月生，汉族，职员，工作单位为某公司，住所地为某市示例区某路，联系电话已核对。")
DEFENDANT = ("示例商贸有限公司", "住所地为某市示例区某街。法定代表人李某，经理，联系电话已核对。")
THIRD = ("王某", "男，1987年5月生，汉族，职员，住所地为某市示例区某街。")


def parties(form, groups, *, table=False):
    rows = []
    for group in groups:
        form.use(group)
        key, role = group["key"], group["label"]
        start, end = token("#each " + key), token("/each")
        if table:
            rows.extend([(start, "", ""), (role, "{{name}}", "{{details}}"), (end, "", "")])
        else:
            form.paragraph(start)
            form.paragraph(f"{role}：{{{{name}}}}")
            form.paragraph("{{#if details}}")
            form.paragraph("{{details}}")
            form.paragraph("{{/if}}")
            form.paragraph(end)
    if table:
        form.table(("诉讼地位", "姓名或名称", "基本信息"), (24, 43, 89), rows)


def litigation_agent(form):
    form.optional_paragraph(
        narrative("agentDetails", "委托诉讼代理人",
                  "有代理人的，按人填写姓名、单位、职务、联系方式和具体代理权限。",
                  "赵某，示例律师事务所律师，一般授权。", False),
        "委托诉讼代理人：{}",
    )


def item_heading(form, heading, collection, row_text, *, include_amount=False):
    form.use(collection)
    if not collection["required"]:
        form.paragraph(token("#if " + collection["key"]))
    form.heading(heading)
    form.paragraph(token("#each " + collection["key"]))
    form.paragraph(row_text)
    if include_amount:
        form.paragraph("{{#if amount}}")
        form.paragraph("金额：人民币 {{amount}} 元（大写：{{cnAmount amount}}）。")
        form.paragraph("{{/if}}")
    form.paragraph("{{/each}}")
    if not collection["required"]:
        form.paragraph(token("/if"))


def claims(form, label, example, *, table=False, guidelines=""):
    collection = list_field("claims", label, "按项填写，每项写明请求内容及相对方。" + guidelines, [
        narrative("text", "请求内容", "填写给付、确认或者其他具体请求及范围。", example),
        amount("amount", "请求金额（元）", "金额可单独列明时填写元数，留空则省略金额行。", "12000.00", False),
    ])
    if table:
        form.use(collection)
        form.heading(label)
        form.table(
            ("序号", "请求内容", "金额（元）", "金额大写"), (12, 76, 25, 43),
            [("{{#each claims}}", "", "", ""),
             ("{{@index}}", "{{text}}", "{{amount}}", "{{cnAmount amount}}"),
             ("{{/each}}", "", "", "")],
        )
    else:
        item_heading(form, label, collection, "{{@index}}. {{text}}", include_amount=True)


def defenses(form, claim_example, position_example, rationale_example, *, table=False, guidelines=""):
    collection = list_field(
        "responses", "答辩事项", "对应原告的诉讼请求逐项填写确认、部分确认或异议及理由。" + guidelines, [
            text("claim", "对应诉讼请求", "填写原告请求的编号或简要内容。", claim_example),
            text("position", "答辩意见", "注明认可、部分认可或不认可，并说明主张。", position_example),
            narrative("reason", "该项答辩理由", "说明具体事实、证据或法律依据。", rationale_example),
        ],
    )
    if table:
        form.use(collection)
        form.heading("答辩事项")
        form.table(
            ("序号", "对应诉讼请求", "答辩意见", "事实和理由"), (12, 34, 39, 71),
            [("{{#each responses}}", "", "", ""),
             ("{{@index}}", "{{claim}}", "{{position}}", "{{reason}}"),
             ("{{/each}}", "", "", "")],
        )
    else:
        item_heading(form, "答辩事项", collection, "{{@index}}. 对{{claim}}的意见：{{position}}。理由：{{reason}}")


def evidence_fields():
    return [
        text("name", "证据名称", "填写证据标题或可识别的名称。", "合同及履行凭证"),
        text("source", "来源", "填写制作人、形成途径或取得主体。", "由提交方从业务档案调取"),
        narrative("content", "主要内容", "概括证据记载内容。", "载明双方约定及履行记录"),
        narrative("purpose", "证明对象", "填写对应待证事实或争议焦点。", "证明双方约定及履行情况"),
    ]


def evidence_section(form):
    evidence = list_field("evidence", "证据清单", "按项填写名称、来源、内容和证明对象。", evidence_fields(), required=False)
    item_heading(form, "证据和证据来源", evidence, "{{@index}}. {{name}}。来源：{{source}}。内容：{{content}}。证明对象：{{purpose}}。")
    form.optional_paragraph(
        narrative("witnesses", "证人姓名和住所", "据实填写证人姓名、住所、能证明的事实及联系方式。",
                  "证人王某，住所地为某市示例区，拟证明交付时的现场情况。", False),
        "证人：{}",
    )


def attachments(form, example="文书副本一份、相关证据材料一组。"):
    form.optional_paragraph(
        narrative("attachments", "附件及份数", "填写提交的副本及随附材料、份数。", example, False),
        "附：{}",
    )


def closing(form, role, example, court=None, *, signature_note="签名或盖章",
            signer_description="填写实际签署的自然人姓名或单位全称，按需签名或者盖章。"):
    if court:
        form.paragraph("此致")
        form.paragraph(court)
    signer = form.use(text("signer", "签署人", signer_description, example))
    form.paragraph(f"{role}（{signature_note}）：{signer}", "LexorderSignature")
    form.paragraph(form.use(date_field()), "LexorderSignature")


ELEMENTS_SOURCE = source(
    "最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知",
    FORM_NOTICE, "法〔2025〕82号",
)
VARIANTS = {
    "sale": {
        "cause": "买卖合同纠纷",
        "source": source("《部分案件起诉状答辩状示范文本》买卖合同纠纷两状",
                         FORM_COLLECTION + "#page=71", "示范文本第55—65页"),
        "law": source("中华人民共和国民法典", CIVIL_CODE, "第五百零九条、第五百七十七条、第五百九十五条、第六百二十六条"),
        "claim": "判令被告向原告支付尚欠货款",
        "guidelines": "出卖人可按实际情况列价款及迟延责任，买受人可列违约损失与瑕疵救济。涉及继续履行、解除、担保、实现债权费用或诉讼费时单列。",
        "response": ("支付货款", "认可尚欠本金的部分请求", "提交付款凭证，主张扣减已支付的部分"),
        "facts": ("双方签订设备买卖合同，原告完成交付。约定付款期限届满后，经催告仍有价款未支付。",
                  "对合同成立和交货无异议。答辩人提交转账及对账材料，主张部分货款已付。"),
        "rows": [
            ("saleAgreement", "订立与合同主体", "填写合同名称、编号、日期、地点和买卖双方，注明是否有书面合同。", "2026年3月签订设备买卖合同。"),
            ("goods", "买卖标的与验收约定", "填写品名、规格、数量、质量标准、检验方式与异议期限。", "设备两台，交货后十日内按清单验收。"),
            ("priceAndPayment", "价款与支付约定", "填写单价、总价、支付方式、付款时间及分期约定。", "合同总价24000元，验收后转账支付。"),
            ("delivery", "交货约定与实际交付", "填写交货时间、地点、方式、风险负担及实际交付、安装、验收。", "按合同日期运抵买方仓库并签收。"),
            ("paymentRecord", "付款履行及欠付", "填写已经支付与逾期未支付的分项金额和时间。", "已付12000元，其余价款到期未付。"),
            ("qualityDispute", "质量争议与协商", "填写瑕疵、异议和协商过程，以及要求修理、更换、退货或减价等事项。", "未收到书面质量异议。"),
            ("performanceNotice", "催告与合同解除", "填写迟延履行、催告和继续履行、解除通知及到达情况。", "到期后以书面方式催告付款，未通知解除。"),
            ("saleLiability", "违约与金额明细", "填写违约责任、定金、损失或利息的约定和计算基数、期间、标准。", "仅主张本金，违约金另核。"),
            ("security", "担保情况", "填写保证人、方式、范围和期间，或物保标的、登记与最高额信息。", "合同未约定担保。"),
        ],
    },
    "loan": {
        "cause": "民间借贷纠纷",
        "source": source("《部分案件起诉状答辩状示范文本》民间借贷纠纷两状",
                         FORM_COLLECTION + "#page=134", "示范文本第118—127页"),
        "law": source("最高人民法院关于审理民间借贷案件适用法律若干问题的规定（2020年第二次修正）",
                      "https://cicc.court.gov.cn/html/1/380/385/12844.html", "第二条、第二十四条至第二十九条"),
        "claim": "判令被告返还到期尚欠的借款本金",
        "guidelines": "分别填写本金、借期利息、逾期利息或违约金。涉及提前到期、解除、担保、实现债权费用或诉讼费时单列。",
        "response": ("返还借款本金", "对尚欠本金金额有异议", "已有一笔还款，应按转账记录核减"),
        "facts": ("双方约定借款，原告转账交付。借期届满后借款人仅归还部分本金。",
                  "收到的借款金额无异议。答辩人另有一笔还款未计入原告核算。"),
        "rows": [
            ("loanAgreement", "借款合同与当事人", "填写出借人、借款人、合同或借据名称、签订时间地点和编号。", "2026年3月双方签署借据。"),
            ("principalAndDelivery", "借款本金与交付", "填写约定本金、实际交付金额、日期、方式、账户及相关凭证。", "2026年3月5日转账交付本金20000元。"),
            ("loanTerm", "借款期限和还款方式", "填写借期、到期日、是否到期及分期或一次性清偿约定。", "借期至2026年9月5日，约定到期一次清偿。"),
            ("interest", "利率与计息方式", "填写借期利率、逾期利率、计息基数及期间，分别注明约定条款和计算方式。", "书面借据未约定借期利息。"),
            ("repayment", "已还款与余额", "说明已还本金和利息、各笔日期、支付凭证、冲抵方式和未还余额。", "已偿还本金8000元，尚欠本金12000元。"),
            ("loanDefault", "逾期、催告与提前到期", "填写逾期期间、催收情况和涉及提前到期或解除的事实。", "借期届满后已通过书面通知催收。"),
            ("security", "借款担保", "填写保证人、方式、范围、保证期间，或抵押质押标的、最高额及登记。", "无保证或抵押。"),
        ],
    },
    "labor": {
        "cause": "劳动争议",
        "source": source("《部分案件起诉状答辩状示范文本》劳动争议纠纷两状",
                         FORM_COLLECTION + "#page=248", "示范文本第232—238页"),
        "law": source("中华人民共和国劳动争议调解仲裁法",
                      "https://www.beijing.gov.cn/zhengce/zhengcefagui/qtwj/201912/t20191219_1307906.html",
                      "第五条、第四十七条至第五十条"),
        "claim": "判令被告支付2026年7月至8月未付工资",
        "guidelines": "按实际争议列项，如确认劳动关系、工资、未签书面合同的二倍工资、加班费、年休假工资、社保损失、经济补偿或赔偿。",
        "response": ("支付欠付工资", "部分认可", "按考勤和工资流水核对期间及已付金额"),
        "facts": ("劳动者根据排班提供劳动，用人单位未足额支付相关月份工资。案涉争议已申请劳动仲裁。",
                  "认可劳动关系。答辩人对工资差额和期间有异议，并提交考勤、工资表及银行流水。"),
        "rows": [
            ("employmentAgreement", "劳动关系与合同订立", "填写双方主体、签订时间地点、名称、期限；无书面合同则说明情况。", "2026年1月入职，签订一年期书面劳动合同。"),
            ("employmentPerformance", "岗位、工作地点和履行", "填写入职时间、岗位、地点、工作内容、实际履行期间。", "任仓库管理员，按公司排班出勤。"),
            ("wageDetails", "工资、加班与年休假", "填写约定及实际工资、工资构成、欠付期间、考勤、加班及年假计算依据。", "月工资6000元，争议期间为2026年7月至8月。"),
            ("socialInsurance", "社会保险与工伤", "填写险种和缴费时间；涉工伤时填事故、认定、伤残等级及相关费用。", "本案无工伤争议。"),
            ("termination", "解除或终止与补偿", "填写时间、原因、通知送达、主张继续履行或补偿、赔偿的计算。", "双方对劳动合同解除不持异议。"),
            ("arbitration", "劳动仲裁经过", "填写仲裁委、案号、请求、结果、裁决性质、裁决或不予受理文书收到日。",
             "2026年9月申请劳动仲裁，收到某劳人仲案字〔2026〕123号裁决书。"),
        ],
    },
}


GENERAL_FACTS = [
    ("legalRelationship", "争议涉及的法律关系", "填写合同或其他权利义务关系、成立或发生时间及基础材料。", "双方签订设备买卖合同。"),
    ("timeline", "争议经过", "按日期填写主要行为、履行和争议形成经过。", "交货验收后部分价款到期未支付。"),
    ("notices", "催告、通知与协商", "填写已知催告、异议、通知、收件或协商的时间和方式。", "到期后多次书面催告付款。"),
    ("uncontestedFacts", "无争议事实", "列明各方已认可、对本案有意义的事实及确认依据。", "双方已签署交接凭证。"),
    ("disputedFacts", "争议焦点", "列明有异议的事实或权利主张及证据指向。", "争议在于欠付价款的实际金额。"),
]


def variant_facts(form, variant, defense):
    elements = GENERAL_FACTS if variant == "elements" else VARIANTS[variant]["rows"]
    rows = []
    for key, label, description, example in elements:
        if defense and variant != "elements":
            description = "说明对该项原告陈述的认可、部分认可或异议以及相应理由。" + description
            example = "对基本事实无异议，具体以双方提交的材料为准。"
        required = variant == "labor" and key == "arbitration"
        rows.append((label, form.use(narrative(key, label, description, example, required))))
    form.table(("要素", "本方陈述"), (39, 117), rows)


def litigation_form(defense, variant=None):
    display_title = "民事答辩状" if defense else "民事起诉状"
    kind = "civil-defense" if defense else "civil-complaint"
    legal_basis = law("第六十条、第一百二十八条" if defense else "第六十条、第一百二十二条至第一百二十四条")
    sample_sources = (
        [court_sample("民事答辩状（公民对民事起诉提出答辩用）", 216),
         court_sample("民事答辩状（法人或者其他组织对民事起诉提出答辩用）", 224)]
        if defense else
        [court_sample("民事起诉状（公民提起民事诉讼用）", 181),
         court_sample("民事起诉状（法人或者其他组织提起民事诉讼用）", 187)]
    )
    case_data = VARIANTS.get(variant)
    sources = [legal_basis, *sample_sources]
    notes = [
        "根据案件材料核对当事人身份、送达信息、请求范围和所附材料。",
        "依法应由法定代理人代为诉讼的，在该当事人基本信息中另行列明法定代理人的姓名、身份、住所、联系方式及代理关系；有委托诉讼代理人的另填代理人栏目。",
        "自然人按最高法样式签名；法人或其他组织按相应样式加盖公章，并由法定代表人或主要负责人签名。",
    ]
    if variant:
        sources.append(ELEMENTS_SOURCE)
        notes.append("依据示范文本编排本地草稿。提交前核对受诉法院提供的当期表格和上传要求。")
    if case_data:
        sources.extend([case_data["source"], case_data["law"]])
        notes.append("2026-12-06核验已确认2025年两状示范文本发布通知；官方完整附件本次未取得可读版本，既有页码定位及与附件逐栏对应关系仍待核。保留草稿，提交前按受诉法院现行表格核对。")
    if variant == "labor":
        notes.append("核对仲裁前置、裁决性质、收件日、起诉主体以及法院可受理范围。")
    suffix = "（" + (case_data["cause"] if case_data else "通用要素式") + "）" if variant else ""
    form = Form(
        kind, display_title + suffix,
        "分项记载当事人、" + ("答辩事项" if defense else "诉讼请求") + "、事实理由及证据。",
        sources, variant=variant, notes=notes,
    )
    form.title(display_title, suffix or None)
    court = form.use(court_field())
    cause = form.use(cause_field(case_data["cause"] if case_data else "合同纠纷"))
    if defense:
        case_number = form.use(case_field())
        form.paragraph(f"案号：{case_number}　　案由：{cause}")
    else:
        form.paragraph(f"案由：{cause}")

    if variant:
        form.heading("当事人信息")
    example_defendant = DEFENDANT
    if variant == "loan":
        example_defendant = ("李某", "男，1987年2月生，汉族，住所地为某市示例区某街。")
    if variant == "labor":
        example_defendant = ("示例用人单位有限公司", DEFENDANT[1])
    plaintiff_group = party_field("plaintiffs", "原告", *PLAINTIFF, details_required=not defense)
    defendant_group = party_field("defendants", "答辩人" if defense else "被告", *example_defendant)
    third_group = party_field("thirdParties", "第三人", *THIRD, required=False, details_required=False)
    groups = [defendant_group, plaintiff_group, third_group] if defense else [plaintiff_group, defendant_group, third_group]
    parties(form, groups, table=bool(variant))
    litigation_agent(form)
    guidelines = case_data["guidelines"] if case_data else ""
    if defense:
        defenses(form, *(case_data["response"] if case_data else
                         ("支付合同价款", "部分认可", "原告计算未扣除已有付款")),
                 table=bool(variant), guidelines=guidelines)
    else:
        claims(form, "诉讼请求", case_data["claim"] if case_data else "判令被告支付到期未付价款",
               table=bool(variant), guidelines=guidelines)

    if variant:
        if variant != "labor":
            form.optional_paragraph(
                narrative("jurisdictionAgreement", "管辖或仲裁约定",
                          "有相关约定或异议时填写合同条款、约定的法院或仲裁机构及本方意见。",
                          "合同中未约定仲裁或管辖法院。", False),
                "管辖或仲裁约定：{}",
            )
        form.optional_paragraph(
            narrative("priorPreservation", "诉前保全",
                      "已经采取诉前保全措施时，写明法院、日期和保全案号。",
                      "未申请诉前保全。", False),
            "诉前保全：{}",
        )
    example_facts = case_data["facts"][int(defense)] if case_data else (
        "双方合同已经成立，答辩人已付款部分应由法院在本金中扣减。" if defense else
        "原、被告签订合同，原告按约履行，被告至今尚欠部分价款。"
    )
    form.section("事实和理由", narrative("facts", "事实和理由", "说明争议发生经过和本方理由，列明待证事实。", example_facts))
    if variant:
        variant_facts(form, variant, defense)
        form.optional_paragraph(
            narrative("legalBasis", "合同和法律依据",
                      "结合已核实的合同条款、适用法规或司法解释列明依据和具体条号。",
                      "依据合同付款条款及与争议相应的现行规则。", False),
            "合同和法律依据：{}",
        )
    evidence_section(form)
    if variant:
        form.optional_paragraph(
            text("mediationPreference", "纠纷解决意愿", "本人如实选择是否愿意先行调解，按需写明条件。",
                 "经当事人确认，愿意先行调解。", False),
            "对先行调解的意愿：{}",
        )
    closing(form, "答辩人" if defense else "具状人", example_defendant[0] if defense else PLAINTIFF[0], court,
            signature_note=CIVIL_SIGNATURE_NOTE, signer_description=CIVIL_SIGNER_DESCRIPTION)
    attachments(form)
    return form


def civil_appeal():
    title = "民事上诉状"
    form = Form("civil-appeal", title, "针对一审民事判决或者裁定提出上诉请求及理由。", [
        law("第一百七十一条至第一百七十四条"),
        source("最高人民法院关于适用《中华人民共和国民事诉讼法》的解释（2022年修正）",
               CPL_INTERPRETATION, "第三百一十五条至第三百一十七条"),
        court_sample("民事上诉状（当事人提起上诉用）", 379),
    ], notes=[
        "核对裁判文书是否可以上诉、送达日期、上诉法院及递交途径。",
        "上诉人、被上诉人及其他原审当事人均注明原审诉讼地位。双方或第三人均上诉时均列为上诉人；必要共同诉讼人的二审地位按上诉请求涉及的权利义务确定，不能仅按原审原被告身份转换。",
        "原审其他当事人栏目应按实际二审地位补充原审共同诉讼人等，不限于原审第三人。",
    ])
    form.title(title)
    parties(form, [
        party_field("appellants", "上诉人（注明原审诉讼地位）", *PLAINTIFF),
        party_field("appellees", "被上诉人（注明原审诉讼地位）", *DEFENDANT, required=False, details_required=False),
        party_field("thirdParties", "原审其他当事人（注明原审诉讼地位）", *THIRD, required=False, details_required=False),
    ])
    litigation_agent(form)
    cause = form.use(cause_field("买卖合同纠纷"))
    original_court = form.use(text("originalCourt", "原审法院", "填写一审裁判文书载明的法院全称。", COURT))
    case = form.use(case_field())
    decision = form.use(text("decisionType", "原审文书种类", "填写原审判决书或裁定书的名称。", "民事判决"))
    decision_date = form.use(text("decisionDate", "原审裁判日期", "填写一审裁判文书上记明的作出日期。", "2026年11月13日"))
    form.paragraph(f"上诉人因{cause}一案，对{original_court}于{decision_date}作出的{case}{decision}提出上诉。")
    claims(form, "上诉请求", "撤销原判决相关项并依法改判")
    form.section("上诉理由", narrative("facts", "上诉理由", "说明争议裁判项、认定事实、适用法律或程序问题及依据。",
                                        "原审认定的已付款金额与银行转账记录不一致，请求重新核对。"))
    evidence_section(form)
    court = form.use(court_field("某市中级人民法院", "受理上诉法院"))
    closing(form, "上诉人", PLAINTIFF[0], court)
    attachments(form, "上诉状副本一份、原审裁判文书及拟提交材料。")
    return form


def representation_opinion():
    title = "代理词"
    form = Form("representation-opinion", title, "围绕民事争议焦点写明代理意见、证据及请求。", [
        law("第六十一条至第六十四条、第一百四十四条"),
        source("中华人民共和国律师法（2026年修正）", LAWYERS_LAW, "第三十一条、第三十三条"),
    ], notes=["通用民事代理词结构。按审理阶段、代理权限和庭审查明的争议焦点调整。"])
    form.title(title)
    number = form.use(case_field())
    cause = form.use(cause_field("买卖合同纠纷"))
    form.paragraph(f"案号：{number}　　案由：{cause}")
    court = form.use(court_field())
    form.paragraph(court + "：")
    client = form.use(text("client", "委托人及诉讼地位", "填写委托人姓名或名称和本案诉讼地位。", "原告张某"))
    form.paragraph(f"受{client}委托，现就本案争议提出如下代理意见。")
    collection = list_field("issues", "争议焦点与代理意见", "每个焦点写明结论、事实、证据和所依据的条款。", [
        text("point", "争议焦点", "简写需处理的争点。", "合同价款是否结清"),
        narrative("opinion", "代理意见", "列明支持本方意见的事实、证据链和适用法律。",
                  "对账单和流水对应原告已完成的交付及被告已付款项，另有部分货款尚未清偿。"),
    ])
    item_heading(form, "代理意见", collection, "{{@index}}. {{point}}\n{{opinion}}")
    form.section("结论与请求", narrative("conclusion", "结论与请求", "按代理权限填写拟请法院采纳的具体处理意见。",
                                           "请依法核定欠付金额，并对相应诉讼请求作出裁判。"))
    form.paragraph("代理人：" + form.use(lawyer_field()), "LexorderSignature")
    form.paragraph(form.use(text("firm", "律师事务所", "填写经办律师所在律师事务所全称。", FIRM)), "LexorderSignature")
    form.paragraph(form.use(date_field()), "LexorderSignature")
    return form


def letterhead(form, title):
    firm = form.use(text("firm", "律师事务所", "填写实际受托律师事务所全称。", FIRM))
    form.paragraph(firm, "LexorderLetterhead")
    contacts = text("firmContact", "律所地址及联系方式", "填写律所对外地址与办公电话，或者办公邮箱。",
                    "办公地址：某市示例区某街1号　办公电话：示例号码", False)
    form.optional_paragraph(contacts, "{}", "LexorderSubtitle")
    form.title(title)
    form.optional_paragraph(text("referenceNumber", "律所文号", "填写律所核定的文号。", "示律〔2026〕10号", False), "文号：{}")
    recipient = form.use(text("recipient", "收件人", "填写明确的收件人姓名或单位全称。", "示例商贸有限公司"))
    form.paragraph(f"{recipient}：")
    return firm


def firm_signature(form, firm):
    form.paragraph(firm + "（盖章处）", "LexorderSignature")
    form.paragraph("经办律师：" + form.use(lawyer_field()) + "（签名处）", "LexorderSignature")
    form.paragraph(form.use(date_field()), "LexorderSignature")


def lawyers_letter():
    title = "律师函"
    form = Form("lawyers-letter", title, "根据真实委托与经核对的材料提出通知事项或履行要求。", [
        source("中华人民共和国律师法（2026年修正）", LAWYERS_LAW, "第二十八条、第三十一条、第三十三条"),
    ], notes=["通用非诉函件结构。核对授权、收件人、送达方式、履行期限及出具主体。"])
    firm = letterhead(form, title)
    client = form.use(text("client", "委托人", "填写实际委托人姓名或主体全称。", "示例设备有限公司"))
    subject = form.use(text("subject", "来函事项", "概括函告的事项。", "设备买卖合同剩余货款"))
    form.paragraph(f"本所接受{client}的委托，就{subject}向贵方函告如下。")
    form.section("事实和依据", narrative("facts", "事实和依据", "仅写经核对的履行经过、异议和与通知有关的合同或法律依据。",
                                                "双方签署设备买卖合同，委托人已交付设备。对账确认的剩余价款尚未支付。"))
    collection = list_field("demands", "函告事项", "逐项填写拟通知或要求对方履行的事项，明确必要的期限及方式。", [
        narrative("text", "具体事项", "填写拟传达的履行、答复、协商或通知事项。",
                  "请核对未付价款并就支付安排对接本所。"),
        amount("amount", "涉及金额（元）", "填写已核定的人民币元数。", "12000.00", False),
    ])
    item_heading(form, "函告事项", collection, "{{@index}}. {{text}}", include_amount=True)
    form.optional_paragraph(
        narrative("deliveryInstructions", "履行及回复方式", "填写实际履行地点、回复渠道及明确期限。",
                  "请于收函后十日内通过本所办公电话反馈。", False),
        "{}",
    )
    form.optional_paragraph(
        narrative("reservation", "权利保留", "根据委托权限和案件情况填写拟保留的民事权利。",
                  "委托人保留依法主张相关民事权利。", False),
        "{}",
    )
    firm_signature(form, firm)
    attachments(form, "对账单复印件一份。")
    return form


def legal_opinion():
    title = "法律意见书"
    form = Form("legal-opinion", title, "记录委托事项、查阅材料、法律分析、结论和适用范围。", [
        source("中华人民共和国律师法（2026年修正）", LAWYERS_LAW, "第二十八条、第三十一条至第三十三条"),
    ], notes=["通用法律意见书结构。适用行业或业务的出具规则、材料范围及使用限制由律师确认。"])
    firm = letterhead(form, title)
    sections = [
        ("委托事项", "subject", "说明具体问题、时间范围及本次法律服务的边界。", "对拟签署的设备买卖合同付款条款提出意见。"),
        ("审阅材料与核查范围", "materials", "列出材料名称、版本或日期，交代事实来源和需要进一步核实的事项。", "审阅委托人提供的合同初稿、订单和交付计划。"),
        ("事实和法律依据", "facts", "梳理已核对的事实、适用规则、条文版本及具体条号。", "合同初稿约定分期付款，验收标准和验收通知方式尚需明确。"),
        ("法律分析", "analysis", "按问题列出规则适用、材料支持、事实假设与存在的变数。", "按履行节点设置付款条件，并明确书面验收与异议处理期限。"),
        ("结论与建议", "conclusion", "列明针对委托事项的结论、风险和建议。", "建议补充验收凭证和付款触发条件后，再由委托人决定签署。"),
        ("使用范围与限制", "scope", "写明出具日、意见范围、用途和材料假设。", "供委托人评估本次合同条款使用，分析依据为出具日取得的材料。"),
    ]
    for label, key, description, example in sections:
        form.section(label, narrative(key, label, description, example))
    firm_signature(form, firm)
    attachments(form, "审阅材料清单一份。")
    return form


def power_of_attorney():
    title = "授权委托书"
    form = Form("power-of-attorney", title, "为民事诉讼明确代理事项、代理人、权限和期限。", [
        law("第六十一条、第六十二条"),
        source("最高人民法院关于适用《中华人民共和国民事诉讼法》的解释（2022年修正）",
               CPL_INTERPRETATION, "第八十八条、第八十九条"),
        court_sample("授权委托书（公民委托诉讼代理人用）", 51),
        court_sample("授权委托书（法人或者其他组织委托诉讼代理人用）", 59),
    ], notes=[
        "当事人、法定代理人可以委托一至二人作为诉讼代理人，代理人的资格及证明材料按民事诉讼法第六十一条和民诉法解释第八十八条核对。",
        "特别授权逐项列明，不预填特别权限；仅写全权代理不产生代为承认、放弃、变更诉讼请求，进行和解，提出反诉或者提起上诉的权限。",
    ])
    form.title(title)
    principal = form.use(text("principal", "委托人", "填写委托人姓名或主体全称。", PLAINTIFF[0]))
    details = form.use(narrative("principalDetails", "委托人身份与住所",
                                 "自然人填写性别、出生日期、民族、工作单位和职务或职业、住所及联系方式；法人或其他组织填写住所及法定代表人或主要负责人的姓名、职务和联系方式。",
                                 PLAINTIFF[1]))
    form.paragraph(f"委托人：{principal}。{details}")
    matter = form.use(narrative("entrustedMatter", "委托事项及阶段",
                                "填写争议当事人、案由、案号（已有时）和代理阶段或事项。",
                                "委托人与示例商贸有限公司买卖合同纠纷一审。"))
    form.paragraph(f"就{matter}，委托下列人员作为诉讼代理人。")
    agents = list_field("agents", "受委托人", "逐一填写代理人的姓名、身份与本人权限。", [
        text("name", "受委托人姓名", "填写实际受委托人的姓名。", LAWYER),
        narrative("details", "身份、联系方式及与委托人关系", "律师或基层法律服务工作者填写工作单位、身份和联系方式；其他公民代理人填写性别、出生日期、民族、工作单位和职务或职业、住所、联系方式及与委托人的关系，并备齐相应资格材料。", FIRM + "律师，办公电话已核对。"),
        narrative("authority", "授权范围", "区分一般代理和特别授权；如需代为承认、放弃、变更诉讼请求，进行和解，提出反诉或者提起上诉，应由委托人逐项明确授权，不能仅写全权代理。",
                  "一般授权：提交材料、参加庭审、代收诉讼文书。"),
    ])
    form.use(agents)
    form.paragraph("{{#each agents}}")
    form.paragraph("受委托人 {{@index}}：{{name}}。{{details}}")
    form.paragraph("代理权限：{{authority}}")
    form.paragraph("{{/each}}")
    validity = form.use(text("validity", "委托期限", "填写具体起止日、终止事件或程序阶段。", "自签署之日起至本案一审程序终结。"))
    form.paragraph(f"委托期限：{validity}")
    court = form.use(court_field())
    closing(form, "委托人", PLAINTIFF[0], court)
    attachments(form, "按代理人身份提交授权委托书及相应证明材料。")
    return form


def legal_representative_certificate():
    title = "法定代表人身份证明书"
    form = Form("legal-representative-certificate", title, "法人出具法定代表人身份及任职证明。", [
        law("第五十一条"),
        source("最高人民法院关于适用《中华人民共和国民事诉讼法》的解释（2022年修正）",
               CPL_INTERPRETATION, "第五十条、第五十一条"),
        court_sample("法定代表人身份证明书（法人当事人用）", 33),
    ], notes=[
        "法定代表人原则上以依法登记的为准；法律另有规定、依法无需登记或者变更后尚未完成登记的，按民诉法解释第五十条核对实际任职及人民法院是否准许其代表法人参加诉讼。",
        "诉讼中变更法定代表人应提交新的身份证明书。其他组织应选择适用的负责人证明样式。",
    ])
    form.title(title)
    entity = form.use(text("entity", "法人全称", "填写登记资料载明的法人全称。", DEFENDANT[0]))
    representative = form.use(text("legalRepresentative", "法定代表人", "填写当前法定代表人的姓名。", "李某"))
    position = form.use(text("position", "任职", "填写当前任职。", "经理"))
    form.paragraph(f"{representative}在{entity}担任{position}，系本单位的法定代表人。")
    form.optional_paragraph(
        text("contact", "法定代表人联系地址及电话", "填写法定代表人的实际联系地址和电话号码。", "联系地址：某市示例区某街1号；联系电话已核对", False),
        "联系地址及电话：{}",
    )
    form.paragraph("特此证明。")
    form.paragraph(f"{entity}（盖章处）", "LexorderSignature")
    form.paragraph(form.use(date_field()), "LexorderSignature")
    attachments(form, "营业执照复印件及法定代表人身份证明材料。")
    return form


def evidence_catalog():
    title = "证据目录"
    form = Form("evidence-catalog", title, "记录各项证据的分类编号、来源、内容、证明对象和页码。", [
        law("第六十七条至第六十九条"),
        source("最高人民法院关于民事诉讼证据的若干规定（2019年修正）", EVIDENCE_RULES, "第十九条"),
    ], notes=["按卷宗中的实际编号与页码填写，核对副本份数。纯编排证据目录属于确定性导出。"])
    form.title(title)
    form.optional_paragraph(case_field(False), "案号：{}")
    items = list_field("evidence", "证据材料", "依提交顺序逐项登记，核对分类编号和连续页码。", [
        text("number", "分类编号", "与提交的证据材料编号一致。", "1-1"),
        *evidence_fields(),
        text("pages", "页码", "填写材料在证据卷内的页码或起止页。", "1—3"),
    ])
    form.use(items)
    form.table(
        ("编号", "证据名称", "来源", "主要内容", "证明对象", "页码"), (13, 30, 26, 34, 36, 17),
        [("{{#each evidence}}", "", "", "", "", ""),
         ("{{number}}", "{{name}}", "{{source}}", "{{content}}", "{{purpose}}", "{{pages}}"),
         ("{{/each}}", "", "", "", "", "")],
    )
    closing(form, "提交人", PLAINTIFF[0])
    return form


def property_preservation():
    title = "财产保全申请书"
    form = Form("property-preservation-application", title, "按诉前或诉中阶段填列保全请求、财产线索与担保。", [
        law("第一百零三条至第一百零八条"),
        court_sample("申请书（申请诉讼财产保全用）", 126),
        court_sample("申请书（诉前或者仲裁前申请财产保全用）", 113),
        source("最高人民法院关于人民法院办理财产保全案件若干问题的规定（2020年修正）",
               "https://www.court.gov.cn/fabu/xiangqing/282661.html", "第一条、第五条、第十条"),
    ], notes=[
        "诉前和诉中保全的适用条件及担保要求不同。核对管辖、紧急性、保全限额、请求期限和财产线索；在双方当事人基本信息中写明身份、送达地址和联系方式。",
        "诉前或仲裁前申请须说明不立即保全将使合法权益受到难以弥补损害的紧急情况，并提供担保；采取保全措施后三十日内应依法提起诉讼或申请仲裁，否则人民法院应当解除保全。",
        "有法定代理人的，在申请人基本信息中另列其身份、住所、联系方式和代理关系；委托诉讼代理人另填代理人栏目。",
    ])
    form.title(title)
    parties(form, [
        party_field("applicants", "申请人", *PLAINTIFF),
        party_field("respondents", "被申请人", *DEFENDANT),
    ])
    litigation_agent(form)
    form.optional_paragraph(case_field(False), "案号：{}")
    phase = form.use(text("phase", "保全阶段", "填写诉前或者诉中财产保全。", "诉中财产保全"))
    form.paragraph(f"申请类型：{phase}")
    form.section("申请事项", narrative("relief", "保全请求", "写明拟采取的措施、财产名称和所在地等对象信息、范围、限额及请求的保全期限；实际措施及期限由人民法院依法确定。",
                                   "请求在人民币12000元范围内冻结被申请人的相应财产，请求期限自采取措施之日起一年，具体以人民法院依法确定的期限为准。"))
    cap = form.use(amount("limit", "申请保全限额（元）", "填写核对后的人民币保全限额。", "12000.00"))
    form.paragraph(f"保全限额：人民币 {cap} 元（大写：{{{{cnAmount limit}}}}）。")
    assets = list_field("assets", "财产信息或线索", "逐项填写已掌握的财产信息或具体线索，可注明待查控财产。",
                        [text("type", "财产类型", "如银行存款、不动产、车辆或股权。", "银行存款"),
                         narrative("details", "财产信息或线索", "写明所有人、所在机构、位置、识别信息及证据出处。",
                                   "银行和账户信息见随附财产线索材料。")])
    item_heading(form, "财产信息或线索", assets, "{{@index}}. {{type}}：{{details}}")
    form.section("事实和理由",
                 narrative("facts", "事实和理由", "说明基础纠纷的当事人、案由、请求权依据、执行风险和申请时间节点；诉前或仲裁前申请须说明不立即保全将使合法权益受到难以弥补损害的紧急情况。",
                           "被申请人近期处置主要经营资产，申请人提交材料说明债权及难以执行的风险。"))
    form.section(
        "担保情况",
        narrative("security", "担保情况", "写明担保方式、价值和证明材料，或者具体的免予担保理由。",
                  "拟以保全责任保险提供担保，材料随附。"),
    )
    court = form.use(court_field())
    closing(form, "申请人", PLAINTIFF[0], court)
    attachments(form, "相关证据、财产线索及担保材料。")
    return form


def build():
    for factory in (
        civil_appeal, representation_opinion, lawyers_letter, legal_opinion, power_of_attorney,
        legal_representative_certificate, evidence_catalog, property_preservation,
    ):
        factory().save()
    for defense in (False, True):
        for variant in (None, "elements", "sale", "loan", "labor"):
            litigation_form(defense, variant).save()


if __name__ == "__main__":
    build()

