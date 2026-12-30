#!/usr/bin/env python3
"""Temple of Apollo integrity checks (Build Order 004).
Run from temples/apollo/:  python3 tests/validate.py
Exit 0 = all checks pass. No network, no writes."""
import json, re, subprocess, sys, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
fails = []
def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail and not ok else ""))
    if not ok: fails.append(name)

corpus = json.loads((root/"corpus/index.json").read_text())
passages = json.loads((root/"corpus/passages.json").read_text())
boot = json.loads((root/"apollo.boot.json").read_text())
html = (root/"index.html").read_text()
js = (root/"temple.js").read_text()

sources = corpus["sources"]; ps = passages["passages"]
check("corpus non-empty", len(sources) >= 13, str(len(sources)))
check("passages non-empty", len(ps) >= 18, str(len(ps)))
check("source ids unique", len({s["id"] for s in sources}) == len(sources))
check("passage ids unique", len({p["id"] for p in ps}) == len(ps))
by_id = {s["id"]: s for s in sources}
check("every passage source exists", all(p["source_id"] in by_id for p in ps))
check("passage classification matches parent",
      all(p["classification"] == by_id[p["source_id"]]["classification"] for p in ps))
check("classifications valid",
      all(s["classification"] in ("primary","later-tradition","scholarship") for s in sources))
check("core six present", sum(1 for s in sources if s.get("core_six")) == 6)
check("core six have passages",
      all(any(p["source_id"] == s["id"] for p in ps) for s in sources if s.get("core_six")))
check("every source has a passage", all(any(p["source_id"] == s["id"] for p in ps) for s in sources))
check("passage fields complete",
      all(all(p.get(k) for k in ("id","source_id","locator","classification","themes","paraphrase")) for p in ps))
check("boot version + hierarchy", bool(boot.get("version")) and len(boot.get("source_hierarchy",[])) == 5)
for dom_id in ("pronaos","library","adyton","stoa","grove","boot-status","corpus",
               "oracle-status","lane","omodel","question","ask","answer","retrieved",
               "export","import-file","records","records-search","records-count"):
    check(f"DOM id #{dom_id}", f'id="{dom_id}"' in html)
for ch in ("pronaos","library","adyton","stoa","grove"):
    check(f"nav chamber {ch}", f'data-ch="{ch}"' in html)
check("imagery attribution present", "Original house illustration" in html)
check("no scripted oracle fallback", "oracle is silent" in js and "no scripted stand-in" in js)
check("records key preserved", "temple-apollo-records-v1" in js)
check("passage provenance recorded", "passages_consulted" in js)
try:
    r = subprocess.run(["node","--check",str(root/"temple.js")], capture_output=True, text=True)
    check("temple.js syntax", r.returncode == 0, r.stderr[:200])
except FileNotFoundError:
    print("SKIP temple.js syntax — node not present")

print(f"\n{len(fails)} failure(s)" if fails else "\nAll checks passed.")
sys.exit(1 if fails else 0)
