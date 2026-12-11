#!/usr/bin/env python3
"""Ingest NightCafe catalogue batches into Gaia image deck. Additive, idempotent.

Input: catalogue JSON list [{id,title,page,img}] (pilot-60 format).
For each new id: download img, save web copy nightcafe/img/{id}.jpg
(max 1024px, q80) + thumb nightcafe/thumb/{id}.jpg (360px, q75),
derive tags from title + creation-page slug, expand via aphrodite SYN,
append to aphrodite/images.json. Then rebuild decks (data/build_decks.py).

Usage: python3 data/ingest_nightcafe.py catalogue-batch.json [more.json...]
Harvest (signed-in browser) produces catalogue batches; this does the rest.
"""
import json, os, re, sys, urllib.request, io
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "aphrodite"))
from aphrodite import SYN, STOP  # noqa

def tags_for(title, page):
    slug = page.rstrip("/").split("/")[-1] if page else ""
    words = re.split(r"[^a-z0-9]+", (title + " " + slug.replace("-", " ")).lower())
    tags = sorted({w for w in words if len(w) > 2 and w not in STOP})
    exp = set(tags)
    for t in tags:
        exp.update(SYN.get(t, []))
    return tags, sorted(exp)

def save_variants(raw, id_):
    from PIL import Image
    im = Image.open(io.BytesIO(raw)).convert("RGB")
    for sub, maxpx, q in (("img", 1024, 80), ("thumb", 360, 75)):
        d = os.path.join(ROOT, "nightcafe", sub); os.makedirs(d, exist_ok=True)
        v = im.copy(); v.thumbnail((maxpx, maxpx))
        v.save(os.path.join(d, id_ + ".jpg"), quality=q, optimize=True)

def main(files):
    pool_path = os.path.join(ROOT, "aphrodite/images.json")
    pool = json.load(open(pool_path)); have = {i["id"] for i in pool["images"]}
    added = skipped = failed = 0
    for f in files:
        for e in json.load(open(f)):
            if e["id"] in have:
                skipped += 1
                # backfill thumb + fields for pre-pipeline entries
                ent = next(i for i in pool["images"] if i["id"] == e["id"])
                tp = os.path.join(ROOT, "nightcafe/thumb", e["id"] + ".jpg")
                if not os.path.exists(tp):
                    src = os.path.join(ROOT, ent["path"])
                    if os.path.exists(src):
                        save_variants(open(src, "rb").read(), e["id"])
                ent.setdefault("thumb", f"nightcafe/thumb/{e['id']}.jpg")
                ent.setdefault("page_url", e.get("page", ""))
                continue
            try:
                url = re.sub(r"tr=w-\d+", "tr=w-1024", e["img"])
                raw = urllib.request.urlopen(
                    urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}),
                    timeout=60).read()
                save_variants(raw, e["id"])
            except Exception as ex:
                print("FAIL", e["id"], ex); failed += 1; continue
            tags, exp = tags_for(e.get("title", ""), e.get("page", ""))
            pool["images"].append({
                "id": e["id"], "title": e.get("title", e["id"]),
                "path": f"nightcafe/img/{e['id']}.jpg",
                "thumb": f"nightcafe/thumb/{e['id']}.jpg",
                "page_url": e.get("page", ""), "tags": tags, "tags_expanded": exp})
            have.add(e["id"]); added += 1
    pool["count"] = len(pool["images"])
    pool["source"] = "NightCafe @Ealdforn_Author catalogue batches (ingest_nightcafe.py)"
    json.dump(pool, open(pool_path, "w"), indent=1, ensure_ascii=False)
    print(f"added={added} skipped={skipped} failed={failed} pool={pool['count']}")

if __name__ == "__main__":
    main(sys.argv[1:])
