"""Validate the rendered catalogue and its public URL graph."""
from decimal import Decimal, ROUND_HALF_UP
import json
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://agritracks.eu"
SITEMAP = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
XHTML = "{http://www.w3.org/1999/xhtml}"


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.canonicals = []
        self.links = []
        self.alternates = {}
        self.headings = 0
        self.language = None
        self.measurement_text = []
        self.assets = []
        self.in_script = False
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "link" and attrs.get("rel") == "canonical":
            self.canonicals.append(attrs["href"])
        if tag == "link" and attrs.get("rel") == "alternate":
            self.alternates[attrs["hreflang"]] = attrs["href"]
        if tag in {"a", "link"} and attrs.get("href", "").startswith("/"):
            self.links.append(attrs["href"])
        if tag == "script":
            self.in_script = True
        if tag == "img":
            assert attrs.get("alt")
            if attrs.get("src", "").startswith("/"):
                self.assets.append(attrs["src"])
        if tag == "meta" and (attrs.get("name") == "description" or
                              attrs.get("property") in {"og:title", "og:description"}):
            self.measurement_text.append(attrs["content"])
        if tag == "h1":
            self.headings += 1
        if tag == "html":
            self.language = attrs.get("lang")

    def handle_endtag(self, tag):
        if tag == "script":
            self.in_script = False

    def handle_data(self, data):
        if not self.in_script:
            self.measurement_text.append(data)


def check_measurements(page, url):
    for text in page.measurement_text:
        for match in re.finditer(r"(?<![\d.])(\d+(?:\.\d+)?) mm\b(?: \((\d+)″\))?", text):
            mm, inches = match.groups()
            expected = (Decimal(mm) / Decimal("25.4")).quantize(Decimal(1), ROUND_HALF_UP)
            assert inches == str(expected), (url, text, match.group())


def main():
    xml = ElementTree.parse(ROOT / "sitemap.xml")
    urls = {}
    for entry in xml.findall(SITEMAP + "url"):
        url = entry.findtext(SITEMAP + "loc")
        assert url not in urls and url.startswith(ORIGIN + "/"), url
        alternates = entry.findall(XHTML + "link")
        urls[url] = {alt.attrib["hreflang"]: alt.attrib["href"] for alt in alternates}

    raw = (ROOT / "index.html").read_text()
    source = json.loads(re.search(r'id="embedded-catalog">(.*?)</script>', raw, re.S)[1])
    ids = {item["tagex_id"] for item in source}
    edges = {}
    cases = {}
    titles = set()
    descriptions = set()
    for url, alternate in urls.items():
        path = urlsplit(url).path
        html = (ROOT / path.strip("/") / "index.html").read_text()
        page = Page(html)
        assert page.canonicals == [url], url
        edges[url] = set()
        for href in page.links:
            target = urlsplit(href).path
            if target.endswith("/"):
                absolute = ORIGIN + target
                assert absolute in urls, (url, href)
                edges[url].add(absolute)
            else:
                assert (ROOT / target.lstrip("/")).is_file(), (url, href)
        if path == "/":
            continue

        title = re.search(r"<title>(.*?)</title>", html)[1]
        description = re.search(r'<meta name="description" content="([^"]+)"', html)[1]
        for value, seen in [(title, titles), (description, descriptions)]:
            localized = (page.language, value)
            assert localized not in seen, (url, value)
            seen.add(localized)
        for asset in page.assets:
            assert (ROOT / asset.lstrip("/")).is_file(), (url, asset)
        assert f"/forside-{path.split('/')[1]}.png" in page.assets, (url, page.assets)
        check_measurements(page, url)
        assert page.headings == 1 and page.language == path.split("/")[1], url
        assert page.alternates == alternate and set(alternate) == {"da", "en", "x-default"}, url
        assert alternate[page.language] == url, url
        assert alternate["x-default"] == alternate["en"], url
        assert all(urls[x] == alternate for x in alternate.values()), url

        schema = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', html)[1])
        graph = {item["@type"]: item for item in schema["@graph"]}
        assert "Organization" in graph
        website = graph["WebSite"]
        assert website["publisher"]["@id"] == graph["Organization"]["@id"], url
        document, = [
            node for node in graph.values() if node.get("@id") == url + "#webpage"
        ]
        assert document["inLanguage"] == page.language and document["url"] == url, url
        assert document["isPartOf"]["@id"] == website["@id"], url
        if "Product" not in graph:
            continue
        product = graph["Product"]
        assert document["mainEntity"]["@id"] == product["@id"], url
        sku = product["sku"]
        assert sku in ids, url
        assert any(parse_qs(urlsplit(link).query).get("product") == [sku] for link in page.links), url
        offer = product.get("offers", {}).get("priceSpecification")
        if offer:
            assert offer["valueAddedTaxIncluded"] is False and offer["priceCurrency"] == "EUR", url
        cases.setdefault(sku, set()).add(page.language)

    assert all(languages == {"da", "en"} for languages in cases.values())
    visited = set()
    pending = [ORIGIN + "/"]
    while pending:
        url = pending.pop()
        if url not in visited:
            visited.add(url)
            pending.extend(edges[url] - visited)
    assert visited == urls.keys(), urls.keys() - visited
    robots = (ROOT / "robots.txt").read_text()
    assert "Disallow:" not in robots and f"Sitemap: {ORIGIN}/sitemap.xml" in robots
    print(f"{len(visited)} reachable canonical URLs, {len(cases)} bilingual products, valid links, hreflang, JSON-LD and robots.txt")


if __name__ == "__main__":
    main()
