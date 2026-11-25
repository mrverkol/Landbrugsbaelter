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
    # Preserve catalog-only products without inventing supplier prices or stock.
    existing={(p["manufacturer"].casefold(),str(p["manufacturer_number"]).strip()) for p in products}
    for key, variants in index.items():
        if key in existing:
            continue
        for width in sorted({round(s.get("width_mm",s.get("width_in",0)*25.4)) for s in variants}):
            s=variants[0]
            products.append({"tagex_id":"catalog:"+key[0]+":"+key[1]+":"+str(width),
                "manufacturer":s.get("manufacturer","Trackman"),"manufacturer_number":key[1],
                "width_mm":width,"price_eur":None,"availability":"unknown","weight_kg":None,
                "source_url":"","images":[],"fitment_source":[],"comparison_numbers":[]})
    supplier_count=len(existing)
    matched=set()
    review=[]
    for p in products:
        number=str(p["manufacturer_number"]).strip()
        key=(p["manufacturer"].casefold(),number)
        candidates=index.get(key,[])
        valid=[s for s in candidates if abs((s["width_mm"] if "width_mm" in s else s["width_in"]*25.4)-p["width_mm"])<=3]
        expanded=[]
        for s in valid:
            vehicle=s["vehicle"]
            parts=vehicle.split("/")
            # Only split explicit full model identifiers, never abbreviated ranges.
            if len(parts)>1 and all(re.fullmatch(r"[A-Za-z]*\d+[A-Za-z]+",x.strip()) for x in parts):
                expanded.extend(dict(s,vehicle=x.strip(),vehicle_group=vehicle) for x in parts)
            else:
                expanded.append(s)
        valid=expanded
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
        series=" / ".join(sorted({s["series"] for s in valid if s.get("series")}))
        p["title_da"]=f'Gummibælte {p["manufacturer"]} {series} {number} – {p["width_mm"]:g} mm'.replace("  "," ")
    report={"supplier_unique_numbers":supplier_count,"catalog_records":len(products),"matched_records":sum(bool(p["technical_specs"]) for p in products),"matched_numbers":sorted(matched),"unmatched_manufacturer_numbers":sorted(set(index)-matched),"review":review}
    for name,data in [("catalog.json",products),("technical_review.json",report)]:
        (root/name).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False))
if __name__=="__main__":
    main()
