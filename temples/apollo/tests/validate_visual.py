import json,os,sys
R=os.path.join(os.path.dirname(__file__),"..")
def L(p): return json.load(open(os.path.join(R,p)))
assets={a["id"]:a for a in L("corpus/assets.json")["assets"]}
concepts={c["id"] for c in L("corpus/concepts.json")["concepts"]}
anchors=L("corpus/anchors.json")["anchors"]; scenes=L("corpus/scenes.json")["scenes"]
sources={s["id"] for s in L("corpus/index.json")["sources"]}
passages={p["id"] for p in L("corpus/passages.json")["passages"]}
errs=[]
for a in assets.values():
 if a["rights"]["status"] not in ("public-domain","house-original"): errs.append(a["id"]+" rights")
 if a["local_file"] and not os.path.exists(os.path.join(R,a["local_file"])): errs.append(a["id"]+" missing "+a["local_file"])
for an in anchors:
 if an["asset_id"] not in assets: errs.append(an["id"]+" asset")
 t=an["target"]
 if t["source_id"] not in sources: errs.append(an["id"]+" source")
 if t.get("passage_id") and t["passage_id"] not in passages: errs.append(an["id"]+" passage")
 if t["concept_id"] not in concepts: errs.append(an["id"]+" concept")
for s in scenes:
 for l in s["layers"]:
  if l["asset_id"] not in assets: errs.append(s["id"]+" layer asset")
 if not os.path.exists(os.path.join(R,s["path"])): errs.append(s["id"]+" path")
inj=L("injections/python-and-delphi.json")["include"]
for k,pool in [("sources",sources),("passages",passages),("concepts",concepts),("assets",set(assets)),("anchors",{a["id"] for a in anchors}),("scenes",{s["id"] for s in scenes})]:
 for x in inj[k]:
  if x not in pool: errs.append("injection "+k+" "+x)
print("FAIL",errs) if errs else print(f"visual corpus OK: {len(assets)} assets, {len(anchors)} anchors, {len(concepts)} concepts, {len(scenes)} scene(s), injection resolves")
sys.exit(1 if errs else 0)
