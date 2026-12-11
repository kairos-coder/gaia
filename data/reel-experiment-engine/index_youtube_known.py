#!/usr/bin/env python3
"""Index the 131 known YouTube videos into the reel experiment engine.
Idempotent: matched by YouTube videoId in publication URL / video.youtube_video_id.
Remaining ~112 channel videos intentionally skipped (Tribune 2026-12-11: just the 131).
Current metrics are lifetime-as-of snapshot, NOT 24h/72h same-age metrics.
"""
import json, re, csv, pathlib, collections, datetime
BASE = pathlib.Path(__file__).parent
YT = json.load(open(BASE/"all-videos-inventory/youtube-known.json"))["videos"]
led = json.load(open(BASE/"ledger.json"))
videos, pubs = led["videos"], led["publications"]
AS_OF = "2026-12-11"

def slugify(s, n=48):
    s = s.lower().replace("#", " ")
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return (s[:n].strip("-") or "untitled")
def dur_s(d):
    if not d or d == "P0D": return ""
    m = re.match(r"P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", d)
    if not m: return ""
    dd, h, mi, ss = [int(x or 0) for x in m.groups()]
    return dd*86400 + h*3600 + mi*60 + ss
STOP = set("the a an of from and or to in on for with part act ii iii iv shorts ealdforn digital divination archive card".split())
def core(title):
    t = re.sub(r"#\w+", "", title)
    t = re.split(r"—|–|\|| - ", t)[0]
    words = [w for w in slugify(t, 80).split("-") if w and w not in STOP and not w.isdigit()]
    return "-".join(words[:4]) or slugify(title)
def classify(title, fmt):
    t = title.lower()
    if fmt == "live": return ("live-stream", "identity")
    if any(k in t for k in ["fake show", "testing", "webcam"]): return ("live-test", "identity")
    if any(k in t for k in ["pick a card", "tarot", "natal chart"]): return ("tarot", "curiosity")
    if any(k in t for k in ["meridian", "lantern", "lox", "cannibal", "mategwas", "western", "rider", "stampede", "fox"]): return ("story", "curiosity")
    if any(k in t for k in ["athena", "poseidon", "ouranos", "arachne", "goddess", "god ", "mythology", "gaia", "cerberus", "acheron", "phoenix", "serpent"]): return ("mythological", "curiosity")
    if "archive" in t or "sigil" in t: return ("archive-card", "curiosity")
    if "ealdforn" in t or "divination" in t: return ("ealdforn-promo", "identity")
    if re.match(r"^(january|february|march|april|may|june|july|august|september|october|november|december) \d", t): return ("daily-post", "identity")
    return ("youtube-archive", "curiosity")

def yt_id_from_url(u):
    m = re.search(r"(?:shorts/|v=|youtu\.be/)([\w-]{6,})", u or "")
    return m.group(1) if m else ""
by_yt = {}
for v in videos:
    if v.get("youtube_video_id"): by_yt[v["youtube_video_id"]] = v
for p in pubs:
    if p["platform"] == "YouTube":
        yid = yt_id_from_url(p["url"])
        v = next((x for x in videos if x["video_id"] == p["video_id"]), None)
        if yid and v: by_yt.setdefault(yid, v)
pub_by_yt = {yt_id_from_url(p["url"]): p for p in pubs if p["platform"] == "YouTube" and yt_id_from_url(p["url"])}

next_eal = max(int(v["video_id"].split("-")[1]) for v in videos) + 1
next_pub = max(int(p["publication_id"].split("-")[1]) for p in pubs) + 1
used_slugs = {v["slug"] for v in videos}
added = updated = 0
# oldest first so new EAL IDs run chronologically
for y in sorted(YT, key=lambda x: x["publishedAt"]):
    yid, title, fmt = y["videoId"], y["title"], y["format"]
    fam, hook = classify(title, fmt)
    v = by_yt.get(yid)
    if v is None:
        eid = f"EAL-{next_eal:04d}"; pid = f"PROMPT-{next_eal:04d}"; next_eal += 1
        slug = slugify(title)
        if slug in used_slugs: slug = f"{slug}-{yid.lower()[:6]}"
        used_slugs.add(slug)
        c = core(title)
        anchor_id = f"anchor:{c}"
        tokens = sorted(set([c, fam, hook] + [w for w in slugify(title, 100).split("-") if w not in STOP and len(w) > 2]))
        v = {
            "video_id": eid, "prompt_id": pid, "prompt_text": "",
            "prompt_source": "youtube archive backfill 2026-12-11 (exact prompt unknown; not fabricated)",
            "slug": slug, "title": title, "creative_family": fam, "hook_type": hook,
            "hook_text": title, "subject": title.split("—")[0].strip(),
            "visual_style": "", "opening_frame": "", "caption_structure": "youtube title (archive)",
            "duration_s": dur_s(y.get("duration")), "aspect": "9:16" if fmt == "short" else "",
            "door_url": "https://kairos-coder.github.io/divination/",
            "qc_flags": "", "cohort_id": f"youtube-known-{fmt}", "experiment_id": "",
            "variant": "", "variable_changed": "", "status": "published",
            "source_file": "", "created_date": y["publishedAt"][:10],
            "semantic_anchor": {
                "anchor_id": anchor_id, "label": title.split("—")[0].strip(), "family": fam,
                "shelf_door": "https://kairos-coder.github.io/divination/",
                "entities": tokens[:6], "setting": [], "action": [], "mood": [hook],
                "palette_material": [], "celestial": [w for w in tokens if w in ("sun","moon","star","sky","phoenix")],
                "tokens": tokens,
                "match_weights": {"anchor_id":5,"entities":3,"celestial":3,"setting":2,"family":2,"action":1,"mood":1,"palette_material":1}},
            "local_file": "", "local_file_exists": False,
            "prompt_variations": [
                {"variation_id": f"{pid}-V1", "status": "realized", "axis": "subject", "value": c,
                 "anchor_id": anchor_id, "sibling_video_ids": [], "sibling_variations": {}, "prompt_text": "",
                 "note": "archive variation of its semantic anchor; siblings share anchor"},
                {"variation_id": f"{pid}-P1", "status": "planned", "axis": "hook_type", "value": "",
                 "anchor_id": anchor_id, "sibling_video_ids": [], "prompt_text": "",
                 "note": "slot only — change one axis vs realized"}],
        }
        videos.append(v); by_yt[yid] = v; added += 1
    else:
        updated += 1
    # enrich video with youtube identity (all 131)
    if v["slug"].startswith("untitled") or v["slug"] in ("and", ""):
        ns = slugify(title)
        if ns in used_slugs and ns != v["slug"]: ns = f"{ns}-{yid.lower()[:6]}"
        used_slugs.discard(v["slug"]); v["slug"] = ns; used_slugs.add(ns)
        for p0 in pubs:
            if p0["video_id"] == v["video_id"]: p0["slug"] = ns
    v["youtube_video_id"] = yid; v["youtube_title"] = title
    v.setdefault("title", title)
    v["youtube_format"] = fmt; v["thumbnail_url"] = y.get("thumbnail", "")
    v["youtube_published_at"] = y["publishedAt"]
    if not v.get("duration_s"): v["duration_s"] = dur_s(y.get("duration"))
    # publication
    p = pub_by_yt.get(yid)
    if p is None:
        p = {"publication_id": f"PUB-{next_pub:04d}", "video_id": v["video_id"], "slug": v["slug"],
             "platform": "YouTube", "account": "@Digital_Divination", "url": y["url"],
             "published_date": y["publishedAt"][:10], "published_at_est": "",
             "check_24h_due": "", "check_72h_due": "",
             "notes": "archive backfill; lifetime metrics snapshot, not same-age",
             "verdict": "", "repost_decision": ""}
        for a in ("24h", "72h"):
            for m in ("views","reach","likes","comments","shares","saves","follows_gained","profile_visits","avg_view_duration_s","retention_pct","door_clicks","charon_conversions","revenue_usd"):
                p[f"{m}_{a}"] = ""
        pubs.append(p); pub_by_yt[yid] = p; next_pub += 1
    p["views_current"] = y.get("viewCount", "")
    p["likes_current"] = y.get("likeCount", "")
    p["comments_current"] = y.get("commentCount", "")
    p["analytics_views"] = y.get("analytics_views", "")
    p["engaged_views"] = y.get("engagedViews", "")
    p["est_minutes_watched"] = y.get("estMinutesWatched", "")
    p["metrics_as_of"] = AS_OF
    p["metrics_kind"] = "lifetime_snapshot"

# sibling links within anchors
by_anchor = collections.defaultdict(list)
for v in videos:
    a = (v.get("semantic_anchor") or {}).get("anchor_id")
    if a: by_anchor[a].append(v["video_id"])
for v in videos:
    a = (v.get("semantic_anchor") or {}).get("anchor_id")
    sibs = [x for x in by_anchor.get(a, []) if x != v["video_id"]]
    for var in v.get("prompt_variations", []):
        if var.get("status") == "realized": var["sibling_video_ids"] = sibs

led["generated"] = AS_OF
led["note"] = ("131 known YouTube videos indexed 2026-12-11 (36 pre-existing + 95 archive); "
               "remaining ~112 channel videos skipped by Tribune's order. views_current = lifetime snapshot, not 24h/72h.")
json.dump(led, open(BASE/"ledger.json", "w"), indent=1)

# reels-index.json rebuild (linked both ways)
anchors, families = {}, collections.defaultdict(list)
pubs_by_video = collections.defaultdict(list)
for p in pubs: pubs_by_video[p["video_id"]].append(p)
for v in videos:
    families[v["creative_family"]].append(v["video_id"])
    a = v.get("semantic_anchor") or {}
    if a:
        e = anchors.setdefault(a["anchor_id"], {"anchor_id": a["anchor_id"], "label": a.get("label",""),
            "families": [], "reel_ids": [], "tokens": set(), "variation_axes": set()})
        e["reel_ids"].append(v["video_id"]); e["tokens"].update(a.get("tokens", []))
        if v["creative_family"] not in e["families"]: e["families"].append(v["creative_family"])
        for var in v.get("prompt_variations", []):
            if var.get("axis"): e["variation_axes"].add(var["axis"])
for e in anchors.values():
    e["tokens"] = sorted(e["tokens"]); e["variation_axes"] = sorted(e["variation_axes"]); e["reel_count"] = len(e["reel_ids"])
reels = []
for v in videos:
    r = dict(v)
    r["publications"] = pubs_by_video.get(v["video_id"], [])
    r["links"] = {p["platform"]: p["url"] for p in r["publications"] if p.get("url")}
    yt_pub = next((p for p in r["publications"] if p["platform"] == "YouTube"), None)
    r["views_current"] = yt_pub.get("views_current", "") if yt_pub else ""
    reels.append(r)
idx = {"schema": "ealdforn-reels-index/1", "generated": AS_OF,
       "description": "Big JSON index: reels linked to local file / YouTube, publications, semantic anchor (Aphrodite matching) and prompt variations. 131 known YouTube videos indexed; ~112 remaining channel videos skipped by order.",
       "counts": {"reels": len(videos), "publications": len(pubs), "anchors": len(anchors),
                  "families": len(families), "youtube_indexed": len(by_yt),
                  "local_files_found": sum(1 for v in videos if v.get("local_file_exists"))},
       "anchors": anchors, "families": {k: {"family": k, "reel_ids": v, "reel_count": len(v)} for k, v in sorted(families.items())},
       "reels": reels, "experiments": led.get("experiments", [])}
json.dump(idx, open(BASE/"reels-index.json", "w"), indent=1)

# CSVs
def write_csv(path, rows, fields):
    with open(path, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore"); w.writeheader()
        for r in rows: w.writerow(r)
vrows = []
for v in videos:
    r = {k: v.get(k, "") for k in ("video_id","prompt_id","prompt_text","prompt_source","slug","title","creative_family","hook_type","hook_text","subject","visual_style","opening_frame","caption_structure","duration_s","aspect","door_url","qc_flags","cohort_id","experiment_id","variant","variable_changed","status","source_file","created_date","local_file","youtube_video_id","youtube_format","youtube_published_at","thumbnail_url")}
    a = v.get("semantic_anchor") or {}
    r["semantic_anchor_id"] = a.get("anchor_id", ""); r["semantic_anchor_label"] = a.get("label", "")
    vrows.append(r)
write_csv(BASE/"videos.csv", vrows, list(vrows[0].keys()))
pfields = []
for p in pubs:
    for k in p:
        if k not in pfields: pfields.append(k)
write_csv(BASE/"ledger.csv", pubs, pfields)
print(f"added={added} updated_existing={updated} videos={len(videos)} pubs={len(pubs)} anchors={len(anchors)} families={len(families)} yt_indexed={len(by_yt)}")
print("top views:", sorted([(p.get('views_current') or 0, p['slug']) for p in pubs if p['platform']=='YouTube'], reverse=True)[:5])
