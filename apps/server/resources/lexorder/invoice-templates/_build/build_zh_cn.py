"""Rebuild the Chinese service-bill template with Python 3 and python-docx 1.2.

This template uses Lexorder P4's {{#each}} table rows. It is rendered by
billing/invoice-template.ts, not by the upstream Jinja-style Word editor.
Only this script's zh-CN.docx output is written.
"""

from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Mm, Pt, RGBColor


DIRECTORY = Path(__file__).resolve().parents[1]


def fonts(style, name, size):
    style.font.name = name
    style.font.size = Pt(size)
    rfonts = style.element.get_or_add_rPr().get_or_add_rFonts()
    for role in ("ascii", "hAnsi", "eastAsia", "cs"):
        rfonts.set(qn("w:" + role), name)
    for theme in ("asciiTheme", "hAnsiTheme", "eastAsiaTheme", "cstheme"):
        rfonts.attrib.pop(qn("w:" + theme), None)


def paragraph(document, text, *, size=None, bold=False, align=None):
    item = document.add_paragraph()
    if align is not None:
        item.alignment = align
    run = item.add_run(text)
    run.bold = bold
    if size:
        run.font.size = Pt(size)
    return item


def row(table, cells, widths, *, header=False):
    result = table.add_row()
    if header:
        result._tr.get_or_add_trPr().append(OxmlElement("w:tblHeader"))
    for index, (cell, text, width) in enumerate(zip(result.cells, cells, widths)):
        cell.width = Mm(width)
        item = cell.paragraphs[0]
        item.paragraph_format.first_line_indent = Pt(0)
        item.paragraph_format.space_after = Pt(5)
        item.paragraph_format.space_before = Pt(5)
        item.alignment = WD_ALIGN_PARAGRAPH.RIGHT if index == 2 else WD_ALIGN_PARAGRAPH.LEFT
        run = item.add_run(text)
        run.bold = header
        run.font.size = Pt(10.5)
        if header:
            shading = OxmlElement("w:shd")
            shading.set(qn("w:fill"), "F1F1F1")
            cell._tc.get_or_add_tcPr().append(shading)
    return result


def build():
    document = Document()
    section = document.sections[0]
    section.page_width = Mm(210)
    section.page_height = Mm(297)
    section.top_margin = section.bottom_margin = Mm(23)
    section.left_margin = section.right_margin = Mm(25)
    fonts(document.styles["Normal"], "宋体", 11)
    document.styles["Normal"].paragraph_format.line_spacing = 1.15
    document.styles["Normal"].paragraph_format.space_after = Pt(7)
    for style_name in ("Header", "Footer"):
        fonts(document.styles[style_name], "宋体", 9)
    document.core_properties.title = "中文法律服务账单模板"
    document.core_properties.author = "律迹"
    document.core_properties.created = document.core_properties.modified = datetime(2026, 12, 6, tzinfo=timezone.utc)

    head = paragraph(document, "{{firmName}}", size=17, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER)
    head.paragraph_format.keep_with_next = True
    title = paragraph(document, "法律服务账单", size=19, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER)
    title.paragraph_format.keep_with_next = True
    paragraph(document, "账单编号：{{number}}\n账单日期：{{date}}")
    paragraph(document, "委托人：{{clientName}}\n联系地址：{{clientAddress}}")
    paragraph(document, "案件或委托事项：{{caseName}}")
    paragraph(document, "结算币种：{{currency}}。以下列示本次法律服务费用。")

    table = document.add_table(rows=0, cols=3)
    table.style = "Table Grid"
    table.autofit = False
    widths = (33, 91, 36)
    for column, width in zip(table.columns, widths):
        column.width = Mm(width)
    row(table, ("服务日期", "服务明细", "金额"), widths, header=True)
    # P4 recognizes marker rows by their complete text; cells two and three stay empty.
    row(table, ("{{#each lines}}", "", ""), widths)
    row(table, ("{{date}}", "{{description}}", "{{amount}}"), widths)
    row(table, ("{{/each}}", "", ""), widths)

    total = paragraph(document, "本次费用合计：{{totalAmount}}", bold=True, align=WD_ALIGN_PARAGRAPH.RIGHT)
    total.paragraph_format.space_before = Pt(10)
    total.paragraph_format.keep_with_next = True
    paragraph(document, "金额大写：{{uppercaseAmount}}")
    paragraph(document, "收款账户", bold=True)
    paragraph(document, "户名：{{accountName}}\n开户行：{{bankName}}\n账号：{{bankAccount}}")
    note = paragraph(document, "请按双方收费约定付款并注明案件或账单编号。本单为法律服务账单，税务发票和实收记录另行登记。", size=10)
    note.runs[0].font.color.rgb = RGBColor.from_string("555555")
    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    footer.add_run("法律服务账单")

    archive = BytesIO()
    document.save(archive)
    DIRECTORY.mkdir(parents=True, exist_ok=True)
    with ZipFile(archive) as source, ZipFile(DIRECTORY / "zh-CN.docx", "w", ZIP_DEFLATED) as result:
        for name in sorted(source.namelist()):
            result.writestr(ZipInfo(name), source.read(name), compress_type=ZIP_DEFLATED)


if __name__ == "__main__":
    build()
