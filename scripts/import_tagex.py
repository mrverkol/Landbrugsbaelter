import json, re, time
from pathlib import Path
from urllib.parse import urljoin, urlsplit
import requests
from bs4 import BeautifulSoup

BASE = "https://landmaschinenshop.tagex.de/gummilaufbaender/"
HOST = urlsplit(BASE).netloc
session = requests.Session()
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

def main():
    products = {}
    for page in range(1, 7):
        url = BASE if page == 1 else BASE + "?p=" + str(page)
        soup = get(url)
        found = {}
        for a in soup.select("a[href]"):
            link = urljoin(url, a["href"])
            path = urlsplit(link).path
            match = re.search(r"/gummilaufbaender/[^/]+/(\d+)/[^/]+", path)
            if match and urlsplit(link).netloc == HOST:
                found[match.group(1)] = link
        print("Page", page, "products", len(found), flush=True)
        if not found:
            raise RuntimeError("No products on listing page")
        products.update(found)
    if len(products) < 26:
        raise RuntimeError("Pagination not verified")
    rows = []
    for ident, url in sorted(products.items()):
        soup = get(url)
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
        rows.append({"tagex_id":ident,"source_url":url,"title":soup.h1.get_text(" ",strip=True) if soup.h1 else None,"structured_data":structured,"source_text":main.get_text("\n",strip=True),"images":[urljoin(url,i.get("src","")) for i in main.select("img[src]")]})
        print("Fetched", ident, flush=True)
    out = Path("output")
    out.mkdir(exist_ok=True)
    (out/"tagex_raw.json").write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding="utf-8")
    print("Total",len(rows))
if __name__ == "__main__":
    main()
