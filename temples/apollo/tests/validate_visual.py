#!/usr/bin/env python3
"""Visual corpus validator — Build Order Fragment 2 (bridge hardening).
Fails loudly on phantom span_ids, duplicated/malformed identifiers,
unresolved references, scene layers without anchor citations, missing
evidence metadata, and rights claims without verification. Includes
in-memory negative tests that must be detected."""
import copy, json, os, re, sys
R = os.path.join(os.path.dirname(__file__), "..")
def L(p): return json.load(open(os.path.join(R, p)))
ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]*$")
EVIDENCE = {"ancient-evidence", "archaeological-documentation", "later-artistic-reception", "modern-reconstruction"}
CONFIDENCE = {"attested", "probable", "conjectural"}
RELATIONSHIP = {"depicts", "depicts-later-reception-of", "documents-site-of", "reconstructs", "associated-with"}
RIGHTS = {"public-domain", "house-original"}

def book_spans():
    html = open(os.path.join(R, "book-of-apollo.html"), encoding="utf-8").read()
    spans = {}
    for m in re.finditer(r'id="(hymn3-span-\d+)"[^>]*data-locator="([^"]+)"', html):
        spans.setdefault(m.group(1), []).append(m.group(2))
    return spans

def validate(assets, anchors, concepts, scenes, sources, passages, injection, spans):
    errs = []
    def ids(items, kind):
        seen = {}
        for it in items:
            i = it.get("id", "")
            if not ID_RE.match(i or ""): errs.append(f"{kind} malformed id: {i!r}")
            if i in seen: errs.append(f"{kind} duplicated id: {i}")
            seen[i] = it
        return seen
    A = ids(assets, "asset"); AN = ids(anchors, "anchor"); C = ids(concepts, "concept"); S = ids(scenes, "scene")
    for sid, locs in spans.items():
        if len(locs) > 1: errs.append(f"book duplicated span id: {sid} x{len(locs)}")
    for a in assets:
        for f in ("evidence_class", "rights_status", "rights_source", "derived_from"):
            if f not in a: errs.append(f"{a['id']} missing {f}")
        if a.get("evidence_class") not in EVIDENCE: errs.append(f"{a['id']} evidence_class {a.get('evidence_class')!r}")
        if a.get("rights_status") not in RIGHTS: errs.append(f"{a['id']} rights_status {a.get('rights_status')!r}")
        if a.get("rights_status") == "public-domain" and not a.get("rights_source"): errs.append(f"{a['id']} public-domain without rights_source")
        if not (a.get("rights") or {}).get("verified"): errs.append(f"{a['id']} rights without verified date")
        if a.get("derived_from") and a["derived_from"] not in A: errs.append(f"{a['id']} derived_from unresolved: {a['derived_from']}")
        if a.get("local_file") and not os.path.exists(os.path.join(R, a["local_file"])): errs.append(f"{a['id']} missing local_file {a['local_file']}")
    for an in anchors:
        t = an.get("target") or {}
        if an.get("asset_id") not in A: errs.append(f"{an['id']} asset unresolved: {an.get('asset_id')}")
        if t.get("source_id") not in sources: errs.append(f"{an['id']} source unresolved: {t.get('source_id')}")
        if t.get("passage_id") and t["passage_id"] not in passages: errs.append(f"{an['id']} passage unresolved: {t['passage_id']}")
        if t.get("concept_id") and t["concept_id"] not in C: errs.append(f"{an['id']} concept unresolved: {t['concept_id']}")
        sp = t.get("span_id")
        if sp is not None:
            if not re.match(r"^hymn3-span-\d+$", sp): errs.append(f"{an['id']} malformed span_id: {sp!r}")
            elif sp not in spans: errs.append(f"{an['id']} phantom span_id (not in Book): {sp}")
            elif t.get("locator") and spans[sp][0] not in t["locator"].replace("–", "-"): errs.append(f"{an['id']} locator {t['locator']!r} != Book {spans[sp][0]!r}")
        if an.get("confidence") not in CONFIDENCE: errs.append(f"{an['id']} confidence {an.get('confidence')!r}")
        if an.get("relationship_type") not in RELATIONSHIP: errs.append(f"{an['id']} relationship_type {an.get('relationship_type')!r}")
        if an.get("relationship_type") != an.get("relationship"): errs.append(f"{an['id']} relationship_type != relationship")
        if an.get("evidence_class") not in EVIDENCE: errs.append(f"{an['id']} evidence_class {an.get('evidence_class')!r}")
    for s in scenes:
        for l in s.get("layers", []):
            if l.get("asset_id") not in A: errs.append(f"{s['id']} layer asset unresolved: {l.get('asset_id')}")
            if not l.get("anchor_ids"): errs.append(f"{s['id']} layer {l.get('layer')} cites no anchor")
            for aid in l.get("anchor_ids", []):
                if aid not in AN: errs.append(f"{s['id']} layer anchor unresolved: {aid}")
                elif AN[aid]["asset_id"] != l.get("asset_id"): errs.append(f"{s['id']} layer anchor {aid} belongs to another asset")
        if not os.path.exists(os.path.join(R, s["path"])): errs.append(f"{s['id']} path missing: {s['path']}")
    inc = injection.get("include") or {}
    pools = {"sources": sources, "passages": passages, "concepts": set(C), "assets": set(A), "anchors": set(AN), "scenes": set(S)}
    for k, pool in pools.items():
        for x in inc.get(k, []):
            if x not in pool: errs.append(f"injection {k} unresolved: {x}")
    for sp in inc.get("book_spans", []):
        if not re.match(r"^hymn3-span-\d+$", sp or ""): errs.append(f"injection malformed book_span: {sp!r}")
        elif sp not in spans: errs.append(f"injection phantom book_span (not in Book): {sp}")
    return errs

def main():
    assets = L("corpus/assets.json")["assets"]; anchors = L("corpus/anchors.json")["anchors"]
    concepts = L("corpus/concepts.json")["concepts"]; scenes = L("corpus/scenes.json")["scenes"]
    sources = {s["id"] for s in L("corpus/index.json")["sources"]}
    passages = {p["id"] for p in L("corpus/passages.json")["passages"]}
    injection = L("injections/python-and-delphi.json"); spans = book_spans()
    errs = validate(assets, anchors, concepts, scenes, sources, passages, injection, spans)
    if len(spans) != 23: errs.append(f"book span count {len(spans)} != 23")
    def mutated(fn):
        a, an, c, s, i, sp = (copy.deepcopy(x) for x in (assets, anchors, concepts, scenes, injection, spans))
        fn(a, an, c, s, i, sp)
        return validate(a, an, c, s, sources, passages, i, sp)
    tests = {
        "nonexistent span_id": lambda a, an, c, s, i, sp: an[0]["target"].update(span_id="hymn3-span-99"),
        "malformed span_id": lambda a, an, c, s, i, sp: an[0]["target"].update(span_id="Span 18!"),
        "duplicated asset id": lambda a, an, c, s, i, sp: a.append(dict(a[0])),
        "duplicated book span": lambda a, an, c, s, i, sp: sp.update({"hymn3-span-1": ["Hymn 3.1-18"] * 2}),
        "malformed asset id": lambda a, an, c, s, i, sp: a[0].update(id="Asset Motte!"),
        "phantom injection span": lambda a, an, c, s, i, sp: i["include"]["book_spans"].append("hymn3-span-42"),
        "missing confidence": lambda a, an, c, s, i, sp: an[0].pop("confidence"),
        "unresolved derived_from": lambda a, an, c, s, i, sp: a[0].update(derived_from="asset-nope"),
    }
    for name, fn in tests.items():
        if not mutated(fn): errs.append(f"negative test NOT detected: {name}")
    if errs:
        print("FAIL"); [print(" -", e) for e in errs]; sys.exit(1)
    print(f"visual corpus OK: {len(assets)} assets, {len(anchors)} anchors, {len(concepts)} concepts, {len(scenes)} scene(s), {len(spans)} Book span ids resolve, injection resolves, {len(tests)} negative tests detected")

if __name__ == "__main__":
    main()
