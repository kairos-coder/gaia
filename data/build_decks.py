#!/usr/bin/env python3
"""Build Gaia's shared JSON decks: images + reels, one Aphrodite anchor schema.

Doctrine (Matthew, 2026-12-11): organize images and reels in Gaia as JSON
decks any page can draw from. Aphrodite matching (2026-12-09): a page
carries a SEMANTIC ANCHOR; deck cards carry anchor tokens; js/decks.js
scores token overlap and draws from the high-compatibility pool, seeded
by page path so a page's face never reshuffles on rebuild.

Sources (all already in this repo; nothing copied or moved):
  - aphrodite/images.json          NightCafe pilot-60, tags + expanded tags
  - data/images/*-card.jpg etc.    god cards
  - {demeter,zeus,hermes,dionysus}/images/   realm images
  - data/reel-experiment-engine/reels-index.json   138 reels, anchors, links

Outputs:
  - data/image-deck.json   {schema, counts, anchors, cards[]}
  - data/reel-deck.json    same shape, slim draw cards (full ledger stays
                           in data/reel-experiment-engine/)
  - data/decks.json        manifest pointing at both decks + js/decks.js

Rerun after new images/reels land:  python3 data/build_decks.py
"""
import json, os, re, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def load(p):
    with open(os.path.join(ROOT, p)) as f: return json.load(f)
def dump(p, obj):
    with open(os.path.join(ROOT, p), "w") as f:
        json.dump(obj, f, indent=1, ensure_ascii=False)
    print(p, os.path.getsize(os.path.join(ROOT, p)), "bytes")

STOP = set("the a an of and in on at to from with by for as is it its this that img image jpg png card".split())
def tokens(*texts):
    out = []
    for t in texts:
        for w in re.split(r"[^a-z0-9]+", str(t).lower()):
            if w and w not in STOP and w not in out: out.append(w)
    return out

# ---------- image deck ----------
cards, n = [], 0
def add_image(title, path, source, toks, anchor_id=None, extra=None):
    global n; n += 1
    cards.append({
        "id": f"IMG-{n:04d}", "kind": "image", "title": title,
        "path": path, "source": source,
        "semantic_anchor": {
            "anchor_id": anchor_id or "anchor:" + "-".join(toks[:2] or ["image"]),
            "label": title, "tokens": sorted(set(toks)),
        },
        **(extra or {}),
    })

nc = load("aphrodite/images.json")
for im in nc["images"]:
    if os.path.exists(os.path.join(ROOT, im["path"])):
        add_image(im["title"], im["path"], "nightcafe-pilot-60",
                  im.get("tags_expanded") or im.get("tags") or tokens(im["title"]),
                  extra={"nightcafe_id": im["id"],
                         "page": f"nightcafe/{im['id']}.html"})

GOD_TOKENS = {  # section identity, mirrors aphrodite.py SECTION_TOKENS
    "zeus": "sky storm kingship olympus", "hera": "queen kingship olympus",
    "poseidon": "sea ocean water storm", "demeter": "harvest earth grain fields",
    "athena": "wisdom war craft", "apollo": "sun light prophecy",
    "artemis": "moon hunt forest wild", "ares": "war battle blood",
    "aphrodite": "love beauty sea", "hephaestus": "fire forge craft",
    "hermes": "messenger travel roads", "dionysus": "wine ecstasy vine",
    "persephone": "underworld spring queen", "hestia": "hearth fire home",
    "hades": "underworld death shadow", "gaia": "earth world mother",
    "melinoe": "underworld ghosts night", "moirai": "fate weaving thread",
    "prometheus": "fire titan foresight", "thanatos": "death underworld",
    "judgment": "tarot awakening trumpet", "temperance": "tarot balance water",
}
for fn in sorted(os.listdir(os.path.join(ROOT, "data/images"))):
    if not re.search(r"\.(jpe?g|png|webp)$", fn): continue
    stem = re.sub(r"-card$", "", os.path.splitext(fn)[0])
    add_image(stem.replace("-", " ").title() + " card", f"data/images/{fn}",
              "god-cards", tokens(stem, GOD_TOKENS.get(stem, "")),
              anchor_id=f"anchor:{stem}")

for realm in ["demeter", "zeus", "hermes", "dionysus"]:
    d = os.path.join(ROOT, realm, "images")
    if not os.path.isdir(d): continue
    for fn in sorted(os.listdir(d)):
        if not re.search(r"\.(jpe?g|png|webp)$", fn): continue
        stem = os.path.splitext(fn)[0]
        add_image(f"{realm.title()} — {stem.replace('-', ' ')}",
                  f"{realm}/images/{fn}", f"{realm}-realm",
                  tokens(realm, stem, GOD_TOKENS.get(realm, "")),
                  anchor_id=f"anchor:{realm}")

def anchor_index(cs):
    idx = collections.defaultdict(list)
    for c in cs: idx[c["semantic_anchor"]["anchor_id"]].append(c["id"])
    return {k: sorted(v) for k, v in sorted(idx.items())}

image_deck = {
    "schema": "gaia-deck/1", "kind": "image",
    "description": "Every draw-able Gaia image as one deck. Draw with js/decks.js: GaiaDecks.draw(anchor,{kind:'image'}). Paths are site-root relative.",
    "counts": {"cards": len(cards),
               "by_source": dict(collections.Counter(c["source"] for c in cards))},
    "anchors": anchor_index(cards), "cards": cards,
}
dump("data/image-deck.json", image_deck)

# ---------- reel deck (slim draw cards over the experiment ledger) ----------
idx = load("data/reel-experiment-engine/reels-index.json")
rcards = []
for r in idx["reels"]:
    a = r.get("semantic_anchor") or {}
    links = r.get("links") or {}
    yt = links.get("YouTube") or links.get("youtube") or ""
    thumb = ""
    m = re.search(r"(?:shorts/|v=|youtu\.be/)([\w-]{6,})", yt)
    if m: thumb = f"https://i.ytimg.com/vi/{m.group(1)}/hqdefault.jpg"
    local_thumb = f"reels/thumbs/{r.get('slug','')}.jpg"
    if os.path.exists(os.path.join(ROOT, local_thumb)): thumb = local_thumb
    views = max([p.get("views_current") or 0 for p in r.get("publications", [])] or [0])
    rcards.append({
        "id": r["video_id"], "kind": "reel",
        "title": r.get("title") or r.get("hook_text") or r.get("slug", ""),
        "slug": r.get("slug", ""), "family": r.get("creative_family", ""),
        "hook_type": r.get("hook_type", ""), "status": r.get("status", ""),
        "thumb": thumb, "links": links, "door_url": r.get("door_url", ""),
        "views_current": views,
        "semantic_anchor": {
            "anchor_id": a.get("anchor_id", ""), "label": a.get("label", ""),
            "tokens": a.get("tokens") or tokens(r.get("slug", ""), r.get("creative_family", "")),
        },
    })
reel_deck = {
    "schema": "gaia-deck/1", "kind": "reel",
    "description": "Slim draw deck over data/reel-experiment-engine/reels-index.json (the full ledger). Draw with js/decks.js: GaiaDecks.draw(anchor,{kind:'reel'}).",
    "counts": {"cards": len(rcards),
               "by_family": dict(collections.Counter(c["family"] for c in rcards))},
    "anchors": anchor_index(rcards), "cards": rcards,
}
dump("data/reel-deck.json", reel_deck)

dump("data/decks.json", {
    "schema": "gaia-decks/1",
    "description": "Gaia's shared decks. Any page: <script src='/gaia/js/decks.js'></script> then GaiaDecks.draw(anchor). Anchor = tokens string/array, or <meta name='gaia-anchor' content='sea storm'> read automatically.",
    "decks": {
        "image": {"url": "data/image-deck.json", "cards": len(cards)},
        "reel": {"url": "data/reel-deck.json", "cards": len(rcards)},
    },
    "library": "js/decks.js",
    "full_reel_ledger": "data/reel-experiment-engine/reels-index.json",
    "rebuild": "python3 data/build_decks.py",
})
print("images", len(cards), "reels", len(rcards))
