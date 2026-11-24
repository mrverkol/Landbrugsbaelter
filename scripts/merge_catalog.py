import json, re
from pathlib import Path
from collections import defaultdict

def main():
    root=Path("output")
    products=json.loads((root/"tagex_products.json").read_text(encoding="utf-8"))
    specs=json.loads(Path("data/trackman_specs.json").read_text(encoding="utf-8"))
    for filename in ("tagex_brochure_specs.json","tagex_metric_specs.json"):
        specs.extend(json.loads((Path("data")/filename).read_text(encoding="utf-8")))
    index=defaultdict(list)
    for s in specs:
        index[(s.get("manufacturer","Trackman").casefold(),s["number"])].append(s)
    matched=set()
    review=[]
    for p in products:
        number=str(p["manufacturer_number"]).strip()
        key=(p["manufacturer"].casefold(),number)
        candidates=index.get(key,[])
        valid=[s for s in candidates if abs((s["width_mm"] if "width_mm" in s else s["width_in"]*25.4)-p["width_mm"])<=3]
        p["technical_specs"]=valid
        p["trackman_specs"]=[s for s in valid if "width_in" in s]
        p["technical_review"]=[]
        if candidates and not valid:
            p["technical_review"].append("Width mismatch")
        if valid:
            matched.add(key)
            if len({s["ship_weight_lb"] for s in valid if "ship_weight_lb" in s})>1:
                p["technical_review"].append("Catalog shipping weights differ")
            if any("conflict" in s.get("note","").lower() for s in valid):
                p["technical_review"].append("Reinforcement layer count conflict")
        if p["technical_review"]:
            review.append({"tagex_id":p["tagex_id"],"number":number,"issues":p["technical_review"]})
        p["title_da"]=f'Gummibælte {p["manufacturer"]} {number} – {p["width_mm"]:g} mm'
    report={"supplier_records":len(products),"matched_records":sum(bool(p["technical_specs"]) for p in products),"matched_numbers":sorted(matched),"unmatched_manufacturer_numbers":sorted(set(index)-matched),"review":review}
    for name,data in [("catalog.json",products),("technical_review.json",report)]:
        (root/name).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False))
if __name__=="__main__":
    main()
