#!/usr/bin/env python3
"""Validate an Ealdforn scene.json against portal laws. No dependencies.
Usage: python3 validate.py scene.json [manifest.json]
Exit 0 = valid (warnings allowed), 1 = errors. Prints JSON report."""
import json, sys, os, urllib.request

BASE = "https://kairos-coder.github.io/gaia/pixel-workshop/portal/"

def load_manifest(path):
    if path and os.path.exists(path):
        return json.load(open(path))
    local = os.path.join(os.path.dirname(os.path.abspath(__file__)), "manifest.json")
    if os.path.exists(local):
        return json.load(open(local))
    with urllib.request.urlopen(BASE + "manifest.json", timeout=15) as r:
        return json.load(r)

def main():
    if len(sys.argv) < 2:
        print(json.dumps({"ok": False, "errors": ["usage: validate.py scene.json [manifest.json]"]})); return 1
    scene = json.load(open(sys.argv[1]))
    manifest = load_manifest(sys.argv[2] if len(sys.argv) > 2 else None)
    sprites = {s["key"]: s for s in manifest["sprites"]}
    errors, warnings = [], []
    dur = scene.get("duration", 0)
    if not (10 <= dur <= 90): errors.append(f"duration {dur} outside 10-90s")
    for field in ("title", "beats", "scenes", "actors"):
        if field not in scene: errors.append(f"missing field: {field}")
    beats = sorted(scene.get("beats", []), key=lambda b: b["start"])
    if len(beats) < 3: errors.append("need >=3 beats (setup/action/payoff)")
    t = 0
    for b in beats:
        if abs(b["start"] - t) > 0.01: errors.append(f"beat gap/overlap at {b['name']}: starts {b['start']}, expected {t}")
        if len(b.get("caption", "").split()) > 9: errors.append(f"caption >9 words: {b['caption']!r}")
        t = b["end"]
    if beats and abs(t - dur) > 0.01: errors.append(f"beats end {t} != duration {dur}")
    scenes = scene.get("scenes", [])
    if dur > 20 and len(scenes) < 3: errors.append(">20s episode needs >=3 scenes")
    if len({s.get("backdrop") for s in scenes}) < min(3, len(scenes)):
        warnings.append("scenes share backdrops; vary composition/camera")
    for a in scene.get("actors", []):
        keys = [a.get("sprite")] + [k.get("sprite") for k in a.get("keyframes", [])]
        for k in filter(None, keys):
            if k not in sprites: errors.append(f"actor {a.get('id')}: unknown sprite {k!r} (see manifest.json)")
        for k in a.get("keyframes", []):
            if not (-260 <= k["x"] <= 980): warnings.append(f"actor {a.get('id')} x={k['x']} far offstage at t={k['t']}")
            if k["y"] > 1160: errors.append(f"actor {a.get('id')} feet y={k['y']} in bottom UI zone (>1160)")
            if k["y"] < 260: warnings.append(f"actor {a.get('id')} y={k['y']} inside caption zone")
            sp = sprites.get(k.get("sprite") or a.get("sprite") or "")
            scale = k.get("scale", a.get("scale", 3))
            if sp and sp.get("frame_h") and sp["frame_h"] * scale < 200:
                warnings.append(f"actor {a.get('id')} reads small: {sp['frame_h']}px x {scale} < 200px tall")
    # lane overlap check at beat midpoints (rough, anchor distance)
    def state(a, tt):
        ks = sorted(a["keyframes"], key=lambda k: k["t"])
        if tt <= ks[0]["t"]: return ks[0]
        if tt >= ks[-1]["t"]: return ks[-1]
        for p, q in zip(ks, ks[1:]):
            if p["t"] <= tt <= q["t"]:
                f = (tt - p["t"]) / max(1e-6, q["t"] - p["t"])
                return {"x": p["x"] + (q["x"] - p["x"]) * f, "y": p["y"] + (q["y"] - p["y"]) * f}
    for b in beats:
        mid = (b["start"] + b["end"]) / 2
        pts = [(a["id"], state(a, mid)) for a in scene.get("actors", [])]
        for i in range(len(pts)):
            for j in range(i + 1, len(pts)):
                dx = abs(pts[i][1]["x"] - pts[j][1]["x"]); dy = abs(pts[i][1]["y"] - pts[j][1]["y"])
                if dx < 150 and dy < 90:
                    warnings.append(f"possible silhouette overlap {pts[i][0]}/{pts[j][0]} at t={mid:.1f} (dx={dx:.0f} dy={dy:.0f}); separate lanes")
    narr = scene.get("narration", [])
    if narr:
        words = sum(len(n["text"].split()) for n in narr)
        if words < dur * 1.4: warnings.append(f"narration sparse: {words} words / {dur}s (target ~2/s)")
        times = sorted(n["t"] for n in narr)
        gaps = [b - a for a, b in zip(times, times[1:])] + [dur - times[-1]]
        if gaps and max(gaps) > 6: warnings.append(f"narration gap {max(gaps):.1f}s > 6s (law: line every 4-6s)")
    report = {"ok": not errors, "title": scene.get("title"), "duration": dur,
              "errors": errors, "warnings": warnings}
    print(json.dumps(report, indent=1))
    return 0 if not errors else 1

if __name__ == "__main__":
    sys.exit(main())
