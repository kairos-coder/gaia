#!/usr/bin/env python3
"""Regenerate Ealdforn reel experiment ledger (backfill 2026-12-11).
Source of truth for backfill: reels-queue-2026-12-11/MANIFEST.md + URLs reported
in chat 2026-12-11. Metrics intentionally blank — fill at 24h / 72h same-age checks.
Do not fabricate prompt text: prompt_id assigned, prompt_text left blank where the
exact generation prompt was not preserved in the manifest.
"""
import csv, json, pathlib
OUT = pathlib.Path(__file__).parent
D = "2026-12-11"
DIV="https://kairos-coder.github.io/divination/"; GAIA="https://kairos-coder.github.io/gaia/"
KEEP="https://kairos-coder.github.io/gaia/inheritance/?v=6"; TELOS="https://kairos-coder.github.io/gaia/telos/chat.html"
# slug, family, hook_type, hook_text, subject, visual, door, qc, cohort, source
V=[
("01-tower-falls","tarot","dramatic","Every tower that falls clears ground. What's falling in your life?","Tower","photoreal dark","DIV","dark; sprout unclear","batch1","reels-queue-2026-12-11/01-tower-falls.mp4"),
("02-hermit-lantern","tarot","curiosity","Some lights you carry yourself. Draw your card free.","Hermit lantern","photoreal one figure","DIV","clean","batch1","reels-queue-2026-12-11/02-hermit-lantern.mp4"),
("03-temple-door","temple-websites","curiosity","A temple, not a template. What would your door look like?","Temple door","photoreal architecture","companion website post","generic temple","batch1","reels-queue-2026-12-11/03-temple-door.mp4"),
("04-cards-and-sky-phone","divination-product","identity","It's just cards and sky. A personal secret on your phone.","Phone cards Milky Way","photoreal product","https://buy.stripe.com/8x2dR90sQ1jn3Og9f22Ji1q","baked card titles flag","batch1","reels-queue-2026-12-11/04-cards-and-sky-phone.mp4"),
("05-prophet-sunrise","advent-word","devotional","Joy is witness to the Light.","Prophet sunrise birds","photoreal one figure","companion Advent post","generic prophet","batch1","reels-queue-2026-12-11/05-prophet-sunrise.mp4"),
("06-athena-owl-seed","mythological","curiosity","Old chats aren't dead weight. Athena digs up the seed.","Athena owl seed","photoreal library","https://kairos-coder.github.io/gaia/athena/past-chats.html","owl second figure","batch1","reels-queue-2026-12-11/06-athena-owl-seed.mp4"),
("07-three-cards-weather","tarot","question","The cards show the weather around a question, not a verdict. What would you ask?","Three cards hands","photoreal close-up","DIV","baked card titles legible","batch1","reels-queue-2026-12-11/07-three-cards-weather.mp4"),
("08-ash-world-kin","gaia-mythological","curiosity","The tree is the map. Every branch a door.","Ash World-Kin tree","photoreal spectacular no figure","GAIA","clean top tier","batch1","reels-queue-2026-12-11/08-ash-world-kin.mp4"),
("09-tribes-run-country","tribes-game","directive","Run the country. Chop, build, hunt — one season at a time.","Chieftain banner valley","cartoon/gamey totem","https://kairos-coder.github.io/gaia/tribes/?v=0.9.9","cartoon style flag","batch1","reels-queue-2026-12-11/09-tribes-run-country.mp4"),
("10-petitioner-keep","keep-game","dramatic","A petitioner waits. One ruling moves the cradle.","Petitioner throne hall","photoreal one figure","KEEP","clean excellent","batch1","reels-queue-2026-12-11/10-petitioner-keep.mp4"),
("11-stone-gate-light","door-threshold","curiosity","Every gate opens on the same light. Walk through.","Stone gate hooded figure","photoreal golden mist","DIV","East-Asian temple flag","batch2","reels-queue-2026-12-11/batch2/11-stone-gate-light.mp4"),
("12-kneeling-petitioner","keep-game","dramatic","He brought everything he had. It fit in two hands.","Kneeling petitioner guards","photoreal torchlight grim","KEEP","grim weakest batch2","batch2","reels-queue-2026-12-11/batch2/12-kneeling-petitioner.mp4"),
("13-snow-cabin-window","advent-word","curiosity","One light left on in the snow. Knock.","Hooded figure cabin snow","photoreal night forest","companion Advent post","unresolved ending","batch2","reels-queue-2026-12-11/batch2/13-snow-cabin-window.mp4"),
("14-hare-banner-village","gaia-mythological","directive","Raise the banner. The village is watching.","Hare banner village","storybook village","GAIA","banner morphs; quiet audio","batch2-hare-banner","reels-queue-2026-12-11/batch2/14-hare-banner-village.mp4"),
("15-hare-round-door","gaia-mythological","curiosity","The hare knows which door. Follow him in.","Mategwas round door","photoreal charming","GAIA","clean","batch2","reels-queue-2026-12-11/batch2/15-hare-round-door.mp4"),
("16-plain-golden-banner","gaia-mythological","curiosity","A blank banner, waiting for a name.","Blank banner village","storybook village","GAIA","near-duplicate of 14; quiet","batch2-hare-banner","reels-queue-2026-12-11/batch2/16-plain-golden-banner.mp4"),
("17-ledger-quill","athena-memory","curiosity","The Ledger remembers what the chat forgot.","Ledger quill","candlelit close-up","https://kairos-coder.github.io/gaia/athena/past-chats.html","pseudo-script flag","batch2","reels-queue-2026-12-11/batch2/17-ledger-quill.mp4"),
("18-harvest-feast-lanterns","tribes-game","directive","Feed the tribe first. Rule after.","Harvest table lanterns","photoreal dusk feast","https://kairos-coder.github.io/gaia/tribes/?v=0.9.9","many faces generic","batch2","reels-queue-2026-12-11/batch2/18-harvest-feast-lanterns.mp4"),
("19-council-round-table","council","dramatic","The council sits. One ruling moves the cradle.","Council round table","candlelit robed figures","GAIA","dark many figures","batch2","reels-queue-2026-12-11/batch2/19-council-round-table.mp4"),
("20-keeper-lantern-door","telos-keeper","question","The Keeper opens the door. What would you ask him?","Keeper lantern door","photoreal hero shot","DIV","plague-beak non-canon flag; quiet audio","batch2","reels-queue-2026-12-11/batch2/20-keeper-lantern-door.mp4"),
("21-sky-chart-dec11","daily-sky","factual","The sun rises toward the Galactic Center. Mercury trines Saturn.","Procedural chart sunrise","procedural chart wheel","DIV","HOLD Matthew said wrong; do not post","sky-hold","reels-queue-2026-12-11/21-sky-chart-dec11.mp4"),
("22-boom-constellations-galactic","daily-sky","factual-curiosity","The sun rises toward the Galactic Center. What is your arrow aimed at?","Constellations pan galactic sunrise","starfield panorama 360","DIV","Matthew: boom","sky-galactic","reels-queue-2026-12-11/sky/22-boom-constellations-galactic.mp4"),
("23-forest-galactic-sunrise","daily-sky","factual","Thin crescent, Capricorn Moon. Inventory what the year stored.","Forest galactic sunrise","photoreal forest dawn","DIV","","sky-galactic","reels-queue-2026-12-11/sky/23-forest-galactic-sunrise.mp4"),
("24-glyph-sky-giant-sun","daily-sky","factual","The whole sky, ending at the center.","Glyph sky giant sun","glyph clutter","DIV","weakest sky clutter","sky-galactic","reels-queue-2026-12-11/sky/24-glyph-sky-giant-sun.mp4"),
("25-lake-galactic-sunrise","daily-sky","factual","Maine dawn, galactic center overhead. Mercury trines Saturn — words take ledger-weight.","Maine lake/bay Milky Way sunrise","photoreal Maine water dawn","DIV","Matthew: bay reel is best","sky-galactic","reels-queue-2026-12-11/sky/25-lake-galactic-sunrise.mp4"),
("26-pink-galactic-sunrise","daily-sky","factual","Sagittarius holds the center of everything.","Pink galactic core sunrise","pink core dawn","DIV","","sky-galactic","reels-queue-2026-12-11/sky/26-pink-galactic-sunrise.mp4"),
("27-chart-sunrise-83","daily-sky","factual","Maine sunrise becoming astrological chart","Chart wheel over Maine sunrise","photoreal + chart overlay","DIV","Meta chart not factual positions","sky-galactic","user/media_library/video/83/83919563076afea928a6fba9744b9d27262eea57349f8d5fcab54d4d29fee654.mp4"),
]
# Telos faces 28-39
for slug,subj in [("telos-keeper-mask","Keeper mask"),("telos-porcelain-fire","Porcelain fire"),("telos-porcelain-centered","Porcelain centered"),("telos-laurel-marble","Laurel marble"),("telos-porcelain-mosaic","Porcelain mosaic"),("telos-hare","Hare"),("telos-bronze-woman","Bronze woman"),("telos-porcelain-tilt","Porcelain tilt"),("telos-blue-marble","Blue marble"),("telos-white-marble","White marble"),("telos-weathered-marble","Weathered marble"),("telos-marble-profile","Marble profile")]:
    V.append((slug,"telos-face","curiosity",f"Telos — {subj}. What would you ask?","Telos "+subj,"face loop portrait","TELOS","","telos-faces",f"telos-many-faces/loops/{slug}.mp4 (see loops folder for numbered filename)"))
# New sky 40-43
for slug,subj,src in [("sky-ringed-planet-starbeam","Ringed planet starbeam","user/media_library/video/74/74421083aad7aaefd0b4feda0ddf6aef43f7e37e3c113088cddcfc2f598efa01.mp4"),
("sky-planet-meteor-lake","Planet meteor over lake","user/media_library/video/16/165e3e2c4cecc2a34a2d49b248f151bfd2dc2406597943d566fec172c7a5c7ce.mp4"),
("sky-comet-to-saturn","Comet to Saturn","user/media_library/video/5f/5f852d8c6b8125f3b28a2d047ed2a71eef73bd672474468e69995990decbeaea.mp4"),
("sky-meteor-sunset-water","Meteor sunset over water","user/media_library/video/b1/b13fdfb69f56cd81f71c3752a4b43964f1dd1d1426e6f044fbb0d9a655861e6c.mp4")]:
    V.append((slug,"daily-sky","factual-curiosity","Sun rises toward the Galactic Center.",""+subj,"starfield water dawn","DIV","","sky-galactic-2",src))

def door(x): return {"DIV":DIV,"GAIA":GAIA,"KEEP":KEEP,"TELOS":TELOS}.get(x,x)
YT={"01-tower-falls":"F_EeElvIwio","02-hermit-lantern":"RlGnevKvjxs","03-temple-door":"g7SpgiOuFZ0","04-cards-and-sky-phone":"U2dpNemyO2s","05-prophet-sunrise":"lLVRrtyz15o","06-athena-owl-seed":"sKzxDHwv81o","07-three-cards-weather":"zgM0KR4wA7g","08-ash-world-kin":"wCXai_BcOEg","09-tribes-run-country":"X3YCAmO1ol0","10-petitioner-keep":"Ygi8E2T0Hds",
"11-stone-gate-light":"X5sqyzYT6z0","12-kneeling-petitioner":"pkPbu1GfzhA","13-snow-cabin-window":"KjO0lhwXUgA","14-hare-banner-village":"0aj8YGcsIEk","15-hare-round-door":"T30QZxXQ-CE","16-plain-golden-banner":"X7Eg9CoCFII","17-ledger-quill":"QlgbsRmxjL4","18-harvest-feast-lanterns":"31zDW-DRcjM","19-council-round-table":"nSW52KodX7Y","20-keeper-lantern-door":"7C6oCGLgMbc",
"22-boom-constellations-galactic":"cAM2C5jbKzM","23-forest-galactic-sunrise":"z1mc_1TrGtk","24-glyph-sky-giant-sun":"OautzosnY28","25-lake-galactic-sunrise":"3-84tZ55lvc","26-pink-galactic-sunrise":"-3wn49Uj-Os","27-chart-sunrise-83":"PbtGWQsXdak",
"telos-keeper-mask":"XlK0IdYUhxo","telos-porcelain-fire":"fygqLs_N-Vw","telos-porcelain-centered":"I2WTNMc-q_o","telos-laurel-marble":"eMFnNOSvq7c","telos-porcelain-mosaic":"OcGGMLXl5Dw","telos-hare":"X9bwhrBEAxM",
"sky-ringed-planet-starbeam":"-xpgaCH__Yo","sky-planet-meteor-lake":"XuIrH4z4TlM","sky-comet-to-saturn":"Q5NtrkwYAZw","sky-meteor-sunset-water":"NKZspWuF-mM"}
OTHER=[ # slug, platform, account, url, note
("07-three-cards-weather","TikTok","@ealdforn_author","https://www.tiktok.com/@ealdforn_author/video/7718001662052322591",""),
("08-ash-world-kin","Facebook","Ealdforn Post","https://facebook.com/reel/1165940259507649/","door first comment Gaia"),
("08-ash-world-kin","TikTok","@ealdforn_author","https://www.tiktok.com/@ealdforn_author/video/7718014166870527263",""),
("10-petitioner-keep","Facebook","Ealdforn Post","https://facebook.com/reel/1172999291767213/","door first comment Keep v6"),
("10-petitioner-keep","TikTok","@ealdforn_author","https://www.tiktok.com/@ealdforn_author/video/7718037316597550366",""),
("10-petitioner-keep","Instagram","@kael.kairos","","media_id 18225926302353556; URL not recorded"),
("10-petitioner-keep","Threads","@kael.kairos","","post_id 18664466086056704; URL not recorded"),
("22-boom-constellations-galactic","Facebook","Ealdforn Post","https://facebook.com/reel/2379715349508064/",""),
("22-boom-constellations-galactic","Instagram","@kael.kairos","https://www.instagram.com/reel/Dgz3eYguZSg/",""),
("25-lake-galactic-sunrise","Threads","@kael.kairos","https://www.threads.com/@kael.kairos/post/Dgz3iQPuRXC","bay lead"),
]
videos=[]; pubs=[]; slug2id={}
for i,row in enumerate(V,1):
    slug,fam,hook,hooktext,subj,visual,dr,qc,cohort,src=row
    vid=f"EAL-{i:04d}"; slug2id[slug]=vid
    status="hold_do_not_post" if slug=="21-sky-chart-dec11" else ("queued_not_posted" if slug not in YT and not any(o[0]==slug for o in OTHER) else "published")
    videos.append(dict(video_id=vid,prompt_id=f"PROMPT-{i:04d}",prompt_text="",prompt_source="meta-reel catalogs 2026-12-11 (exact prompt not preserved in manifest; backfill from catalog before analysis)",
      slug=slug,creative_family=fam,hook_type=hook,hook_text=hooktext,subject=subj,visual_style=visual,opening_frame="",caption_structure="hook + door (see manifest)",
      duration_s=10,aspect="9:16",door_url=door(dr),qc_flags=qc,cohort_id=cohort,experiment_id="",variant="",variable_changed="",status=status,source_file=src,created_date=D))
METRICS=["views","reach","likes","comments","shares","saves","follows_gained","profile_visits","avg_view_duration_s","retention_pct","door_clicks","charon_conversions","revenue_usd"]
def pub(slug,platform,account,url,note=""):
    p=dict(publication_id=f"PUB-{len(pubs)+1:04d}",video_id=slug2id[slug],slug=slug,platform=platform,account=account,url=url,published_date=D,published_at_est="",check_24h_due="2026-12-12",check_72h_due="2026-12-14",notes=note)
    for age in ("24h","72h"):
        for m in METRICS: p[f"{m}_{age}"]=""
    p["verdict"]=""; p["repost_decision"]=""
    pubs.append(p)
for slug,vid in YT.items(): pub(slug,"YouTube","@Digital_Divination",f"https://youtube.com/shorts/{vid}")
for o in OTHER: pub(*o)
# order pubs by video then platform for readability, renumber
pubs.sort(key=lambda p:(p["video_id"],p["platform"]))
for i,p in enumerate(pubs,1): p["publication_id"]=f"PUB-{i:04d}"

def write_csv(name,rows):
    with open(OUT/name,"w",newline="") as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)
write_csv("videos.csv",videos); write_csv("ledger.csv",pubs)
experiments=[
 dict(experiment_id="EXP-RETRO-SKY",design="retrospective cohort (uncontrolled)",variable="setting/subject within galactic-sunrise family",cells="EAL-0022 boom constellations; EAL-0025 bay/lake; EAL-0026 pink core; EAL-0023 forest; EAL-0024 glyph",hypothesis="Maine water/bay setting + factual galactic hook outperforms abstract/glyph sky",status="awaiting 24h/72h metrics",decision_rule="compare same-age YouTube views+retention+shares; repost winner FB/IG/TT"),
 dict(experiment_id="EXP-RETRO-BANNER",design="retrospective pair",variable="banner crest vs blank (near-duplicate)",cells="EAL-0014 hare banner; EAL-0016 blank banner",hypothesis="named crest/identity beats blank canvas",status="awaiting metrics",decision_rule="same-age YT comparison"),
 dict(experiment_id="EXP-RETRO-PETITIONER",design="retrospective pair",variable="tone: clean throne petitioner vs grim kneeling",cells="EAL-0010 petitioner keep; EAL-0012 kneeling petitioner",hypothesis="clean one-figure Keep beats grim multi-figure",status="awaiting metrics",decision_rule="same-age YT; check comments quality not views alone"),
 dict(experiment_id="EXP-RETRO-TELOS-FACES",design="retrospective cohort",variable="face material (mask/porcelain/marble/hare)",cells="EAL-0028..EAL-0033 published; EAL-0034..EAL-0039 queued",hypothesis="Keeper mask / porcelain fire lead face family",status="awaiting metrics; 6 faces queued",decision_rule="rank same-age; only top 2 faces get variations"),
 dict(experiment_id="EXP-0001-NEXT",design="2x2 factorial, 4 reels, one variable pair",variable="A family (mythological vs historical) x B hook (curiosity vs dramatic)",cells="A myth+curiosity; B myth+dramatic; C historical+curiosity; D historical+dramatic; same duration/caption structure/door/posting window",hypothesis="to fill before generation",status="planned — fill hypothesis + prompt_ids before generating",decision_rule="24h screen, 72h confirm; winner cloned, loser killed"),
]
write_csv("experiments.csv",experiments)
json.dump(dict(generated=D,note="Metrics blank until 24h/72h same-age checks. YouTube = test bench; repost winners.",videos=videos,publications=pubs,experiments=experiments),open(OUT/"ledger.json","w"),indent=2)
print(f"videos={len(videos)} publications={len(pubs)} youtube={sum(p['platform']=='YouTube' for p in pubs)} experiments={len(experiments)}")
