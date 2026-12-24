#!/usr/bin/env python3
"""Halupedia crawler — grows the pressed archive.

Reads seeds.txt (the queue), generates any missing entry deterministically
(same FNV-1a hash + mulberry32 rng + word pools as the browser press in
index.html, so a pressed entry reads identically to the in-browser one),
then crawls the cross-links those entries invent, pressing new terms as it
goes, up to a per-run budget. Entries land in entries/<slug>.json and the
register in archive.json. Everything is labeled INVENTION — never record.

Usage:
  crawler.py [--budget N] [--depth D]   crawl seeds + link frontier
  crawler.py --add "some term"          queue a term in seeds.txt, then crawl
Stdlib only. Run from anywhere; paths resolve beside this file.
"""
import argparse, json, re, sys
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
SEEDS_FILE = HERE / "seeds.txt"
ENTRIES_DIR = HERE / "entries"
ARCHIVE_FILE = HERE / "archive.json"
INDEX_FILE = HERE / "index.json"
INDEX_MD = HERE / "INDEX.md"

# --- word pools: MUST stay identical to index.html or pressed != browser ---
PLACES = ['the Elk River bottoms','a tidal shelf off Bucksport','the upper Penobscot','a caravanserai east of Samarkand','Londinium in the rain','a lighthouse that lists to port','the vest pocket of a sagamore','a granary town on the floodplain','the Nacre Observatory','a mansio on the road to Rome']
ERAS = ['the third winter of the long frost','c. 1200 BC, as the Sea Peoples were sighted','the year the river changed its mind','117 AD, under a sky no one recorded','the solstice the press refuses to date','a decade the chroniclers skipped','the reign of a king whose name is a footnote']
FIGURES = ['Bartram Pellbrick-Thwaite','a clerk named only in the margin','Mother Sable of the lower ferry','an unnamed woodpecker of unusual authority','the ninth keeper of the gate','a widow who kept the ledger in salt','Captain Ilex, retired from a navy of one boat']
PRACTICES = ['keeping a second ledger for things that had not happened','reading the sky before the cards, and the cards before the sky','leaving one chair empty at every council','burying the first draft under the threshold','counting grain and gold in separate columns, always','answering a question with a door instead of a description']
DECLINES = ['the press ran out of a particular ink','everyone who knew the second verse moved away','the river took the road, politely, over one spring','it was explained, and explanation is a kind of domestication','the last keeper sealed it in a monolith and walked off']
LINKWORDS = ['threshold','ledger','ferryman','ice-giant','vest-pocket','galactic-center','monolith','snowshoe-hare','footnote','tide-table','salt-keeper','ninth-gate','blank-road','charon-coin','winter-sky','rabbit-archive','door-without-description','second-ledger','empty-chair','drowned-road']

# --- JS arithmetic emulation (32-bit signed / unsigned) ---
def i32(x): x &= 0xFFFFFFFF; return x - 0x100000000 if x >= 0x80000000 else x
def u32(x): return x & 0xFFFFFFFF
def imul(a, b): return i32(u32(a) * u32(b))

def hash_slug(s):
    h = 2166136261
    for c in s:
        h = imul(i32(h) ^ ord(c), 16777619)
    return u32(h)

def rng(seed):
    a = i32(seed)
    def nxt():
        nonlocal a
        a = i32(a + 0x6D2B79F5)
        t = imul(a ^ (u32(a) >> 15), 1 | a)
        t = i32(i32(t + imul(t ^ (u32(t) >> 7), 61 | t)) ^ t)
        return u32(t ^ (u32(t) >> 14)) / 4294967296
    return nxt

def pick(r, arr): return arr[int(r() * len(arr))]

def slugify(s):
    s = re.sub(r'[^a-z0-9]+', '-', s.lower().strip()).strip('-')
    return s or 'the-void'

def titleize(slug):
    return ' '.join(w[:1].upper() + w[1:] for w in slug.split('-') if w)

def generate(slug, origin, hint=None):
    """Deterministic entry; pick order mirrors index.html generate()."""
    r = rng(hash_slug(slug)); T = titleize(slug)
    place, era, fig = pick(r, PLACES), pick(r, ERAS), pick(r, FIGURES)
    prac, dec = pick(r, PRACTICES), pick(r, DECLINES)
    links = []
    for _ in range(4):
        w = pick(r, LINKWORDS)
        if w not in links and w != slug:
            links.append(w)
    guard = 0
    while len(links) < 4 and guard < 50:
        w = pick(r, LINKWORDS); guard += 1
        if w not in links and w != slug:
            links.append(w)
    year = 1100 + int(r() * 850)
    L = [titleize(x) for x in links]
    body = [
        f"{T} is first attested — the press uses the word loosely — in {era}, at {place}, where {fig} is said to have formalized the practice of {prac}. No contemporary record survives, which the editors regard as consistent with the subject's character.",
        f"## Origins\nThe earliest account, dated by internal evidence to {year}, describes {T} as already old and already disputed. Two schools formed at once: those who held it a {L[0]} matter, and those who insisted it belonged with the {L[1]}. The quarrel outlived both schools and is now preserved as a courtesy.",
        f"## Practice\nIn its mature form, {T} required {prac}. Practitioners were known by their refusal to explain it to visitors, offering instead a door, a chair, or a walk to {place}. The {L[2]} is frequently confused with it and the confusion is, by house rule, never corrected in print.",
        f"## Decline and return\nThe practice faded when {dec}. It returns, as these things do, whenever someone clicks a link that was not there before — which is to say, now. See also the {L[3]}.",
    ]
    return {
        "slug": slug, "title": T, "label": "INVENTION — NEVER RECORD",
        "origin": origin, "pressed": date.today().isoformat(),
        "hints": [hint] if hint else [], "links": links, "body": body,
    }

def load_archive():
    if ARCHIVE_FILE.exists():
        return json.loads(ARCHIVE_FILE.read_text())
    return {"press": "The Ealdforn Halupedia", "label": "EVERY ENTRY: INVENTION — NEVER RECORD", "entries": {}}

def save_archive(archive):
    archive["count"] = len(archive["entries"])
    archive["updated"] = date.today().isoformat()
    ARCHIVE_FILE.write_text(json.dumps(archive, indent=1, ensure_ascii=False, sort_keys=True) + "\n")
    save_index(archive)

def save_index(archive):
    """The Index of All Entries — regenerated on every crawl, so it grows
    with every search pressed, seed added, and link followed. index.json
    feeds the live register page; INDEX.md is the human-readable twin."""
    entries = archive["entries"]
    inbound = {}
    for slug, e in entries.items():
        for link in e.get("links", []):
            inbound.setdefault(link, []).append(slug)
    by_origin = {}
    for e in entries.values():
        by_origin[e.get("origin", "?")] = by_origin.get(e.get("origin", "?"), 0) + 1
    frontier = sorted(set(inbound) - set(entries))
    index = {
        "press": "The Ealdforn Halupedia",
        "label": "EVERY ENTRY: INVENTION \u2014 NEVER RECORD",
        "updated": date.today().isoformat(),
        "count": len(entries),
        "by_origin": dict(sorted(by_origin.items())),
        "frontier_count": len(frontier),
        "frontier": [{"slug": f, "title": titleize(f),
                      "linked_from": sorted(inbound[f])} for f in frontier],
        "entries": [
            {"slug": slug, "title": e.get("title", titleize(slug)),
             "origin": e.get("origin"), "pressed": e.get("pressed"),
             "links": e.get("links", []),
             "inbound": len(inbound.get(slug, []))}
            for slug, e in sorted(entries.items())],
    }
    INDEX_FILE.write_text(json.dumps(index, indent=1, ensure_ascii=False) + "\n")
    lines = ["# The Halupedia \u2014 Index of All Entries", "",
             "Every entry: **INVENTION \u2014 NEVER RECORD**. "
             "This index is regenerated by `crawler.py` on every run: "
             "each search pressed, seed queued, and cross-link followed "
             "adds its entry here.", "",
             f"- **{len(entries)} entries pressed** "
             f"({', '.join(f'{v} {k}' for k, v in sorted(by_origin.items()))})",
             f"- **{len(frontier)} on the frontier** \u2014 linked to, not yet pressed",
             f"- Last pressed: {index['updated']}", ""]
    letter = None
    for e in index["entries"]:
        first = e["title"][:1].upper()
        if first != letter:
            letter = first
            lines += [f"## {letter}", ""]
        lines.append(f"- [{e['title']}]"
                     f"(https://kairos-coder.github.io/gaia/halupedia/#/{e['slug']})"
                     f" \u2014 {e['origin']}, pressed {e['pressed']}, "
                     f"{len(e['links'])} cross-links, cited by {e['inbound']}")
    if frontier:
        lines += ["", "## Frontier \u2014 awaiting the press", ""]
        lines += [f"- {titleize(f)} (linked from "
                  f"{', '.join(titleize(x) for x in sorted(inbound[f]))})"
                  for f in frontier]
    INDEX_MD.write_text("\n".join(lines) + "\n")
    print(f"index: {len(entries)} entries, {len(frontier)} frontier -> index.json + INDEX.md")

def read_seeds():
    if not SEEDS_FILE.exists(): return []
    out = []
    for line in SEEDS_FILE.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith('#'):
            out.append(slugify(line))
    return out

def add_seed(term):
    slug = slugify(term)
    if slug in read_seeds():
        print(f"seed already queued: {slug}"); return slug
    with SEEDS_FILE.open('a') as f:
        f.write(slug + "\n")
    print(f"seed queued: {slug}")
    return slug

def press(archive, slug, origin, hint=None):
    entry = generate(slug, origin, hint)
    ENTRIES_DIR.mkdir(exist_ok=True)
    (ENTRIES_DIR / f"{slug}.json").write_text(
        json.dumps(entry, indent=1, ensure_ascii=False) + "\n")
    archive["entries"][slug] = {
        "title": entry["title"], "origin": origin,
        "pressed": entry["pressed"], "links": entry["links"],
    }
    print(f"pressed {slug} ({origin}) -> links {', '.join(entry['links'])}")
    return entry

def crawl(budget, depth):
    archive = load_archive()
    pressed_now = 0
    # frontier: (slug, origin, hint, depth) — seeds first, then invented links
    frontier = [(s, 'seed', None, 0) for s in read_seeds()]
    seen = set()
    while frontier and pressed_now < budget:
        slug, origin, hint, d = frontier.pop(0)
        if slug in seen: continue
        seen.add(slug)
        if slug in archive["entries"]:
            entry_links = archive["entries"][slug]["links"]
        else:
            entry = press(archive, slug, origin, hint)
            pressed_now += 1
            entry_links = entry["links"]
        if d < depth:
            for link in entry_links:
                if link not in seen and link not in archive["entries"]:
                    frontier.append((link, 'crawl',
                                     f"mentioned in {titleize(slug)}", d + 1))
    # term-mining: seeds and link frontier drained but budget remains —
    # press compound terms from the link vocabulary (deterministic order),
    # so the archive keeps growing on schedule even with no new searches.
    if pressed_now < budget:
        compounds = [f"{a}-{b}" for a in LINKWORDS for b in LINKWORDS if a != b]
        compounds.sort(key=hash_slug)
        for slug in compounds:
            if pressed_now >= budget: break
            if slug in archive["entries"]: continue
            press(archive, slug, 'crawl', 'mined by the crawler from the link vocabulary')
            pressed_now += 1
    save_archive(archive)
    print(f"done: pressed {pressed_now} new, archive holds {len(archive['entries'])} entries")
    return pressed_now

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--budget', type=int, default=12, help='max new entries per run')
    ap.add_argument('--depth', type=int, default=2, help='link-crawl depth from seeds')
    ap.add_argument('--add', metavar='TERM', help='queue a term in seeds.txt first')
    ap.add_argument('--index-only', action='store_true', help='regenerate index.json/INDEX.md, press nothing')
    args = ap.parse_args()
    if args.add:
        add_seed(args.add)
    if args.index_only:
        save_archive(load_archive()); sys.exit(0)
    sys.exit(0 if crawl(args.budget, args.depth) >= 0 else 1)
