"""Create the wholly fictional judgment and service record used by the practice flow."""
import argparse
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle


def build():
    parser = argparse.ArgumentParser()
    parser.add_argument("--font", default="C:/Windows/Fonts/simsun.ttc")
    args = parser.parse_args()
    pdfmetrics.registerFont(TTFont("TrialChinese", args.font, subfontIndex=0))
    output = Path(__file__).resolve().parents[2] / "apps/server/resources/lexorder/samples/trial-case/材料"
    output.mkdir(parents=True, exist_ok=True)
    body = ParagraphStyle("body", fontName="TrialChinese", fontSize=11, leading=20, spaceAfter=12, wordWrap="CJK")
    title = ParagraphStyle("title", parent=body, fontSize=20, leading=28, alignment=TA_CENTER, spaceAfter=20)
    warning = ParagraphStyle("warning", parent=body, textColor=colors.HexColor("#884d26"), alignment=TA_CENTER)
    small = ParagraphStyle("small", parent=body, fontSize=9, leading=16, textColor=colors.HexColor("#586c75"))

    def paragraph(text, style=body):
        return Paragraph(escape(text).replace("\n", "<br/>"), style)

    def document(name, heading, content):
        path = output / name
        doc = SimpleDocTemplate(str(path), pagesize=A4, rightMargin=56, leftMargin=56, topMargin=46, bottomMargin=52,
                                title=heading, author="Lexorder synthetic practice", subject="所有主体、法院和案件均为虚构，不具司法或送达效力")
        def footer(canvas, _doc):
            canvas.setFont("TrialChinese", 9)
            canvas.setFillColor(colors.HexColor("#586c75"))
            canvas.drawString(56, 30, "仅供律迹功能演练；不存在真实案件、司法文书、签名或印章。")
            canvas.drawRightString(A4[0] - 56, 30, str(_doc.page))
        doc.build([paragraph("合成演练材料，无真实案件", warning), paragraph(heading, title), *content], onFirstPage=footer, onLaterPages=footer)
        print(path.name)

    document("06-民事判决书（合成）.pdf", "民事判决书（合成）", [
        paragraph("合成演练法院（不存在）\n（2026）合成民初0001号（演练编号）"),
        paragraph("原告：合成甲方贸易有限公司（虚构）。\n被告：合成乙方科技有限公司（虚构）。\n案由：买卖合同纠纷。审级：一审。"),
        paragraph("合成事实：双方于2026年9月10日签订设备买卖合同，总价人民币120,000元；货物于9月20日交付。付款记录记载累计支付80,000元，演练未付余额40,000元。以上均对应随包五份合成材料，不涉及现实交易。"),
        paragraph("合成主文：为演练文书核对，设定被告应向原告支付设备价款人民币40,000元。本段没有司法效力，不能用于实际执行或收费。"),
        paragraph("程序设定：可上诉的一审普通民事程序；双方均在中国内地有住所。本样例未设定小额终审、涉外送达或其他特殊期限。实际期间须由律师结合本案确认事实、文书说明和所选规则版本核对。"),
        paragraph("合成判决日期：2026年12月1日。\n合成审判角色，无真实法官、书记员、签名或法院印章。"),
        paragraph("核对要点：判决日期不是送达日期。请另看07号送达回证，不能仅凭收到短信的日期登记上诉期限。", small),
    ])

    rows = [[paragraph("项目"), paragraph("合成记录")],
            [paragraph("案号"), paragraph("（2026）合成民初0001号（演练编号）")],
            [paragraph("送达文书"), paragraph("民事判决书，合成判决日期2026年12月1日")],
            [paragraph("受送达人"), paragraph("合成乙方科技有限公司（虚构）")],
            [paragraph("送达方式"), paragraph("直接送达")],
            [paragraph("实际送达日期"), paragraph("2026年12月7日")],
            [paragraph("签收角色"), paragraph("合成签收角色；无真实签名或印章")]]
    table = Table(rows, colWidths=[110, A4[0] - 222], hAlign="LEFT")
    table.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#edf5f2")),
                               ("GRID", (0, 0), (-1, -1), 0.6, colors.HexColor("#c5d5d2")), ("LEFTPADDING", (0, 0), (-1, -1), 10),
                               ("RIGHTPADDING", (0, 0), (-1, -1), 10), ("TOPPADDING", (0, 0), (-1, -1), 8), ("BOTTOMPADDING", (0, 0), (-1, -1), 2)]))
    document("07-送达回证（合成）.pdf", "送达回证（合成）", [
        paragraph("合成演练法院（不存在）。本表仅说明虚构演练中的送达事实，不具送达或证明效力。"), table, Spacer(1, 14),
        paragraph("配套演练短信未写明实际送达日期。请保持短信原文，将本表中的日期补入本案送达记录，再根据已核实记录重新计算；只有服务端返回日历项编号后才表示实际登记。"),
        paragraph("演练短信原文：\n【合成演练法院】（2026）合成民初0001号，现向你直接送达民事判决书，请查收。此为合成演练短信，实际送达日期请核对送达回证。", small),
    ])


if __name__ == "__main__":
    build()
