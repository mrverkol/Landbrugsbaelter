"""Build a self-contained preview of the existing storefront."""
import argparse
import base64
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def build(catalog_path, preview_path):
    rows = json.loads(catalog_path.read_text(encoding="utf-8"))
    if not isinstance(rows, list) or not rows:
        raise ValueError("The preview requires a non-empty catalog")
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    embedded = json.dumps(rows, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    marker = "<script>"
    fetch = "fetch('catalog.json')"
    if html.count(marker) != 1 or html.count(fetch) != 1:
        raise ValueError("The storefront catalog entry point has changed")
    html = html.replace(marker, '<script type="application/json" id="embedded-catalog">' + embedded + "</script>" + marker)
    html = html.replace(fetch, "Promise.resolve({ok:true,json:()=>JSON.parse(document.getElementById('embedded-catalog').textContent)})")
    for name, mime in (("logo.png", "image/png"), ("forside.jpg", "image/jpeg")):
        data = base64.b64encode((ROOT / name).read_bytes()).decode("ascii")
        html = html.replace(f'src="{name}"', f'src="data:{mime};base64,{data}"')
    preview_path.parent.mkdir(parents=True, exist_ok=True)
    preview_path.write_text(html, encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("catalog", type=Path)
    parser.add_argument("preview", type=Path)
    args = parser.parse_args()
    build(args.catalog, args.preview)
