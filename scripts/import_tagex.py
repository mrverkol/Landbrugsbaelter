import json, re, time
from pathlib import Path
from urllib.parse import parse_qs, urljoin, urlsplit, urlunsplit
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry
from bs4 import BeautifulSoup

BASE = "https://landmaschinenshop.tagex.de/gummilaufbaender/"
HOST = urlsplit(BASE).netloc
session = requests.Session()
session.mount("https://", HTTPAdapter(max_retries=Retry(
    total=2, backoff_factor=1, status_forcelist=(429, 500, 502, 503, 504)
)))
session.headers["User-Agent"] = "ScandiTrade-Authorized-CatalogImport/0.1"
def get(url):
    if urlsplit(url).netloc != HOST:
        raise ValueError("Unexpected host")
    time.sleep(2)
    r = session.get(url, timeout=40)
    r.raise_for_status()
    if urlsplit(r.url).netloc != HOST:
        raise ValueError("Unexpected redirect")
    return BeautifulSoup(r.text, "html.parser")

def get_product(ident, url):
    # Product identity is carried by the path. The listing's category query is incidental.
    parts = urlsplit(url)
    canonical_url = urlunsplit((parts.scheme, parts.netloc, parts.path, "", ""))
    soup = get(canonical_url)
    for tag in soup.select("script, style, nav, footer, header"):
        if tag.name == "script" and tag.get("type") == "application/ld+json":
            continue
        tag.decompose()
    structured = []
    for tag in soup.select('script[type="application/ld+json"]'):
        try:
            structured.append(json.loads(tag.get_text()))
        except ValueError:
            pass
    main = soup.select_one("main") or soup
    print("Fetched", ident, flush=True)
    return {
        "tagex_id": ident,
        "source_url": canonical_url,
        "title": soup.h1.get_text(" ", strip=True) if soup.h1 else None,
        "structured_data": structured,
        "source_text": main.get_text("\n", strip=True),
        "images": [urljoin(canonical_url, img["src"]) for img in main.select("img[src]")],
    }

def discover_products(first_page=BASE):
    listing_path = urlsplit(first_page).path
    products = {}
    page = last_page = 1
    while page <= last_page:
        url = first_page if page == 1 else first_page + "?p=" + str(page)
        soup = get(url)
        found = {}
        for anchor in soup.select("a[href]"):
            link = urljoin(url, anchor["href"])
            parts = urlsplit(link)
            if parts.netloc != HOST:
                continue
            if parts.path == listing_path and "paging--link" in anchor.get("class", []):
                for value in parse_qs(parts.query).get("p", []):
                    if value.isdecimal():
                        last_page = max(last_page, int(value))
            match = re.search(r"/gummilaufbaender/[^/]+/(\d+)/[^/]+", parts.path)
            if match:
                found[match.group(1)] = link
        if not found or not found.keys() - products.keys():
            raise RuntimeError(f"Listing page {page} returned no new products")
        print("Page", page, "products", len(found), flush=True)
        products.update(found)
        page += 1
    return products

def main():
    products = discover_products()
    if len(products) < 26:
        raise RuntimeError("Pagination not verified")
    rows = [get_product(ident, url) for ident, url in sorted(products.items())]
    out = Path("output")
    out.mkdir(exist_ok=True)
    (out/"tagex_raw.json").write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding="utf-8")
    print("Total",len(rows))
if __name__ == "__main__":
    main()
