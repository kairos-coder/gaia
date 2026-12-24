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
import argparse, html as htmlmod, json, re, sys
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


def plate_svg(slug):
    """Deterministic illustration plate — same slug, same plate, no assets."""
    r = rng(hash_slug(slug + "-plate"))
    palettes = [("#2b2118","#b8860b","#7c2d12"),("#1d2a3a","#c9b98f","#7c2d12"),
                ("#33241a","#e8d9ae","#5b7553"),("#241a12","#d9a441","#8a3324")]
    ink, gold, acc = palettes[int(r() * len(palettes))]
    sunx, suny, sunr = 90 + int(r() * 620), 70 + int(r() * 90), 26 + int(r() * 34)
    hills = " ".join(f"{x},{300 - int(r() * 90)}" for x in range(0, 801, 100))
    stars = "".join(f'<circle cx="{int(r()*800)}" cy="{int(r()*180)}" r="{1+int(r()*2)}" fill="{gold}"/>'
                    for _ in range(28))
    gatex = 330 + int(r() * 140)
    return (f'<svg viewBox="0 0 800 360" role="img" aria-label="Invented plate for {htmlmod.escape(titleize(slug))}" '
            f'style="width:100%;height:auto;display:block;border:1px solid #c9b98f">'
            f'<rect width="800" height="360" fill="#f3ead3"/>{stars}'
            f'<circle cx="{sunx}" cy="{suny}" r="{sunr}" fill="none" stroke="{gold}" stroke-width="3"/>'
            f'<circle cx="{sunx}" cy="{suny}" r="{max(8,sunr//3)}" fill="{acc}"/>'
            f'<polyline points="0,360 {hills} 800,360" fill="{ink}" opacity="0.88"/>'
            f'<rect x="{gatex}" y="190" width="70" height="130" fill="#f3ead3" stroke="{ink}" stroke-width="4"/>'
            f'<path d="M{gatex} 190 Q{gatex+35} 130 {gatex+70} 190" fill="none" stroke="{ink}" stroke-width="4"/>'
            f'<circle cx="{gatex+35}" cy="255" r="7" fill="{acc}"/></svg>')

def entry_html(entry):
    """Static reader page for one entry — auto-generated by GitHub Actions
    beside entries/<slug>.json, so every entry is a shareable HTML page
    with its JSON embedded (JSON-LD) and linked, no SPA required."""
    slug, T = entry["slug"], entry["title"]
    paras = []
    for para in entry["body"]:
        if para.startswith("## "):
            head, _, rest = para.partition("\n")
            paras.append(f"<h2>{htmlmod.escape(head[3:])}</h2><p>{htmlmod.escape(rest)}</p>")
        else:
            paras.append(f"<p>{htmlmod.escape(para)}</p>")
    links = " · ".join(
        f'<a href="{l}.html">{htmlmod.escape(titleize(l))}</a>' for l in entry["links"])
    ld = json.dumps({"@context": "https://schema.org", "@type": "Article",
                     "headline": T, "genre": "INVENTION — NEVER RECORD",
                     "datePublished": entry["pressed"],
                     "isPartOf": "The Ealdforn Halupedia"}, ensure_ascii=False)
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{htmlmod.escape(T)} — The Ealdforn Halupedia</title>
<meta name="description" content="An invented encyclopedia entry. INVENTION — never record.">
<link rel="alternate" type="application/json" href="{slug}.json">
<script type="application/ld+json">{ld}</script>
<style>body{{margin:0;background:#241a12;color:#2b2118;font-family:Georgia,serif}}
main{{max-width:760px;margin:0 auto;background:#f3ead3;min-height:100vh;padding:26px 22px 60px}}
h1{{font-variant:small-caps;margin:6px 0}}h2{{font-variant:small-caps}}
.meta{{color:#7a6a52;font-style:italic;border-bottom:1px solid #c9b98f;padding-bottom:10px}}
article{{font-size:18px;line-height:1.65}}a{{color:#7c2d12}}
figure{{margin:18px 0}}figcaption{{font-size:14px;color:#7a6a52;font-style:italic;text-align:center}}
.foot{{font-size:14px;color:#7a6a52;border-top:1px solid #c9b98f;margin-top:28px;padding-top:10px}}</style>
</head><body><main>
<div class="meta"><a href="../">The Halupedia</a> · <a href="../#/index">Index of All Entries</a></div>
<h1>{htmlmod.escape(T)}</h1>
<div class="meta">INVENTION — NEVER RECORD · pressed {entry['pressed']} by the {entry['origin']} crawler</div>
<figure>{plate_svg(slug)}<figcaption>Plate: {htmlmod.escape(T)}, as imagined by the press. Also invented.</figcaption></figure>
<article>{''.join(paras)}
<p>See also: {links}.</p></article>
<div class="foot">Machine-readable twin: <a href="{slug}.json">{slug}.json</a> ·
<a href="../#/{slug}">Open in the Halupedia reader</a>. Sources: none. Footnotes: lies, labeled.</div>
</main></body></html>
"""

def write_entry_files(entry):
    ENTRIES_DIR.mkdir(exist_ok=True)
    (ENTRIES_DIR / f"{entry['slug']}.json").write_text(
        json.dumps(entry, indent=1, ensure_ascii=False) + "\n")
    (ENTRIES_DIR / f"{entry['slug']}.html").write_text(entry_html(entry))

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
             "html": f"entries/{slug}.html", "json": f"entries/{slug}.json",
             "inbound": len(inbound.get(slug, []))}
            for slug, e in sorted(entries.items())],
    }
    for slug in entries:
        jf = ENTRIES_DIR / f"{slug}.json"
        if jf.exists():
            (ENTRIES_DIR / f"{slug}.html").write_text(
                entry_html(json.loads(jf.read_text())))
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
                     f"(https://kairos-coder.github.io/gaia/halupedia/entries/{e['slug']}.html)"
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
    write_entry_files(entry)
    archive["entries"][slug] = {
        "title": entry["title"], "origin": origin,
        "pressed": entry["pressed"], "links": entry["links"],
    }
    print(f"pressed {slug} ({origin}) -> links {', '.join(entry['links'])}")
    return entry

def crawl(budget, depth, mine=False):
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
    # term-mining (opt-in --mine only; slow growth is the law):
    # press compound terms from the link vocabulary (deterministic order),
    # so the archive keeps growing on schedule even with no new searches.
    if mine and pressed_now < budget:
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
    ap.add_argument('--budget', type=int, default=1, help='max new entries per run')
    ap.add_argument('--depth', type=int, default=2, help='link-crawl depth from seeds')
    ap.add_argument('--add', metavar='TERM', help='queue a term in seeds.txt first')
    ap.add_argument('--mine', action='store_true', help='allow compound term-mining when frontier drains (off by default: slow, sustainable growth)')
    ap.add_argument('--index-only', action='store_true', help='regenerate index.json/INDEX.md, press nothing')
    args = ap.parse_args()
    if args.add:
        add_seed(args.add)
    if args.index_only:
        save_archive(load_archive()); sys.exit(0)
    sys.exit(0 if crawl(args.budget, args.depth, args.mine) >= 0 else 1)
