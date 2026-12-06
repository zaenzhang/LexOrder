"""Generate only the two P8 fee/engagement templates using the P4 template format.

Run with Python 3 and python-docx 1.2.0. The sibling P4 builder supplies the
existing styles and deterministic save routine; it is imported, never executed.
"""

import sys

from docx.shared import Pt

sys.dont_write_bytecode = True

from build_templates import Form, amount, list_field, narrative, source, text, token


FEE_RULE = "https://zfxxgk.ndrc.gov.cn/web/iteminfo.jsp?id=19959"
FEE_RULE_TITLE = "律师服务收费管理办法（发改价格〔2006〕611号）"
FEE_OPINION = "https://www.huining.gov.cn/xxgk/bmxxgk/sfj/fdzdgknr/ggflfw/art/2023/art_5cf50fe642b742a0a9c44dc2cca25826.html"
FEE_OPINION_TITLE = "司法部 国家发展和改革委员会 国家市场监督管理总局关于进一步规范律师服务收费的意见（司发通〔2021〕87号）"
LAWYERS_LAW = "https://policy.mofcom.gov.cn/claw/clawContent.shtml?id=107061"


def reference(title, url, article):
    return {**source(title, url, article), "status": "draft"}


SOURCES = [
    reference("中华人民共和国律师法（2026年修正）", LAWYERS_LAW, "第二十八条"),
    reference(FEE_RULE_TITLE, FEE_RULE, "第十三条、第十六条、第十七条、第十八条、第十九条、第二十条、第二十一条、第二十二条"),
    reference(FEE_OPINION_TITLE, FEE_OPINION, "第（四）至（九）项、第（十六）项"),
]


def signature(form, label, field_key):
    value = form.use(text(field_key, label, "填写实际签署的自然人姓名或单位全称，按约签名或盖章。", "示例签署人"))
    item = form.document.add_paragraph(f"{label}：{value}", "LexorderSignature")
    item.paragraph_format.space_before = Pt(44)
    item.paragraph_format.keep_with_next = True


def fee_items(form, *, required=True):
    definition = list_field(
        "feeItems", "收费项目", "列明本次约定的项目、阶段、计费标准和金额；待发生的风险费用在风险条款另列。",
        [
            text("item", "项目或阶段", "如一审代理、执行代理或法律咨询。", "一审代理"),
            narrative("method", "计费方式和标准", "写明按件、计时、风险代理或混合，以及单价、数量和计算规则。", "按件固定收费，包含约定的一审代理服务。"),
            amount("amount", "确定金额（元）", "人民币确定金额，不含尚未触发或未核算的风险费用；零金额填0。", "10000.00"),
        ], required=required,
    )
    form.use(definition)
    form.table(
        ["项目或阶段", "计费方式和标准", "确定金额（元）"], [36, 80, 40],
        [("{{#each feeItems}}", "", ""), ("{{item}}", "{{method}}", "{{amount}}"), ("{{/each}}", "", "")],
    )


def risk_terms(form):
    definition = list_field(
        "riskTerms", "风险代理专门条款", "采用风险代理时逐项填写；不采用时留空。按结果比例计费须另签专门书面风险代理合同并显著告知。",
        [
            amount("baseFee", "基础费用（元）", "填写基础费用；已列入收费项目的应在关系说明中注明，不重复计收。", "2000.00"),
            narrative("basis", "计算基数", "写明实际回款、减免债务或判决金额口径及证据；判决额与最终实现额分别核对。", "以委托人实际收回款项为约定基数，按每笔到账凭证归集。"),
            narrative("rate", "比例或分段比例", "逐段写明上下界、比例及是否超额累进。示例不是推荐比例。", "实际回款不超过100万元部分按5%；超过100万元部分按3%，超额累进。"),
            narrative("trigger", "触发条件和支付时间", "约定何时产生费用、何时付款，以及分次回款、部分实现的结算方式。", "每笔回款实际到账后核算该累计回款对应费用，扣除已结算风险费用。"),
            narrative("relationship", "与基础费、分阶段费用的关系", "明确基础费是否抵扣风险费、各阶段费用如何合并、最高可收金额的核对范围。", "基础费另计；各环节服务费用合并与适用风险代理限额核对，不重复计费。"),
            narrative("disclosure", "醒目告知内容和风险承担", "按2021意见第（四）至（七）项写明风险代理含义、禁用范围、最高金额、目标、风险及责任；不得限制法定诉讼权利。", "专门风险代理合同另列含义、禁用范围和最高金额，列明约定服务目标及目标不能实现的费用承担。"),
        ], required=False,
    )
    form.use(definition)
    form.paragraph("{{#if riskTerms}}")
    form.heading("风险代理专门约定（如适用）")
    form.paragraph("{{#each riskTerms}}")
    form.paragraph("基础费用：人民币 {{baseFee}} 元（大写：{{cnAmount baseFee}}）。")
    for label, key in (
        ("约定基数", "basis"), ("约定比例", "rate"), ("触发与结算", "trigger"),
        ("费用关系", "relationship"), ("风险告知和承担", "disclosure"),
    ):
        form.paragraph(f"{label}：{token(key)}")
    form.paragraph("{{/each}}")
    form.paragraph("{{/if}}")


def bank_details(form):
    account = form.use(text("accountName", "收款户名", "填写律师事务所统一收款账户户名。", "示例律师事务所"))
    bank = form.use(text("bankName", "开户银行", "填写收款账户的开户银行。", "示例银行示例支行"))
    number = form.use(text("bankAccount", "银行账号", "填写经双方核对的完整收款账号。", "示例账号（以双方核对为准）"))
    form.paragraph(f"收款户名：{account}\n开户银行：{bank}\n银行账号：{number}")


def engagement_agreement():
    form = Form(
        "engagement-agreement", "委托代理合同", "记录委托范围、收费方式、支付及结算安排，并提供风险代理专门约定字段。",
        SOURCES, notes=[
            "本模板为草稿，适用范围、收费约定及争议解决条款由当事人与律师核对；不自动授予特别代理权限。",
            "风险代理应按2021意见第（七）项另行签订专门书面合同；本模板的可选风险条款用于整理拟议约定，不替代该合同。",
            "2006办法第十三条的30%不得作为当前统一上限。2021意见第（六）项采用最终实现债权或者减免债务金额分段计算，抵触规定依第（十六）项处理。",
            "2026-12-06核对：律师法2026年修正本自2026年9月1日起施行，统一受托、书面委托合同及统一收费对应第二十八条；异地办案差旅概算及变更的书面同意依2006办法第二十条。",
            "2021意见全文按会宁县司法局官方转载核对；司法部原发布链接为 https://www.moj.gov.cn/pub/sfbgwapp/zwgk/tzggApp/202203/t20220324_451433.html ，本次未能直接读取该原页。",
            "比例、基数、税务处理及所在地收费指引需按实际案件核对；示例金额和比例均为虚构，不构成推荐。",
            "确定费用合计与各项目、付款分期之间需核对一致。阶段4套版不执行合同金额核对或代办签约。",
        ],
    )
    form.title("委托代理合同")
    number = form.use(text("contractNumber", "合同编号", "填写律师事务所统一编列的委托合同编号。", "示例律委字〔2026〕001号"))
    client = form.use(text("clientName", "委托人", "填写委托人姓名或主体全称。", "示例委托人"))
    client_details = form.use(narrative("clientDetails", "委托人联系方式及身份信息", "仅填写履行本合同必要且核对过的身份和联系方式。", "身份信息及联系地址见本合同附件，已由双方核对。"))
    firm = form.use(text("firmName", "受托律师事务所", "填写受托律师事务所登记全称。", "示例律师事务所"))
    firm_details = form.use(narrative("firmDetails", "律所地址及联系方式", "填写律师事务所登记地址和联系渠道。", "示例市示例路，联系人及电话由双方填写。"))
    form.paragraph(f"合同编号：{number}")
    form.paragraph(f"委托人（甲方）：{client}\n{client_details}")
    form.paragraph(f"受托方（乙方）：{firm}\n{firm_details}")
    form.paragraph("甲乙双方就下列法律服务事项订立本合同。具体授权事项及权限另以授权委托书记载。")

    form.heading("一、委托事项与服务范围")
    case = form.use(text("caseName", "案件或委托事项", "写明纠纷或法律服务事项，区分不同委托。", "示例买卖合同纠纷"))
    form.paragraph(f"案件或委托事项：{case}")
    form.optional_paragraph(text("caseNumber", "案号", "填写已有案号；尚无案号时留空。", "（2026）某0101民初123号", False), "案号：{}")
    form.section("代理阶段、工作内容及范围边界", narrative("scope", "代理范围", "写明程序阶段、具体工作、未包含事项及另行委托方式。", "办理一审诉讼代理；二审、再审和执行需另行约定。"))
    lawyer = form.use(text("lawyer", "经办律师", "填写实际经办律师，多名以顿号分隔。", "赵某"))
    term = form.use(narrative("term", "委托期限", "填写开始条件、到期日或终止事件。", "本合同生效之日起至约定的一审程序终结，结算及移交事项按下文办理。"))
    form.paragraph(f"经办律师：{lawyer}\n委托期限：{term}")
    form.section("二、双方权利与义务", narrative("duties", "双方权利义务", "结合委托约定真实材料提供、勤勉服务、告知、保密及联系义务，不承诺案件必然结果。", "甲方按约提供真实完整材料并及时告知变化；乙方依法勤勉办理并通报重要进展，对委托信息履行保密义务；案件结果受事实、证据及适用法律影响。"))

    form.heading("三、收费项目、方式与标准")
    mode = form.use(text("feeMode", "收费方式", "填写计时、按件（整案/分阶段）、风险代理或混合收费。", "按件分阶段收费"))
    form.paragraph(f"收费方式：{mode}")
    fee_items(form)
    total = form.use(amount("fixedTotal", "确定费用合计（元）", "填写双方确认的确定费用合计；尚未触发的风险费用不先并入，二者关系另列。", "10000.00"))
    form.paragraph(f"确定费用合计：人民币 {total} 元（大写：{{{{cnAmount fixedTotal}}}}）。")
    form.section("价税口径", narrative("taxTerms", "含税或不含税口径", "明确各金额是否含税，税率与税额以适用税务规则和实际票面为准。", "上述确定费用为含税价；开票类型和票面项目由双方核对。"))
    risk_terms(form)

    form.heading("四、付款与结算")
    installments = list_field("installments", "付款安排", "逐期记录金额、到期日或触发事件，避免同一费用重复列入。", [
        text("stage", "期次或阶段", "如首期、一审庭审后、结案结算。", "首期"),
        amount("amount", "本期金额（元）", "填写本期确定应付人民币金额。", "10000.00"),
        narrative("due", "到期日或触发条件", "写明可核实的日期、事件及付款期限；尚未确定的费用另行核算。", "合同签署后按双方填写的具体到期日支付。"),
    ])
    form.use(installments)
    form.table(["期次或阶段", "金额（元）", "到期日或触发条件"], [36, 32, 88], [
        ("{{#each installments}}", "", ""), ("{{stage}}", "{{amount}}", "{{due}}"), ("{{/each}}", "", ""),
    ])
    bank_details(form)
    form.section("代付费用及差旅安排", narrative("disbursements", "代付和差旅", "区分律师服务费与诉讼/仲裁/鉴定/公证等代付款；异地办案差旅概算经双方协商一致并签字确认，确需变更时事先取得委托人书面同意，列明凭证和结算方式。", "诉讼、鉴定等第三方费用由甲方依凭证支付；需乙方代付时另列清单。异地差旅概算由双方协商一致并签字确认，确需变更时事先取得甲方书面同意，依有效凭证结算。"))
    form.section("发票安排", narrative("fapiaoTerms", "开票资料和时间", "填写开票抬头、税号（适用时）、项目和开票时间，不把账单当作税务发票。", "乙方统一收费并依法出具合法票据；甲方另行提供经核对的开票抬头、纳税人识别号及接收信息。"))
    form.section("五、变更、解除及结算", narrative("changeAndTermination", "变更和解除结算", "约定变更方式、已完成工作的结算、未发生费用退还及材料交接；不得预设无效的不退款条款。", "收费项目或标准变更须事先取得甲方书面同意；解除时双方根据约定、已完成工作和费用支出核对结算并办理材料交接。"))
    form.section("六、争议解决与其他约定", narrative("disputeResolution", "争议解决", "协商选择明确、合法有效的争议解决方式；仲裁与诉讼勿并列约定为不明选择。", "双方先行协商；协商不成时按双方核对并填写的争议解决条款处理。"))
    form.optional_paragraph(narrative("otherTerms", "补充约定和附件", "填写补充约定及作为合同组成部分的附件。", "收费明细和付款计划为本合同附件。", False), "补充约定及附件：{}")
    effective = form.use(narrative("effectiveTerms", "生效和份数", "填写双方约定的生效条件、合同份数及持有人。", "双方签名或盖章后生效，一式两份，双方各执一份。"))
    form.paragraph(effective)
    signature(form, "甲方签署人", "clientSigner")
    client_date = form.use(text("clientDate", "甲方签署日期", "填写甲方实际签署日期。", "2026年12月6日"))
    form.paragraph(f"签署日期：{client_date}", "LexorderSignature")
    signature(form, "乙方签署人（盖章）", "firmSigner")
    firm_date = form.use(text("firmDate", "乙方签署日期", "填写乙方实际签署日期。", "2026年12月6日"))
    form.paragraph(f"签署日期：{firm_date}", "LexorderSignature")
    return form


def fee_confirmation():
    form = Form(
        "fee-confirmation", "收费确认书", "在原委托合同下确认收费项目、确定金额、风险费用核算依据及付款和开票安排。",
        SOURCES, notes=[
            "本模板为双方核对收费约定的草稿，不是税务发票、收款证明或新的风险代理授权。",
            "填写的费用、分期和总额由双方核对；不得把已开票金额当然认定为已收款。",
            "风险代理另签专门书面合同；所有环节合计费用按最终实现债权或减免债务金额与现行限额核对，判决额不当然等于最终实现额。",
            "2006办法第十三条的30%不得作为当前统一上限。2021意见第（六）项采用最终实现债权或者减免债务金额分段计算，抵触规定依第（十六）项处理。",
            "2026-12-06核对：律师法2026年修正本自2026年9月1日起施行，统一受托、书面委托合同及统一收费对应第二十八条；异地办案差旅概算及变更的书面同意依2006办法第二十条。",
            "2021意见全文按会宁县司法局官方转载核对；司法部原发布链接为 https://www.moj.gov.cn/pub/sfbgwapp/zwgk/tzggApp/202203/t20220324_451433.html ，本次未能直接读取该原页。",
            "若本次变更收费，应依2006办法第十七条事先取得委托人书面同意；保留原合同及变更记录。",
            "示例均为虚构。所在地指引、税率和票面字段的适用情形待核，不自动填写税率或代理比例。",
        ],
    )
    form.title("收费确认书")
    form.paragraph("双方就下列委托事项的费用、付款及票据安排进行核对。本书与原委托合同及明确列入的附件共同记录双方收费约定。")
    for key, label, example in (
        ("confirmationNumber", "确认书编号", "示例收费确认〔2026〕001号"),
        ("contractNumber", "原委托合同编号", "示例律委字〔2026〕001号"),
        ("clientName", "委托人", "示例委托人"),
        ("firmName", "律师事务所", "示例律师事务所"),
        ("caseName", "案件或委托事项", "示例买卖合同纠纷"),
        ("feeMode", "收费方式", "按件分阶段收费"),
    ):
        value = form.use(text(key, label, f"填写经双方核对的{label}。", example))
        form.paragraph(f"{label}：{value}")
    form.optional_paragraph(text("caseNumber", "案号", "填写已有案号；尚无案号时留空。", "（2026）某0101民初123号", False), "案号：{}")
    form.heading("一、本次确认的服务费用")
    fee_items(form)
    confirmed = form.use(amount("confirmedAmount", "本次确定费用合计（元）", "填写本次确定应收费用合计，包含本次已核实的风险费用；未触发的费用不先计收。", "10000.00"))
    form.paragraph(f"本次确定费用合计：人民币 {confirmed} 元（大写：{{{{cnAmount confirmedAmount}}}}）。")
    form.section("价税及费用口径", narrative("taxTerms", "价税与费用口径", "写明是否含税、是否包含代付费用及本次与累计应收的关系。", "上述金额为本次含税服务费，不含诉讼等第三方费用；不重复计入此前已确认的应收。"))
    form.section("计时、分阶段或风险费用核算依据", narrative("calculation", "计算过程及依据", "按实际模式写工时×费率、阶段完成情况或回款/判决依据、基数和分段比例；明确已结算的费用。", "本次为合同约定的一审固定费用；本期不存在按结果计算的费用。"))
    form.optional_paragraph(narrative("riskContract", "风险代理合同及告知情况", "如适用，填写专门书面合同编号、已告知的范围、最高金额及风险承担。", "不采用风险代理。", False), "风险代理资料：{}")

    form.heading("二、实收核对与付款安排")
    received = form.use(amount("receivedAmount", "已实际收到并归属本次的金额（元）", "仅填写已核对到账并明确归属本次费用的款项；无则填0，开票不等于收款。", "0.00"))
    remaining = form.use(amount("remainingAmount", "本次尚应支付（元）", "按本次应收减去明确归属本次的实收核对，不能用票面金额抵减。", "10000.00"))
    form.paragraph(f"已实际收到并归属本次费用：人民币 {received} 元。\n本次尚应支付：人民币 {remaining} 元（大写：{{{{cnAmount remainingAmount}}}}）。")
    form.section("付款期限和方式", narrative("paymentTerms", "付款安排", "填写到期日、分期或触发条件，及备注中的案件/账单编号。", "按双方填写的具体到期日汇入下列律师事务所账户，附言注明案件或合同编号。"))
    bank_details(form)

    form.heading("三、开票信息与资料")
    for key, label, example, required in (
        ("fapiaoTitle", "开票抬头", "示例委托人", True),
        ("taxNumber", "纳税人识别号（适用时）", "由委托人提供并核对", False),
        ("fapiaoItem", "开票项目", "法律服务费（以实际开票分类为准）", True),
        ("fapiaoDelivery", "发票接收方式", "由委托人提供的接收渠道", True),
    ):
        descriptor = text(key, label, "按实际纳税人和票种要求填写；未确定的信息先核对。", example, required)
        if required:
            value = form.use(descriptor)
            form.paragraph(f"{label}：{value}")
        else:
            form.optional_paragraph(descriptor, label + "：{}")
    form.section("四、差异与补充约定", narrative("differences", "差异和调整", "记录已收、已开票、应收差异及处理安排；无差异也请明确写无。", "本次无其他调整；税务发票和实收记录按实际发生情况分别登记。"))
    signature(form, "委托人签署人", "clientSigner")
    client_date = form.use(text("clientDate", "委托人签署日期", "填写实际签署日期。", "2026年12月6日"))
    form.paragraph(f"签署日期：{client_date}", "LexorderSignature")
    signature(form, "律所签署人（盖章）", "firmSigner")
    firm_date = form.use(text("firmDate", "律所签署日期", "填写实际签署日期。", "2026年12月6日"))
    form.paragraph(f"签署日期：{firm_date}", "LexorderSignature")
    return form


def build():
    engagement_agreement().save()
    fee_confirmation().save()


if __name__ == "__main__":
    build()

