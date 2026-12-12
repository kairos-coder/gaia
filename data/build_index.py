#!/usr/bin/env python3
"""Build Gaia's root index.json — the machine-readable map of the whole estate.

Gaia is never personified and has no single page; she is the accumulation.
This index is the accumulation, enumerated: every page, realm, deck and
data file, with titles, anchors and counts, so any intelligence (council
seat, BrowserBowser, a fresh model) can orient from one fetch.

Deterministic and idempotent: sorted output, no timestamps inside entries.
Regenerate after any build:  python3 data/build_index.py
"""
import json
import os
import re
import subprocess
from collections import Counter
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = "https://kairos-coder.github.io/gaia/"
SKIP_DIRS = {".git", "__pycache__", "node_modules"}
TITLE_RE = re.compile(r"<title[^>]*>(.*?)</title>", re.I | re.S)
ANCHOR_RE = re.compile(
    r'<meta[^>]+name=["\']gaia-anchor["\'][^>]+content=["\']([^"\']+)["\']', re.I)
DESC_RE = re.compile(
    r'<meta[^>]+name=["\']description["\'][^>]+content=["\']([^"\']+)["\']', re.I)


def rel(path):
    return os.path.relpath(path, ROOT).replace(os.sep, "/")


def walk():
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS)
        for name in sorted(filenames):
            yield os.path.join(dirpath, name)


def page_entry(path):
    entry = {"path": rel(path), "url": BASE + rel(path),
             "bytes": os.path.getsize(path)}
    try:
        with open(path, encoding="utf-8", errors="ignore") as fh:
            head = fh.read(8192)
    except OSError:
        return entry
    m = TITLE_RE.search(head)
    if m:
        entry["title"] = re.sub(r"\s+", " ", m.group(1)).strip()
    m = ANCHOR_RE.search(head)
    if m:
        entry["anchor"] = m.group(1).strip()
    m = DESC_RE.search(head)
    if m:
        entry["description"] = m.group(1).strip()[:200]
    return entry


def json_entry(path):
    entry = {"path": rel(path), "url": BASE + rel(path),
             "bytes": os.path.getsize(path)}
    if entry["bytes"] <= 2_000_000:
        try:
            with open(path, encoding="utf-8") as fh:
                data = json.load(fh)
            if isinstance(data, dict):
                entry["keys"] = sorted(data)[:20]
                for key in ("schema", "name", "description"):
                    if isinstance(data.get(key), str):
                        entry[key] = data[key][:200]
            elif isinstance(data, list):
                entry["count"] = len(data)
        except (OSError, ValueError):
            entry["parse"] = "failed"
    return entry


def git_head():
    try:
        return subprocess.check_output(
            ["git", "-C", ROOT, "rev-parse", "--short", "HEAD"],
            text=True).strip()
    except (OSError, subprocess.CalledProcessError):
        return None


def main():
    pages, data_files, ext_counts = [], [], Counter()
    for path in walk():
        ext = os.path.splitext(path)[1].lower() or "(none)"
        ext_counts[ext] += 1
        if ext == ".html":
            pages.append(page_entry(path))
        elif ext == ".json" and rel(path) not in ("index.json", "data/index-pages.json", "data/index-data.json"):
            data_files.append(json_entry(path))

    # Realms: top-level directories, with their door and page count.
    realms = []
    for name in sorted(os.listdir(ROOT)):
        full = os.path.join(ROOT, name)
        if not os.path.isdir(full) or name in SKIP_DIRS:
            continue
        realm_pages = [p for p in pages if p["path"].startswith(name + "/")]
        realm = {"name": name, "pages": len(realm_pages)}
        door = os.path.join(full, "index.html")
        if os.path.exists(door):
            realm["door"] = BASE + name + "/"
            title = next((p.get("title") for p in realm_pages
                          if p["path"] == name + "/index.html"), None)
            if title:
                realm["title"] = title
        realms.append(realm)

    # Decks summary, read live from the deck files themselves.
    decks = {}
    for label, path in (("image", "data/image-deck.json"),
                        ("reel", "data/reel-deck.json")):
        full = os.path.join(ROOT, path)
        if os.path.exists(full):
            try:
                with open(full, encoding="utf-8") as fh:
                    data = json.load(fh)
                items = data.get("items") or data.get("cards") or data
                decks[label] = {"path": path,
                                "count": len(items) if hasattr(items, "__len__") else None}
            except (OSError, ValueError):
                decks[label] = {"path": path, "count": None}

    doors = {
        "home": BASE,
        "index_json": BASE + "index.json",
        "api": BASE + "api.html",
        "decks": BASE + "decks/",
        "deck_registry": BASE + "data/decks.json",
        "reels": BASE + "reels/",
        "telos": BASE + "telos/",
        "tribes": BASE + "tribes/",
        "athena_past_chats": BASE + "athena/past-chats.html",
        "titans": BASE + "titans/",
        "iapetus_reader": BASE + "titans/iapetus/reader/",
        "registry": BASE + "registry.html",
        "world_registry": BASE + "data/world-registry.json",
    }

    index = {
        "schema": "gaia-index/1",
        "name": "Gaia",
        "description": ("Machine-readable map of the Gaia estate: every page, "
                        "realm, deck and data file. Gaia has no personification "
                        "and no single page; the whole project is her, and this "
                        "index enumerates the accumulation."),
        "base_url": BASE,
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "git_head": git_head(),
        "rebuild": "python3 data/build_index.py",
        "counts": {
            "pages": len(pages),
            "realms": len(realms),
            "data_files": len(data_files),
            "files_by_extension": dict(sorted(ext_counts.items())),
        },
        "doors": doors,
        "decks": decks,
        "realms": realms,
        # Full enumerations live in sibling files so this root index stays
        # small enough for any fetcher (council seats clip large files).
        "full_lists": {
            "pages": {"path": "data/index-pages.json", "url": BASE + "data/index-pages.json",
                      "count": len(pages)},
            "data_files": {"path": "data/index-data.json", "url": BASE + "data/index-data.json",
                           "count": len(data_files)},
        },
    }

    for name, payload in (("data/index-pages.json",
                           {"schema": "gaia-index-pages/1", "pages": pages}),
                          ("data/index-data.json",
                           {"schema": "gaia-index-data/1", "data_files": data_files})):
        with open(os.path.join(ROOT, name), "w", encoding="utf-8") as fh:
            json.dump(payload, fh, indent=1, ensure_ascii=False)
            fh.write("\n")

    out = os.path.join(ROOT, "index.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(index, fh, indent=1, ensure_ascii=False)
        fh.write("\n")
    print(f"index.json: {len(pages)} pages, {len(realms)} realms, "
          f"{len(data_files)} data files, root {os.path.getsize(out)} bytes")


if __name__ == "__main__":
    main()
