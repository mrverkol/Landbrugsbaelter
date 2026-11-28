import json, re
from pathlib import Path
from collections import defaultdict

WIDTH_TOLERANCE_MM = 3

def width_mm(spec):
    return spec["width_mm"] if "width_mm" in spec else spec["width_in"] * 25.4

def product_key(product):
    return product["manufacturer"].casefold(), str(product["manufacturer_number"]).strip()

def main():
    root=Path("output")
    products=json.loads((root/"tagex_products.json").read_text(encoding="utf-8"))
    specs=json.loads(Path("data/trackman_specs.json").read_text(encoding="utf-8"))
    for filename in ("tagex_brochure_specs.json","tagex_metric_specs.json"):
        specs.extend(json.loads((Path("data")/filename).read_text(encoding="utf-8")))
    index=defaultdict(list)
    for s in specs:
        index[(s.get("manufacturer","Trackman").casefold(),s["number"])].append(s)
    supplier_rows = len(products)
    supplier_ids = {str(p["tagex_id"]) for p in products}
    supplier_widths = defaultdict(list)
    for product in products:
        supplier_widths[product_key(product)].append(product["width_mm"])
    # Catalog-only size variants remain visible with no assumed price or stock.
    for key, variants in index.items():
        unmatched_widths = sorted({
            round(width_mm(spec)) for spec in variants
            if not any(abs(width_mm(spec) - width) <= WIDTH_TOLERANCE_MM
                       for width in supplier_widths[key])
        })
        for width in unmatched_widths:
            spec = min(variants, key=lambda candidate: abs(width_mm(candidate) - width))
            products.append({"tagex_id": "catalog:" + key[0] + ":" + key[1] + ":" + str(width),
                "manufacturer": spec.get("manufacturer", "Trackman"), "manufacturer_number": key[1],
                "width_mm": width, "price_eur": None, "availability": "unknown", "weight_kg": None,
                "source_url": "", "images": [], "fitment_source": [], "comparison_numbers": []})
    emitted_ids = {str(p["tagex_id"]) for p in products}
    if not supplier_ids <= emitted_ids or len(emitted_ids) != len(products):
        raise ValueError("Catalog must preserve every supplier ID and contain no duplicate IDs")
    supplier_count = len({product_key(p) for p in products[:supplier_rows]})
    matched=set()
    review=[]
    for p in products:
        number=str(p["manufacturer_number"]).strip()
        key=(p["manufacturer"].casefold(),number)
        candidates=index.get(key,[])
        valid=[s for s in candidates if abs(width_mm(s) - p["width_mm"]) <= WIDTH_TOLERANCE_MM]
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
    report={"supplier_rows":supplier_rows,"supplier_unique_ids":len(supplier_ids),"supplier_unique_numbers":supplier_count,"technical_source_rows":len(specs),"catalog_only_rows":len(products)-supplier_rows,"catalog_records":len(products),"matched_records":sum(bool(p["technical_specs"]) for p in products),"matched_numbers":sorted(matched),"unmatched_manufacturer_numbers":sorted(set(index)-matched),"review":review}
    for name,data in [("catalog.json",products),("technical_review.json",report)]:
        (root/name).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False))
if __name__=="__main__":
    main()
