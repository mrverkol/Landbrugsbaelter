import json
from pathlib import Path
from urllib.parse import urljoin, urlsplit

def walk(obj):
    if isinstance(obj, list):
        for item in obj:
            yield from walk(item)
    elif isinstance(obj, dict):
        types = obj.get("@type", [])
        if isinstance(types, str):
            types = [types]
        if "Product" in types:
            yield obj
        for value in obj.values():
            if isinstance(value, (list, dict)):
                yield from walk(value)

def images(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, list):
        for item in value:
            yield from images(item)
    elif isinstance(value, dict):
        yield from images(value.get("contentUrl") or value.get("url"))

root = Path("output")
raw = {str(r["tagex_id"]): r for r in json.loads((root/"tagex_raw.json").read_text(encoding="utf-8"))}
rows = json.loads((root/"catalog.json").read_text(encoding="utf-8"))
for row in rows:
    source = raw.get(str(row["tagex_id"]), {})
    candidates = []
    for product in walk(source.get("structured_data", [])):
        for img in images(product.get("image")):
            url = urljoin(row["source_url"], img)
            u = urlsplit(url)
            if u.scheme == "https" and (u.hostname == "tagex.de" or (u.hostname or "").endswith(".tagex.de")):
                candidates.append(url)
    if not candidates:
        for img in source.get("images", []):
            u = urlsplit(img)
            if u.scheme == "https" and u.hostname == "landmaschinenshop.tagex.de" and u.path.startswith("/media/image/") and "laufband" in u.path.lower() and u.path.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
                candidates.append(img)
    row["product_images"] = list(dict.fromkeys(candidates))
(root/"catalog.json").write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
print("Explicit product images:", sum(bool(r["product_images"]) for r in rows), "/", len(rows))
