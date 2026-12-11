#!/usr/bin/env python3
"""Extend ledger.json with semantic_anchor (Aphrodite anchor) + prompt_variations
per reel, and emit reels-index.json: the big linked JSON index
(anchors -> reels -> publications, families -> reels, variation siblings).
Idempotent: re-running recomputes anchors/variations, preserves metrics/publications.
Exact prompt text is never invented: planned variations carry blank prompt_text.
"""
import json, csv, os, collections, datetime

BASE = os.path.dirname(os.path.abspath(__file__))
WS = os.path.expanduser("~/workspace")
ledger = json.load(open(os.path.join(BASE, "ledger.json")))
videos, pubs = ledger["videos"], ledger["publications"]

# slug -> (anchor_id, label, entities, setting, action, mood, palette_material, celestial)
A = {
"01-tower-falls":("tarot-tower","The Tower falls",["tower","lightning"],["storm sky","ruin"],["falling","clearing"],["dramatic","ominous"],["stone","dark sky"],[]),
"02-hermit-lantern":("tarot-hermit","Hermit carries lantern",["hermit","lantern"],["night path"],["walking","carrying light"],["solitary","curious"],["warm lantern glow","dark cloak"],[]),
"03-temple-door":("temple-door","Temple door / threshold",["temple","door"],["sacred architecture"],["opening"],["inviting","reverent"],["stone","golden light"],[]),
"04-cards-and-sky-phone":("cards-and-sky","Cards and sky on phone",["phone","tarot cards","milky way"],["night sky"],["holding","drawing"],["intimate","secret"],["glass","starlight"],["milky way"]),
"05-prophet-sunrise":("prophet-sunrise","Prophet at sunrise",["prophet","birds"],["dawn horizon"],["watching","proclaiming"],["hopeful","advent"],["golden dawn"], ["sunrise"]),
"06-athena-owl-seed":("athena-owl","Athena owl and seed",["athena","owl","seed"],["library"],["guarding","planting"],["wise","quiet"],["marble","feather","parchment"],[]),
"07-three-cards-weather":("three-cards","Three cards, weather not verdict",["tarot cards","hands"],["reading table"],["dealing","revealing"],["curious","personal"],["card stock","warm light"],[]),
"08-ash-world-kin":("ash-world-kin","Ash World-Kin tree",["ash tree","yggdrasil","world tree"],["gaia","cosmos"],["growing","branching"],["spectacular","sacred"],["bark","leaves","starlight"],["stars"]),
"09-tribes-run-country":("tribes-country","Tribes run the country",["chieftain","banner","tribe"],["valley","open country"],["running","marching"],["wild","nomadic"],["banner cloth","grassland"],[]),
"10-petitioner-keep":("petitioner-keep","Petitioner before the Keep",["petitioner","throne"],["throne hall","keep"],["petitioning","ruling"],["tense","judgment"],["stone hall","torchlight"],[]),
"11-stone-gate-light":("stone-gate","Stone gate of light",["hooded figure","stone gate"],["gate","mist"],["passing through"],["mysterious","threshold"],["stone","golden mist"],[]),
"12-kneeling-petitioner":("petitioner-keep","Petitioner before the Keep",["petitioner","guards"],["throne hall","keep"],["kneeling","petitioning"],["grim","submissive"],["torchlight","iron"],[]),
"13-snow-cabin-window":("snow-cabin","Snow cabin window, Advent",["hooded figure","cabin","window"],["snow","night forest"],["waiting","watching"],["quiet","advent","lonely"],["snow","warm window light"],[]),
"14-hare-banner-village":("hare-banner","Hare banner over village",["hare","mategwas","banner","village"],["village"],["flying banner"],["storybook","cheerful"],["banner cloth","timber"],[]),
"15-hare-round-door":("hare-round-door","Mategwas at round door",["hare","mategwas","round door"],["burrow door","garden"],["arriving","knocking"],["charming","threshold"],["wood","earth","greenery"],[]),
"16-plain-golden-banner":("hare-banner","Hare banner over village",["banner","village"],["village"],["flying banner"],["storybook","blank"],["golden banner cloth","timber"],[]),
"17-ledger-quill":("ledger-quill","Ledger and quill, memory",["ledger","quill"],["archive","desk"],["writing","recording"],["scholarly","mnemosyne"],["parchment","ink","candlelight"],[]),
"18-harvest-feast-lanterns":("harvest-feast","Harvest feast lanterns",["harvest table","lanterns","tribe"],["feast ground","dusk"],["feasting","gathering"],["warm","communal"],["lantern glow","harvest food"],[]),
"19-council-round-table":("council-table","Council round table",["council","robed figures","round table"],["council chamber"],["deliberating"],["solemn","senatorial"],["candlelight","dark wood"],[]),
"20-keeper-lantern-door":("keeper-lantern-door","Keeper with lantern at door",["keeper","lantern","door"],["threshold"],["guarding","guiding"],["heroic","mysterious"],["iron","bone","lantern glow"],[]),
"21-sky-chart-dec11":("galactic-sunrise","Sun rises toward Galactic Center",["sun","chart wheel"],["maine coast","dawn"],["rising","chart forming"],["factual","procedural"],["golden chart lines","dawn sky"],["sun 19 sagittarius","moon capricorn","galactic center"]),
"22-boom-constellations-galactic":("galactic-sunrise","Sun rises toward Galactic Center",["constellations","milky way","sun"],["starfield panorama","360 sky"],["panning","rising"],["awe","boom"],["starfield","golden lines"],["constellations","galactic center","sagittarius"]),
"23-forest-galactic-sunrise":("galactic-sunrise","Sun rises toward Galactic Center",["milky way","sun","pines"],["forest","dawn"],["rising"],["quiet","awe"],["pine silhouette","dawn gold"],["galactic center","milky way"]),
"24-glyph-sky-giant-sun":("galactic-sunrise","Sun rises toward Galactic Center",["glyphs","giant sun"],["glyph sky"],["rising"],["cluttered","abstract"],["glyph marks","bright sun"],["galactic center"]),
"25-lake-galactic-sunrise":("galactic-sunrise","Sun rises toward Galactic Center",["milky way","sun"],["maine lake","bay","water","dawn"],["rising","reflecting"],["best","serene","awe"],["water reflection","dawn gold"],["galactic center","milky way","sagittarius"]),
"26-pink-galactic-sunrise":("galactic-sunrise","Sun rises toward Galactic Center",["galactic core","sun"],["dawn horizon"],["rising"],["vivid","awe"],["pink core","dawn"],["galactic center","milky way"]),
"27-chart-sunrise-83":("galactic-sunrise","Sun rises toward Galactic Center",["chart wheel","sun"],["maine coast","dawn"],["rising","chart fading"],["factual","close"],["golden chart lines","dawn sky"],["galactic center","astrological chart"]),
"telos-keeper-mask":("telos-face","Telos face",["telos","keeper mask"],["portrait void"],["watching","following"],["uncanny","default face"],["bone","iron"],[]),
"telos-porcelain-fire":("telos-face","Telos face",["telos","porcelain face"],["portrait void","fire"],["watching"],["uncanny","burning"],["cracked porcelain","star eye","flame"],[]),
"telos-porcelain-centered":("telos-face","Telos face",["telos","porcelain face"],["portrait void"],["watching","centered"],["uncanny","still"],["cracked porcelain","star eye","mosaic"],[]),
"telos-laurel-marble":("telos-face","Telos face",["telos","marble bust","laurel"],["portrait void"],["watching"],["classical","solemn"],["marble","laurel"],[]),
"telos-porcelain-mosaic":("telos-face","Telos face",["telos","porcelain face"],["portrait void"],["watching"],["uncanny","mosaic"],["cracked porcelain","mosaic tile","star eye"],[]),
"telos-hare":("telos-face","Telos face",["telos","hare","mategwas"],["portrait void"],["watching"],["trickster","teaching"],["fur","long ears"],[]),
"telos-bronze-woman":("telos-face","Telos face",["telos","bronze woman"],["portrait void"],["watching"],["classical"],["bronze"],[]),
"telos-porcelain-tilt":("telos-face","Telos face",["telos","porcelain face"],["portrait void"],["tilting","watching"],["uncanny"],["cracked porcelain","star eye"],[]),
"telos-blue-marble":("telos-face","Telos face",["telos","marble bust"],["portrait void"],["watching"],["classical","cold"],["blue marble"],[]),
"telos-white-marble":("telos-face","Telos face",["telos","marble bust"],["portrait void"],["watching"],["classical","pure"],["white marble"],[]),
"telos-weathered-marble":("telos-face","Telos face",["telos","marble bust"],["portrait void"],["watching"],["ancient","ruined"],["weathered marble"],[]),
"telos-marble-profile":("telos-face","Telos face",["telos","marble profile"],["portrait void"],["watching in profile"],["classical"],["marble"],[]),
"sky-ringed-planet-starbeam":("galactic-sunrise","Sun rises toward Galactic Center",["ringed planet","starbeam"],["starfield","water","dawn"],["beaming","rising"],["awe"],["starfield","water reflection"],["saturn","galactic center"]),
"sky-planet-meteor-lake":("galactic-sunrise","Sun rises toward Galactic Center",["planet","meteor"],["lake","starfield","dawn"],["falling","rising"],["awe","geminid"],["starfield","water reflection"],["meteor","galactic center"]),
"sky-comet-to-saturn":("galactic-sunrise","Sun rises toward Galactic Center",["comet","saturn"],["starfield","dawn"],["travelling","rising"],["awe"],["starfield","comet tail"],["comet","saturn","galactic center"]),
"sky-meteor-sunset-water":("galactic-sunrise","Sun rises toward Galactic Center",["meteor","sun"],["water","sunset dawn"],["falling","rising"],["awe"],["water reflection","golden light"],["meteor","galactic center"]),
}
# distinguishing variation value per reel (axis -> value), vs anchor canonical
VAR = {
"10-petitioner-keep":("tone","clean ruling"),"12-kneeling-petitioner":("tone","grim kneeling"),
"14-hare-banner-village":("banner","hare crest"),"16-plain-golden-banner":("banner","blank"),
"21-sky-chart-dec11":("render","procedural chart HOLD"),"22-boom-constellations-galactic":("setting","constellation 360 pan"),
"23-forest-galactic-sunrise":("setting","forest"),"24-glyph-sky-giant-sun":("setting","glyph sky"),
"25-lake-galactic-sunrise":("setting","maine bay/lake (best)"),"26-pink-galactic-sunrise":("palette","pink core"),
"27-chart-sunrise-83":("render","chart wheel overlay"),
"sky-ringed-planet-starbeam":("celestial_object","ringed planet"),"sky-planet-meteor-lake":("celestial_object","meteor over lake"),
"sky-comet-to-saturn":("celestial_object","comet to saturn"),"sky-meteor-sunset-water":("celestial_object","meteor over water"),
}
TELOS_FILES = {"telos-keeper-mask":"08-keeper-mask.mp4","telos-porcelain-fire":"10-porcelain-fire.mp4",
"telos-porcelain-centered":"11-porcelain-centered.mp4","telos-laurel-marble":"02-laurel-marble.mp4",
"telos-porcelain-mosaic":"12-porcelain-mosaic.mp4","telos-hare":"05-hare.mp4","telos-bronze-woman":"07-bronze-woman.mp4",
"telos-porcelain-tilt":"09-porcelain-tilt.mp4","telos-blue-marble":"01-blue-marble.mp4",
"telos-white-marble":"03-white-marble.mp4","telos-weathered-marble":"04-weathered-marble.mp4",
"telos-marble-profile":"06-marble-profile.mp4"}

def slugify(s): return s.lower().replace(" ","-").replace("/","-")

for v in videos:
    slug = v["slug"]
    if slug in TELOS_FILES:
        v["source_file"] = f"telos-many-faces/loops/{TELOS_FILES[slug]}"
    aid,label,ent,setg,act,mood,pal,cel = A[slug]
    axis,value = VAR.get(slug, ("material" if aid=="telos-face" else "subject",
                                pal[0] if aid=="telos-face" else v["subject"].lower()))
    tokens = sorted(set([aid, v["creative_family"], v["hook_type"]] +
        [slugify(x) for x in ent+setg+act+mood+pal+cel]))
    v["semantic_anchor"] = {
        "anchor_id": f"anchor:{aid}", "label": label, "family": v["creative_family"],
        "shelf_door": v["door_url"], "entities": ent, "setting": setg, "action": act,
        "mood": mood, "palette_material": pal, "celestial": cel,
        "tokens": tokens,  # flat Aphrodite match keys: page anchor ∩ reel anchor
        "match_weights": {"anchor_id": 5, "entities": 3, "celestial": 3, "setting": 2,
                          "family": 2, "action": 1, "mood": 1, "palette_material": 1},
    }
    v["_var_axis"], v["_var_value"] = axis, value
    # local file link check
    rel = v["source_file"]
    cand = [os.path.join(WS,"your_files",rel), os.path.join(WS,rel)]
    hit = next((c for c in cand if os.path.exists(c)), None)
    v["local_file"] = os.path.relpath(hit, WS) if hit else rel
    v["local_file_exists"] = bool(hit)

by_anchor = collections.defaultdict(list)
for v in videos: by_anchor[v["semantic_anchor"]["anchor_id"]].append(v)

for v in videos:
    sibs = [s for s in by_anchor[v["semantic_anchor"]["anchor_id"]] if s["video_id"]!=v["video_id"]]
    realized = [{
        "variation_id": f"{v['prompt_id']}-V1", "status": "realized",
        "axis": v["_var_axis"], "value": v["_var_value"],
        "anchor_id": v["semantic_anchor"]["anchor_id"],
        "sibling_video_ids": [s["video_id"] for s in sibs],
        "sibling_variations": {s["video_id"]: f"{s['_var_axis']}={s['_var_value']}" for s in sibs},
        "prompt_text": v.get("prompt_text",""),
        "note": "this reel as one variation of its semantic anchor; siblings vary one axis",
    }]
    planned = [{
        "variation_id": f"{v['prompt_id']}-P{i+1}", "status": "planned",
        "axis": ax, "value": "", "anchor_id": v["semantic_anchor"]["anchor_id"],
        "sibling_video_ids": [], "prompt_text": "",
        "note": "slot only — fill exact prompt before generation; change one axis vs realized",
    } for i,ax in enumerate(["hook_type","setting","opening_frame"])]
    v["prompt_variations"] = realized + planned
for v in videos:
    v.pop("_var_axis", None); v.pop("_var_value", None)

ledger["generated"] = datetime.date.today().isoformat()
ledger["note"] = ("Backfill 2026-12-11; semantic_anchor (Aphrodite) + prompt_variations added; "
                  "exact prompt_text blank where not preserved — never invented.")
json.dump(ledger, open(os.path.join(BASE,"ledger.json"),"w"), indent=1)

pubs_by = collections.defaultdict(list)
for p in pubs: pubs_by[p["video_id"]].append(p)
anchors = {}
for aid, vs in sorted(by_anchor.items()):
    anchors[aid] = {"anchor_id": aid, "label": vs[0]["semantic_anchor"]["label"],
        "families": sorted(set(v["creative_family"] for v in vs)),
        "reel_ids": [v["video_id"] for v in vs], "reel_count": len(vs),
        "variation_axes": sorted(set(v["prompt_variations"][0]["axis"] for v in vs)),
        "tokens": sorted(set(t for v in vs for t in v["semantic_anchor"]["tokens"]))}
families = {}
for fam, vs in sorted(collections.defaultdict(list, {f:[v for v in videos if v["creative_family"]==f]
        for f in set(v["creative_family"] for v in videos)}).items()):
    families[fam] = {"family": fam, "reel_count": len(vs), "reel_ids":[v["video_id"] for v in vs],
                     "anchor_ids": sorted(set(v["semantic_anchor"]["anchor_id"] for v in vs))}
index = {
 "schema": "ealdforn-reels-index/1", "generated": ledger["generated"],
 "description": "Big JSON index: every reel linked to its local video file, publications, "
   "semantic anchor (Aphrodite matching: intersect page-anchor tokens with reel tokens, "
   "weight by match_weights) and prompt variations (realized siblings + planned one-axis slots).",
 "counts": {"reels": len(videos), "publications": len(pubs), "anchors": len(anchors),
            "families": len(families),
            "local_files_found": sum(v["local_file_exists"] for v in videos)},
 "anchors": anchors, "families": families,
 "reels": [{**v, "publications": pubs_by.get(v["video_id"],[]),
            "links": {p["platform"].lower(): p["url"] for p in pubs_by.get(v["video_id"],[]) if p["url"]}}
           for v in videos],
 "experiments": ledger.get("experiments",[]),
}
json.dump(index, open(os.path.join(BASE,"reels-index.json"),"w"), indent=1)

# videos.csv: add anchor columns, preserve rows
rows = list(csv.DictReader(open(os.path.join(BASE,"videos.csv"))))
fields = list(rows[0].keys())
for c in ["semantic_anchor_id","semantic_anchor_label","local_file"]:
    if c not in fields: fields.append(c)
vby = {v["video_id"]:v for v in videos}
for r in rows:
    v = vby[r["video_id"]]
    r["semantic_anchor_id"] = v["semantic_anchor"]["anchor_id"]
    r["semantic_anchor_label"] = v["semantic_anchor"]["label"]
    r["local_file"] = v["local_file"]; r["source_file"] = v["source_file"]
with open(os.path.join(BASE,"videos.csv"),"w",newline="") as f:
    w = csv.DictWriter(f, fieldnames=fields); w.writeheader(); w.writerows(rows)

print(json.dumps(index["counts"]))
print("anchors:", {k:v["reel_count"] for k,v in anchors.items()})
print("families:", {k:v["reel_count"] for k,v in families.items()})
print("missing files:", [v["video_id"] for v in videos if not v["local_file_exists"]])
