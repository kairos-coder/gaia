#!/usr/bin/env python3
"""nightcafe_palette.py — palette index + contact sheet + tapestry tiles.

Adapted from Matthew's nightcafe2gaia.py (2026-12-11) to the live Gaia
layout: reads aphrodite/images.json, analyzes nightcafe/img/*.jpg.
Additive only: writes data/nightcafe-palette.json,
nightcafe/contact-sheet.jpg, nightcafe/tiles/*.jpg. Never touches the
image deck or aphrodite/images.json.

Palette proposal for Aphrodite/deck: each entry carries `palette`
(8 hex), `dominant` (top-3 hex+share), `luminance`, `saturation`, and
`color_tokens` (gold/blue/green/red/purple/earth/mono/dark/bright...)
so a page anchor like "gold temple" or "dark sea" can match on color
the way it now matches on subject tokens.
"""
import colorsys, hashlib, json
from collections import Counter
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "aphrodite" / "images.json"
OUT_JSON = ROOT / "data" / "nightcafe-palette.json"
CONTACT = ROOT / "nightcafe" / "contact-sheet.jpg"
TILES = ROOT / "nightcafe" / "tiles"
TILE_COUNT = 50

def hexof(rgb): return "#%02x%02x%02x" % tuple(rgb)

def color_tokens(dominant):
    toks = set()
    for d in dominant:
        r, g, b = [c / 255 for c in d["rgb"]]
        h, s, v = colorsys.rgb_to_hsv(r, g, b)
        if s < 0.12:
            toks.add("mono" if v > 0.25 else "dark")
            continue
        deg = h * 360
        if deg < 15 or deg >= 345: toks.add("red")
        elif deg < 45: toks.add("gold" if v > 0.55 else "earth")
        elif deg < 70: toks.add("gold")
        elif deg < 160: toks.add("green")
        elif deg < 200: toks.add("teal")
        elif deg < 260: toks.add("blue")
        elif deg < 320: toks.add("purple")
        else: toks.add("rose")
    return sorted(toks)

def seam_score(tile):
    """Mean edge delta left-vs-right + top-vs-bottom; lower tiles better."""
    px = tile.load(); n = tile.width; tot = 0
    for i in range(n):
        for a, b in ((px[0, i], px[n - 1, i]), (px[i, 0], px[i, n - 1])):
            tot += sum(abs(x - y) for x, y in zip(a, b)) / 3
    return round(tot / (2 * n), 2)

def main():
    data = json.loads(SRC.read_text())
    entries, tiles = [], []
    for im_meta in data["images"]:
        p = ROOT / im_meta["path"]
        if not p.exists():
            print("missing", p); continue
        im = Image.open(p).convert("RGB")
        w, h = im.size
        small = im.resize((64, 64))
        q = small.quantize(colors=8, method=Image.Quantize.MEDIANCUT)
        pal = q.getpalette()
        counts = Counter(q.getdata())
        total = sum(counts.values())
        dominant = [{"hex": hexof(pal[i*3:i*3+3]), "rgb": pal[i*3:i*3+3],
                     "share": round(c / total, 3)}
                    for i, c in counts.most_common(3)]
        hsv = [colorsys.rgb_to_hsv(*[c / 255 for c in d["rgb"]]) for d in dominant]
        lum = round(sum(d["share"] * v for d, (_, _, v) in zip(dominant, hsv)), 3)
        sat = round(sum(d["share"] * s for d, (_, s, _) in zip(dominant, hsv)), 3)
        toks = color_tokens(dominant)
        if lum < 0.3: toks.append("dark")
        if lum > 0.7: toks.append("bright")
        entries.append({
            "id": im_meta["id"], "title": im_meta.get("title", ""),
            "path": im_meta["path"], "thumb": im_meta.get("thumb", ""),
            "hash": hashlib.sha256(p.read_bytes()).hexdigest()[:16],
            "width": w, "height": h,
            "palette": [hexof(pal[i*3:i*3+3]) for i, _ in counts.most_common(8)],
            "dominant": dominant, "luminance": lum, "saturation": sat,
            "color_tokens": sorted(set(toks)),
            "portrait_candidate": w >= 256 and h >= 256 and 0.6 < w / h < 1.0,
        })
        if min(w, h) >= 128:
            side = min(w, h)
            tile = im.crop(((w-side)//2, (h-side)//2, (w+side)//2, (h+side)//2)).resize((256, 256), Image.LANCZOS)
            tiles.append((seam_score(tile), im_meta["id"], tile))

    # contact sheet: every thumb, 16 cols
    cols, cell = 16, 96
    rows = (len(entries) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * cell, rows * cell), (24, 24, 24))
    for n, e in enumerate(entries):
        t = ROOT / (e["thumb"] or e["path"])
        if t.exists():
            thumb = Image.open(t).convert("RGB")
            thumb.thumbnail((cell, cell))
            sheet.paste(thumb, ((n % cols) * cell, (n // cols) * cell))
    sheet.save(CONTACT, quality=82)

    # tapestry tiles: best seam scores win
    TILES.mkdir(exist_ok=True)
    tiles.sort(key=lambda x: x[0])
    tile_index = []
    for rank, (score, cid, tile) in enumerate(tiles[:TILE_COUNT]):
        name = f"tile_{rank:03d}_{cid}.jpg"
        tile.save(TILES / name, quality=85)
        tile_index.append({"file": f"nightcafe/tiles/{name}", "id": cid, "seam": score})

    tok_counts = Counter(t for e in entries for t in e["color_tokens"])
    out = {"schema": "gaia-nightcafe-palette/1", "count": len(entries),
           "color_token_counts": dict(tok_counts.most_common()),
           "portrait_candidates": sum(e["portrait_candidate"] for e in entries),
           "contact_sheet": "nightcafe/contact-sheet.jpg",
           "tiles": tile_index, "images": entries}
    OUT_JSON.write_text(json.dumps(out, indent=1))
    print(f"indexed {len(entries)} -> {OUT_JSON.relative_to(ROOT)}")
    print(f"contact sheet {sheet.width}x{sheet.height} -> {CONTACT.relative_to(ROOT)}")
    print(f"tiles {len(tile_index)} best seam {tile_index[0]['seam']} worst kept {tile_index[-1]['seam']}")
    print("color tokens:", dict(tok_counts.most_common()))
    print("portrait candidates:", out["portrait_candidates"])

if __name__ == "__main__":
    main()
