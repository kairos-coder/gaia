#!/usr/bin/env python3
"""APHRODITE — the matcher. Gaia's visual-update engine (stdlib only).

Doctrine (Matthew, 2026-12-09): every Gaia page gets an image background
drawn from the house image folders. Each page carries its SEMANTIC ANCHOR
as a metadata tag (<meta name="gaia-anchor">); Aphrodite pattern-matches
page-anchor JSON against image JSON for high compatibility and DRAWS one
image from each page's high-compatibility pool. The draw is seeded by a
hash of the page path (the house hash-of-coordinates idiom), so rebuilds
never reshuffle a page's face.

Re-roll a page's face: change the seed salt (--salt or APHRODITE_SALT)
and re-run; every draw changes deterministically with the new salt.

Usage:
  python3 aphrodite.py            # build pool, anchor, match, apply, manifest
  python3 aphrodite.py --stats    # dry run: print match statistics only
"""
import argparse, hashlib, json, os, random, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
CATALOGUE = os.path.join(HERE, "catalogue-pilot-60.json")
IMAGES_JSON = os.path.join(HERE, "images.json")
MANIFEST = os.path.join(HERE, "manifest.json")

STOP = set("""the a an of and in on at to from with by for as is it its this that into over under
html index page gaia ealdforn one two three first second third pt part vol chapter
painting paintings oil style styles art artwork arts fantasy cinematic realism hyperrealism
surreal surrealist ethereal dramatic gothic close up shot form forms""".split())

# token -> extra semantic tokens (applied to BOTH image tags and page anchors)
SYN = {
    "ouranos": ["sky", "stars", "cosmos", "heaven"], "sky": ["stars", "cosmos"],
    "cosmos": ["stars", "sky"], "stars": ["cosmos", "night", "sky"],
    "night": ["darkness", "stars", "moon"], "moon": ["night", "silver"],
    "fire": ["flame", "ember"], "flame": ["fire"], "volcanic": ["fire", "mountain"],
    "sea": ["ocean", "water"], "ocean": ["sea", "water"], "water": ["river", "sea"],
    "river": ["water", "styx"], "styx": ["river", "underworld"],
    "underworld": ["death", "shadow", "darkness", "hell"], "hell": ["underworld", "fire"],
    "death": ["underworld", "skull"], "skull": ["death"], "bones": ["death"],
    "forest": ["trees", "woods", "wild"], "trees": ["forest", "roots"],
    "tree": ["forest", "roots", "earth"], "roots": ["tree", "earth"],
    "earth": ["soil", "ground", "world"], "world": ["earth", "cosmos"],
    "mountain": ["stone", "peak"], "horse": ["mares"], "mares": ["horse"],
    "wolf": ["wild", "moon"], "serpent": ["snake"], "snake": ["serpent"],
    "torch": ["fire", "light", "flame"], "light": ["gold", "dawn", "sun"],
    "sun": ["light", "gold"], "gold": ["light", "golden"], "golden": ["gold", "light"],
    "temple": ["sacred", "shrine", "gods"], "gods": ["olympus", "divine"],
    "god": ["gods", "divine"], "goddess": ["gods", "divine"], "divine": ["gods"],
    "king": ["kingship", "throne"], "queen": ["kingship", "throne"],
    "throne": ["kingship"], "war": ["battle", "sword"], "battle": ["war"],
    "harvest": ["grain", "fields", "demeter"], "grain": ["harvest", "fields"],
    "fields": ["harvest", "earth"], "farms": ["fields", "harvest"],
    "weaving": ["craft", "spider"], "spider": ["weaving"],
    "forge": ["fire", "craft", "hephaestus"], "craft": ["forge", "weaving"],
    "ferry": ["river", "charon"], "charon": ["ferry", "river", "underworld"],
    "witchcraft": ["magic", "moon", "hecate"], "magic": ["witchcraft", "ritual"],
    "ritual": ["magic", "sacred"], "sacred": ["temple", "ritual"],
    "blood": ["war", "red"], "red": ["blood", "fire"],
    "wine": ["dionysus", "vine", "ecstasy"], "vine": ["wine"],
    "hunt": ["wild", "forest", "artemis"], "wild": ["forest", "hunt"],
    "love": ["aphrodite", "beauty"], "beauty": ["love", "aphrodite"],
    "descent": ["underworld", "fall"], "fall": ["descent"],
    "gate": ["threshold", "door"], "threshold": ["gate", "door"], "door": ["threshold", "gate"],
    "dream": ["dreamscape", "night"], "dreamscape": ["dream", "cosmos"],
    "hecate": ["moon", "witchcraft", "torch", "night"],
    "sisyphus": ["toil", "mountain", "boulder", "underworld"],
    "zeus": ["sky", "storm", "lightning", "olympus"],
    "hephaestus": ["fire", "forge", "craft"], "athena": ["wisdom", "war", "craft"],
    "demeter": ["harvest", "earth", "grain", "mother"], "gaia": ["earth", "world", "mother"],
    "nyx": ["night", "darkness", "stars"], "erebus": ["darkness", "shadow", "underworld"],
    "bellerophon": ["horse", "hero", "quest"], "arachne": ["weaving", "spider", "craft"],
    "erinyes": ["vengeance", "underworld", "wings"], "furies": ["vengeance", "underworld"],
    "flowers": ["beauty", "fields"], "flower": ["beauty", "fields"], "blooms": ["flowers"],
    "deer": ["forest", "wild"], "dancing": ["ecstasy", "joy"], "laughs": ["joy"],
    "mother": ["earth", "gaia"], "vengeance": ["furies", "blood"],
    "storm": ["sky", "lightning", "sea"], "lightning": ["storm", "zeus"],
    "wisdom": ["athena", "owl"], "prophecy": ["apollo", "oracle"], "oracle": ["prophecy", "fate"],
    "fate": ["oracle", "weaving"], "memory": ["archive", "titan"], "archive": ["memory", "records"],
    "titan": ["ancient", "memory"], "ancient": ["titan", "old"], "language": ["words", "lexicon"],
    "words": ["language"], "lantern": ["light", "journey"], "journey": ["quest", "roads"],
    "quest": ["journey", "hero"], "hearth": ["fire", "home"], "home": ["hearth"],
    "spring": ["persephone", "flowers"], "pomegranate": ["persephone", "underworld"],
}

# extra anchor tokens by top-level path segment (grounded in the section's identity)
SECTION_TOKENS = {
    "zeus": ["zeus", "sky", "storm", "kingship", "olympus"],
    "hera": ["hera", "queen", "kingship", "olympus"],
    "poseidon": ["poseidon", "sea", "ocean", "water", "storm"],
    "demeter": ["demeter", "harvest", "earth", "grain", "fields"],
    "athena": ["athena", "wisdom", "war", "craft"],
    "apollo": ["apollo", "sun", "light", "prophecy"],
    "artemis": ["artemis", "moon", "hunt", "forest", "wild"],
    "ares": ["ares", "war", "battle", "blood"],
    "aphrodite": ["aphrodite", "love", "beauty", "sea"],
    "hephaestus": ["hephaestus", "fire", "forge", "craft"],
    "hermes": ["hermes", "messenger", "travel", "roads"],
    "dionysus": ["dionysus", "wine", "ecstasy", "vine"],
    "persephone": ["persephone", "underworld", "spring", "queen"],
    "hestia": ["hestia", "hearth", "fire", "home"],
    "sky": ["stars", "cosmos", "night", "sky", "moon"],
    "titans": ["titan", "archive", "memory", "ancient"],
    "inferno": ["fire", "hell", "underworld", "descent", "river"],
    "inferno3d": ["fire", "hell", "underworld"],
    "bay": ["sea", "water", "coast", "tide"], "bay3d": ["sea", "water", "coast"],
    "tribes": ["tribes", "land", "forest", "world"], "tribes3d": ["tribes", "land", "world"],
    "telos-live": ["oracle", "stars", "voice", "fate"],
    "games": ["game", "cards", "play"],
    "lexicon": ["words", "language", "ancient"],
    "lantern-ages": ["lantern", "light", "journey"],
    "ferryman": ["charon", "river", "ferry", "underworld", "death"],
    "temples": ["temple", "gods", "olympus", "sacred"],
    "council": ["council", "gods", "kingship"],
    "forest-cg": ["forest", "trees"], "forest-ds": ["forest", "trees"], "forest-gm": ["forest", "trees"],
    "nightcafe": [], "descent": ["descent", "underworld"],
    "underworld": ["underworld", "death", "shadow", "river"],
    "titans-reader": ["titan", "archive", "memory"],
}

# hand-grounded anchors for pages whose title/path understate their identity
PAGE_OVERRIDES = {
    "index.html": ["gaia", "earth", "world", "cosmos", "gods", "temple", "doors", "sky"],
}

def tokens(text):
    out = []
    for w in re.split(r"[^a-z0-9]+", text.lower()):
        if len(w) > 2 and w not in STOP and not w.isdigit():
            out.append(w)
    return out

def expand(tokset):
    out = set(tokset)
    for t in list(tokset):
        out.update(SYN.get(t, []))
    return out

def build_images():
    cat = json.load(open(CATALOGUE))
    images = []
    for e in cat:
        core = set(tokens(e["title"]))
        images.append({
            "id": e["id"], "title": e["title"],
            "path": "nightcafe/img/%s.jpg" % e["id"],
            "tags": sorted(core),
            "tags_expanded": sorted(expand(core)),
        })
    json.dump({"source": "NightCafe Atlas pilot-60 (catalogue-pilot-60.json)",
               "count": len(images), "images": images},
              open(IMAGES_JSON, "w"), indent=1)
    return images

def page_anchor(rel, html):
    toks = []
    seg = rel.split("/")
    top = seg[0] if len(seg) > 1 else ""
    toks += SECTION_TOKENS.get(top, [])
    for part in seg:
        toks += tokens(part.replace(".html", ""))
    m = re.search(r"<title[^>]*>(.*?)</title>", html, re.S | re.I)
    if m:
        toks += tokens(re.sub(r"<[^>]+>", " ", m.group(1)))
    m = re.search(r"<h1[^>]*>(.*?)</h1>", html, re.S | re.I)
    if m:
        toks += tokens(re.sub(r"<[^>]+>", " ", m.group(1)))
    seen, out = set(), []
    for t in toks:
        if t not in seen:
            seen.add(t); out.append(t)
    return out[:10]

def score(anchor_core, anchor_exp, img):
    ic, ie = set(img["tags"]), set(img["tags_expanded"])
    return 3 * len(anchor_core & ic) + len(anchor_core & ie) + len(anchor_exp & ic)

BG_STYLE = ('<style id="aphrodite-bg">/*aphrodite-bg*/'
            'body::before{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;'
            'background-image:linear-gradient(rgba(0,0,0,.86),rgba(0,0,0,.93)),url("%s");'
            'background-size:cover;background-position:center;background-repeat:no-repeat;}'
            '</style>')

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stats", action="store_true")
    ap.add_argument("--salt", default=os.environ.get("APHRODITE_SALT", "aphrodite-1"))
    ap.add_argument("--threshold", type=int, default=4)
    args = ap.parse_args()

    images = build_images()
    pages = []
    for root, dirs, files in os.walk(REPO):
        if ".git" in root:
            continue
        dirs[:] = [d for d in dirs if d != ".git"]
        for f in sorted(files):
            if f.endswith(".html"):
                pages.append(os.path.relpath(os.path.join(root, f), REPO))
    pages.sort()

    manifest = {"engine": "aphrodite", "salt": args.salt, "threshold": args.threshold,
                "pool_size": len(images), "pages": {}}
    stats = {"matched": 0, "unmatched": 0, "skipped": 0, "anchored": 0}

    for rel in pages:
        full = os.path.join(REPO, rel)
        html = open(full, encoding="utf-8", errors="replace").read()
        entry = {"anchor": [], "status": "", "image": None, "score": 0, "pool_size": 0, "reason": ""}

        if rel == "descent.html":
            entry.update(status="skipped", reason="FROZEN — descent.html is never touched")
        elif rel.startswith("nightcafe/"):
            entry.update(status="skipped", reason="NightCafe Atlas pages are images themselves")
        else:
            m = re.search(r'<meta name="gaia-anchor" content="([^"]*)"', html)
            if rel in PAGE_OVERRIDES:
                anchor = PAGE_OVERRIDES[rel]
                if m and m.group(1) != ", ".join(anchor) and not args.stats:
                    html = html.replace('<meta name="gaia-anchor" content="%s">' % m.group(1),
                                        '<meta name="gaia-anchor" content="%s">' % ", ".join(anchor), 1)
                    open(full, "w", encoding="utf-8").write(html)
                    m = re.search(r'<meta name="gaia-anchor" content="([^"]*)"', html)
            elif m:
                anchor = [t.strip() for t in m.group(1).split(",") if t.strip()]
            else:
                anchor = page_anchor(rel, html)
            entry["anchor"] = anchor
            if not anchor:
                entry.update(status="unmatched", reason="no groundable semantic anchor")
            else:
                stats["anchored"] += 1
                acore, aexp = set(anchor), expand(set(anchor))
                scored = sorted(((score(acore, aexp, im), im) for im in images),
                                key=lambda x: (-x[0], x[1]["id"]))
                best = scored[0][0]
                entry["score"] = best
                has_head = "</head>" in html.lower()
                is_app = bool(re.search(r"WebGLRenderer|three\.module|getContext\(['\"]webgl", html)) \
                    or rel == "cosmology.html"  # preserved original homepage app, verbatim
                dirty = False
                # every anchored page carries its anchor as a metadata tag
                if has_head and not m and not args.stats:
                    meta = '<meta name="gaia-anchor" content="%s">\n' % ", ".join(anchor)
                    html = re.sub(r"</head>", meta + "</head>", html, count=1, flags=re.I)
                    dirty = True
                if best < args.threshold:
                    entry.update(status="unmatched",
                                 reason="best compatibility %d below threshold %d" % (best, args.threshold))
                else:
                    pool = [im for s, im in scored if s >= max(args.threshold, 0.6 * best)]
                    entry["pool_size"] = len(pool)
                    seed = int(hashlib.sha256((args.salt + "|" + rel).encode()).hexdigest(), 16)
                    pick = random.Random(seed).choice(pool)
                    entry.update(status="matched", image=pick["path"])
                    if is_app:
                        entry.update(status="skipped",
                                     reason="full-screen WebGL/preserved app — anchor carried, no body background")
                    elif not has_head:
                        entry.update(status="skipped", reason="no </head> to carry the insertion")
                    elif not args.stats:
                        relimg = os.path.relpath(pick["path"], os.path.dirname(rel) or ".")
                        style = BG_STYLE % relimg.replace(os.sep, "/")
                        if 'id="aphrodite-bg"' in html:
                            html = re.sub(r'<style id="aphrodite-bg">.*?</style>', style, html, count=1, flags=re.S)
                        else:
                            html = re.sub(r"</head>", style + "\n</head>", html, count=1, flags=re.I)
                        dirty = True
                if dirty:
                    open(full, "w", encoding="utf-8").write(html)
        manifest["pages"][rel] = entry
        stats[entry["status"]] = stats.get(entry["status"], 0) + 1

    manifest["stats"] = stats
    if not args.stats:
        json.dump(manifest, open(MANIFEST, "w"), indent=1)
    print(json.dumps(stats, indent=1))
    print("pool:", len(images), "pages:", len(pages))

if __name__ == "__main__":
    main()
