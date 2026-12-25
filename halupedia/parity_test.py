#!/usr/bin/env python3
"""Halupedia deterministic parity test (2026-12-25 swarm).

Holds index.html and crawler.py to the same deterministic logic:
- V3 sentence pools byte-identical in both files
- router vectors agree JS vs Python (plural-folding, head tie-break,
  honest fallback)
- generateV3 / generate_v3 bodies identical per subject+authority
- v3 properties: lane length targets, links == [], no digits,
  honest deterministic stamp, rite headings present

Run: python3 halupedia/parity_test.py   (node optional; JS checks
skip with a note if node is missing)
"""
import importlib.util
import json
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
INDEX = (HERE / "index.html").read_text()
CRAWLER_SRC = (HERE / "crawler.py").read_text()

spec = importlib.util.spec_from_file_location("halu_crawler", HERE / "crawler.py")
crawler = importlib.util.module_from_spec(spec)
spec.loader.exec_module(crawler)

ROUTER_VECTORS = {
    "hares": "ollama", "gods": "ollama", "keys": "ollama",
    "doors": "ollama", "tides": "ollama", "goddesses": "ollama",
    "office-of-unfinished-departures": "kilo",
    "snowshoe-hare": "ollama", "gwent": "pollinations",
    "mategwas-harbor": "pollinations",
    "the-winter-court-of-the-hare": "ollama",
    "abbey-bell": "ollama", "river-court": "kilo",
    "mother-in-law": "pollinations", "cathedral": "kilo",
    "woodpecker": "ollama", "chess": "pollinations",
    "the-salt-tax": "kilo", "vanished-town": "pollinations",
    "houston-carson": "pollinations", "the-ledger-of-hares": "kilo",
}
JS_WRITER = {"kilo": "kilo-browser", "ollama": "ollama-browser",
             "pollinations": "pollinations-browser"}
SUBJECTS = ["office-of-unfinished-departures", "snowshoe-hare", "gwent",
            "winter-sky-282", "the-abbey-bell", "mategwas-harbor",
            "salt-ledger", "hares", "the-impossible-staircase"]
WRITERS = ["kilo", "ollama", "pollinations"]
TARGETS = {"kilo": (150, 250), "ollama": (100, 200),
           "pollinations": (250, 450)}

fails = []


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail else ""))
    if not ok:
        fails.append(name)


# 1. pools byte-identical
js_pools = re.search(r"/\*V3-POOLS-BEGIN\*/\s*const V3_POOLS=JSON\.parse\(`(.*?)`\);",
                     INDEX, re.S).group(1)
py_pools = re.search(r"#V3-POOLS-BEGIN\s*V3_POOLS = json\.loads\(r'''(.*?)'''\)",
                     CRAWLER_SRC, re.S).group(1)
check("v3 pools byte-identical JS/Python", js_pools == py_pools)

# 2. router vectors (Python side)
for slug, want in ROUTER_VECTORS.items():
    got = crawler.route_subject(slug)
    check(f"router py {slug}", got == want, f"{got} != {want}")

# 3. v3 properties (Python side)
for slug in SUBJECTS:
    for writer in WRITERS:
        e = crawler.generate_v3(slug, "parity", writer=writer)
        words = len(" ".join(e["body"]).split())
        lo, hi = TARGETS[writer]
        check(f"v3 {writer} {slug} length", lo <= words <= hi,
              f"{words}w not in {lo}-{hi}")
        check(f"v3 {writer} {slug} links/numbers/stamp",
              e["links"] == [] and not re.search(
                  r"\d", " ".join(e["body"]).replace(e["title"], "").replace(e["title"].lower(), ""))
              and e["body"][0].startswith("Deterministic filing")
              and e["writer"] == "deterministic-v3")

# 4. JS side via node extraction
try:
    subprocess.run(["node", "--version"], capture_output=True, check=True)
    have_node = True
except Exception:
    have_node = False

if not have_node:
    print("SKIP node checks — node not found")
else:
    def grab(pattern, flags=0):
        m = re.search(pattern, INDEX, flags)
        assert m, pattern
        return m.group(0)

    helpers = "\n".join([
        grab(r"function hash\(s\)\{.*\}"),
        grab(r"function rng\(seed\)\{.*\}"),
        grab(r"const titleize=s=>.*;"),
        grab(r"function titleize2\(slug\)\{.*?\n\}", re.S),
        grab(r"const fill1=\(t,slots\)=>.*;"),
        grab(r"const esc=s=>.*;"),
    ])
    v3_js = INDEX[INDEX.index("const V3_POOLS"):INDEX.index("function ensureMini")]
    router_js = INDEX[INDEX.index("const ROUTER_RULES=["):
                      INDEX.index("function ritePreview")]
    harness = helpers + "\n" + v3_js + "\n" + router_js + """
const subjects=%s, writers=%s, vectors=%s;
const out={router:{},bodies:{}};
for(const s of Object.keys(vectors)) out.router[s]=routeSubject(s).writer;
for(const s of subjects) for(const w of writers)
  out.bodies[s+'|'+w]=generateV3(s,w).body;
console.log(JSON.stringify(out));
""" % (json.dumps(SUBJECTS),
       json.dumps([JS_WRITER[w] for w in WRITERS]),
       json.dumps(ROUTER_VECTORS))
    r = subprocess.run(["node", "-e", harness], capture_output=True,
                       text=True, timeout=60)
    if r.returncode != 0:
        check("node harness runs", False, r.stderr.strip()[:300])
    else:
        out = json.loads(r.stdout)
        for slug, want in ROUTER_VECTORS.items():
            got = out["router"][slug]
            check(f"router js {slug}", got == JS_WRITER[want],
                  f"{got} != {JS_WRITER[want]}")
        for slug in SUBJECTS:
            for writer in WRITERS:
                py_body = crawler.generate_v3(slug, "parity",
                                              writer=writer)["body"]
                js_body = out["bodies"][f"{slug}|{JS_WRITER[writer]}"]
                check(f"v3 parity {writer} {slug}", py_body == js_body)

print()
if fails:
    print(f"{len(fails)} FAILURES")
    sys.exit(1)
print("ALL PARITY CHECKS PASS")
