"""Build a self-contained preview of the existing storefront."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]


def embed_images(rows):
    urls = sorted({url for row in rows for url in row.get("product_images", [])})
    images = {}
    for url in urls:
        parsed = urlsplit(url)
        if parsed.scheme != "https" or parsed.hostname != "landmaschinenshop.tagex.de":
            raise ValueError(f"Unexpected product image source: {url}")
        cached = ROOT / "scripts" / "preview-assets" / (hashlib.sha256(url.encode()).hexdigest() + ".jpg")
        if cached.is_file():
            images[url] = "data:image/jpeg;base64," + base64.b64encode(cached.read_bytes()).decode("ascii")
            continue
        with urlopen(url, timeout=20) as response:
            mime = response.headers.get_content_type()
            if mime not in {"image/jpeg", "image/png", "image/webp"}:
                raise ValueError(f"Unexpected product image format: {mime}")
            images[url] = f"data:{mime};base64," + base64.b64encode(response.read()).decode("ascii")
    print(f"Embedded {len(images)} product images for {len(rows)} catalog rows")
    return images


def build(catalog_path, preview_path, *, include_product_images=False):
    rows = json.loads(catalog_path.read_text(encoding="utf-8"))
    if not isinstance(rows, list) or not rows:
        raise ValueError("The preview requires a non-empty catalog")
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    embedded = json.dumps(rows, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    marker = "<script>"
    fetch = "fetch('catalog.json')"
    embedded_tag = '<script type="application/json" id="embedded-catalog">'
    if html.count(marker) != 1:
        raise ValueError("The storefront script entry point has changed")
    if html.count(embedded_tag) == 1:
        before, rest = html.split(embedded_tag, 1)
        _, after = rest.split("</script>", 1)
        html = before + embedded_tag + embedded + "</script>" + after
    elif html.count(fetch) == 1:
        html = html.replace(marker, embedded_tag + embedded + "</script>" + marker)
        html = html.replace(fetch, "Promise.resolve({ok:true,json:()=>JSON.parse(document.getElementById('embedded-catalog').textContent)})")
    else:
        raise ValueError("The storefront catalog entry point has changed")
    if include_product_images:
        image_json = json.dumps(embed_images(rows), separators=(",", ":")).replace("<", "\\u003c")
        image_tag = '<script type="application/json" id="embedded-product-images">' + image_json + "</script>"
        html = html.replace(marker, image_tag + marker, 1)
        catalog = "JSON.parse(document.getElementById('embedded-catalog').textContent)"
        html = html.replace(catalog, """(() => {
  const images = JSON.parse(document.getElementById('embedded-product-images').textContent);
  return """ + catalog + """.map(row => ({
    ...row,
    product_images: (row.product_images || []).map(url => images[url])
  }));
})()""", 1)
    for name, mime in (("logo.png", "image/png"), ("forside.jpg", "image/jpeg"),
                       ("forside-da.png", "image/png"), ("forside-en.png", "image/png"),
                       ("agritrack-specialist-logo.webp", "image/webp")):
        data = base64.b64encode((ROOT / name).read_bytes()).decode("ascii")
        html = html.replace(f'src="{name}"', f'src="data:{mime};base64,{data}"')
    preview_path.parent.mkdir(parents=True, exist_ok=True)
    preview_path.write_text(html, encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("catalog", type=Path)
    parser.add_argument("preview", type=Path)
    parser.add_argument("--embed-product-images", action="store_true")
    args = parser.parse_args()
    build(args.catalog, args.preview, include_product_images=args.embed_product_images)
