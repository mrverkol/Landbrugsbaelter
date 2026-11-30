import json, re, unicodedata
from pathlib import Path
from decimal import Decimal
from collections import defaultdict

def normalize(row):
    t = unicodedata.normalize("NFKC", row["source_text"])
    def field(pattern, required=True):
        m = re.search(pattern, t)
        if not m and required:
            raise ValueError(f'{row["tagex_id"]}: missing {pattern}')
        return m.group(1).strip() if m else None
    title = field(r'Produktinformationen "([^"\n]+)"')
    desc = field(r'Produktinformationen "[^"\n]+"\n([^\n]+)')
    head, sep, refs = desc.partition("/")
    head = head.strip()
    maker = re.search(r'Gummilaufband\s*(Trackman|Trexell|TAGEX)',head,re.I)
    if not maker: raise ValueError(head)
    number = head.split()[-1]
    price_text = field(r'([\d.]+,\d{2})\s*€', False)
    price = Decimal(price_text.replace(".", "").replace(",", ".")) if price_text else None
    # Supplier-confirmed corrections, 2026-11-30; apply only to priced Trexell items.
    if price is not None and maker.group(1).casefold() == "trexell":
        price = {"9400268": Decimal("8429"), "9400278": Decimal("7465")}.get(number, price)
    width = field(r'Breite:\s*([\d.,]+)\s*mm')
    weight = field(r'Gewicht:\s*([\d.,]+)\s*kg',False)
    fit = field(r'Passend zu Marke:\s*([^\n]+)')
    status = "contact" if "Jetzt Kontakt mit uns aufnehmen" in t else "available" if "Sofort versandfertig" in t else "unknown"
    return dict(tagex_id=row["tagex_id"],source_url=row["source_url"],source_title=title,manufacturer=maker.group(1),manufacturer_number=number,source_description=desc,comparison_numbers=[x.strip() for x in re.sub(r'^\s*Vergleichs-Nr\.:\s*','',refs).split(",") if x.strip()],fitment_source=[x.strip() for x in fit.split(",") if x.strip()],width_mm=float(width.replace(",",".")),weight_kg=float(weight.replace(",",".")) if weight else None,price_eur=float(price) if price is not None else None,availability=status,images=row["images"])

def main():
    root=Path("output")
    raw=json.loads((root/"tagex_raw.json").read_text(encoding="utf-8"))
    rows=[normalize(r) for r in raw]
    if len({r["tagex_id"] for r in rows}) != len(rows):
        raise ValueError("Duplicate supplier IDs")
    groups=defaultdict(list)
    for r in rows:
        groups[(r["manufacturer"],r["manufacturer_number"],r["width_mm"])].append(r)
    review=[dict(manufacturer=k[0],manufacturer_number=k[1],width_mm=k[2],ids=[r["tagex_id"] for r in v],price_conflict=len({r["price_eur"] for r in v})>1) for k,v in groups.items() if len(v)>1]
    for name,data in [("tagex_products.json",rows),("duplicate_review.json",review)]:
        (root/name).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding="utf-8")
    print("Normalized",len(rows),"duplicate candidates",len(review))
if __name__=="__main__":
    main()
