"""Small, dependency-free HTML metadata and code-block extractor."""
from html.parser import HTMLParser
from urllib.parse import urljoin, urldefrag
import re
import urllib.request
import argparse
import json


class Extractor(HTMLParser):
    def __init__(self, base_url):
        super().__init__(convert_charrefs=True)
        self.base_url = base_url
        self.title = []
        self.description = None
        self.canonical_url = None
        self.headings = []
        self.links = []
        self.assets = []
        self.code_blocks = []
        self._title = False
        self._heading = None
        self._code = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "title": self._title = True
        if re.fullmatch(r"h[1-6]", tag): self._heading = [tag, []]
        if tag == "meta" and attrs.get("name", "").lower() == "description":
            self.description = attrs.get("content")
        if tag == "link" and "canonical" in attrs.get("rel", "").lower().split():
            self.canonical_url = urljoin(self.base_url, attrs.get("href", ""))
        if tag == "a" and attrs.get("href"):
            self.links.append({"text": "", "url": urljoin(self.base_url, attrs["href"])})
        if tag in ("script", "img") and attrs.get("src"):
            self.assets.append({"type": tag, "url": urljoin(self.base_url, attrs["src"])})
        if tag == "link" and "stylesheet" in attrs.get("rel", "").lower().split() and attrs.get("href"):
            self.assets.append({"type": "stylesheet", "url": urljoin(self.base_url, attrs["href"])})
        if tag == "pre": self._code = []

    def handle_endtag(self, tag):
        if tag == "title": self._title = False
        if self._heading and tag == self._heading[0]:
            self.headings.append({"level": self._heading[0], "text": " ".join("".join(self._heading[1]).split())})
            self._heading = None
        if tag == "pre" and self._code is not None:
            text = "".join(self._code).strip()
            if text: self.code_blocks.append(text)
            self._code = None

    def handle_data(self, data):
        if self._title: self.title.append(data)
        if self._heading: self._heading[1].append(data)
        if self._code is not None: self._code.append(data)
        if self.links and not self.links[-1]["text"]: self.links[-1]["text"] = data.strip()


def extract_html(html, url):
    parser = Extractor(url)
    parser.feed(html)
    return {"url": urldefrag(url)[0], "title": " ".join("".join(parser.title).split()),
            "description": parser.description, "canonical_url": parser.canonical_url,
            "headings": parser.headings, "links": parser.links, "assets": parser.assets,
            "code_blocks": parser.code_blocks}


def fetch_page(url):
    request = urllib.request.Request(url, headers={"User-Agent": "PIRATES-of-Ealdforn/0.1"})
    with urllib.request.urlopen(request, timeout=30) as response:
        final_url = response.geturl()
        body = response.read(2_000_000).decode(response.headers.get_content_charset() or "utf-8", "replace")
    return extract_html(body, final_url)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", help="Public page URL")
    args = parser.parse_args(argv)
    print(json.dumps(fetch_page(args.url), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
