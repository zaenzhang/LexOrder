"""Build apps/server/resources/lexorder/court-code-table-2015.json from the Supreme People's Court code table.

Source: 《各级法院代字表》, the annex to the Supreme People's Court notice on court codes for case numbers (2015),
https://www.court.gov.cn/upload/file/2015/07/10/21/18/20150710211846_21560.docx
Usage: python -I scripts/lexorder/build-court-code-table.py <path to the downloaded .docx>
"""
import hashlib, json, re, sys, zipfile
from pathlib import Path

SOURCE = "https://www.court.gov.cn/upload/file/2015/07/10/21/18/20150710211846_21560.docx"
OUT = Path(__file__).resolve().parents[2] / "apps/server/resources/lexorder/court-code-table-2015.json"

def main(path: str) -> None:
    raw = Path(path).read_bytes()
    xml = zipfile.ZipFile(path).read("word/document.xml").decode("utf-8")
    rows = re.findall(r"<w:tr[ >].*?</w:tr>", xml, flags=re.S)
    courts, seen = [], set()
    for row in rows[1:]:
        cells = ["".join(re.findall(r"<w:t[^>]*>([^<]*)</w:t>", cell)).strip()
                 for cell in re.findall(r"<w:tc>.*?</w:tc>", row, flags=re.S)]
        if len(cells) < 5 or not cells[0] or not cells[1]:
            raise SystemExit(f"unexpected row: {cells}")
        name, code, region, _region_name, kind = cells[:5]
        if code in seen:
            raise SystemExit(f"duplicate court code: {code}")
        seen.add(code)
        if region and not re.fullmatch(r"\d{6}", region):
            raise SystemExit(f"unexpected region code: {cells}")
        courts.append({"name": name, "courtCode": code, "regionCode": region or None, "type": int(kind) if kind else None})
    OUT.write_text(json.dumps({
        "title": "各级法院代字表（最高人民法院，2015年）",
        "sourceUrl": SOURCE,
        "sourceSha256": hashlib.sha256(raw).hexdigest(),
        "notes": [
            "名称和代字按2015年发布的原表收录，未逐项核对此后的增设、撤并和更名。",
            "type 为原表的法院类型编号（1至7），含义见原表说明。",
        ],
        "courts": courts,
    }, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(len(courts), OUT)

if __name__ == "__main__":
    main(sys.argv[1])
