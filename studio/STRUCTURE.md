# Ealdforn Studios — structure, scene build, reuse, refactoring plan
2026-12-16. Consolidation of portal + workshop + diagram + sky into one studio.

## One door
- `studio/` (this folder) — front door, `studio.json` machine manifest, this plan.
- `pixel-workshop/` — Reel Workshop: character tree, landscapes, cast in scene.
- `pixel-workshop/portal/` — LLM contract: portal.json, spec, schema, manifest,
  example scene/HTML, runtime.js, validate.py, per-sprite JSON.
- `dawn-dusk-diagram/` — sky diagram: chart left, 3D sphere right, horizon below.
- `fables-world/` — large world showcase, embedded scenes.
Gaia stays the dev repo (Always Be Addin: add beside the spine, never refactor
the core away). Studio is a door over proven parts, not a rewrite.

## File structure (target studio repo, Phase 1)
```
studio/
  index.html          front door (this page)
  studio.json         machine manifest: doors, totals, laws, pipeline
  STRUCTURE.md        this file
  README.md  NOTICE.md  LICENSE (MIT)  requirements.txt (3 lines)
  portal/             contract + runtime + validator + examples
  cast/               sprite sheets + per-sprite JSON + manifest (CC-BY)
  scenes/             scene.json library (fables, gods, sky) (CC-BY)
  sky/                dawn-dusk diagram, CONFIG per day
  workshop/           character-tree player
  tools/              slicer, renderer, cutter (Python + ffmpeg)
  tests/              validator CI: examples validate, fresh-LLM acceptance
```
Today these live at their Gaia paths above; Phase 1 mirrors them clean, no
history rewrite, old links keep working.

## Scene build (the reusable unit)
1. Grid in: Meta 8-frame sprite grid, same character/scale/facing, plain bg.
2. Slice: flood-remove bg, baseline-align, uniform scale, mild pixelation →
   sheet + frames + contact + preview. One CAST entry wires the tree.
3. Scene: any LLM fetches portal.json → spec + manifest + example →
   returns ONE scene.json (beats, scenes, actors, keyframes, narration) or
   bounded HTML on runtime.js. Enumerated sprite keys only; missing poses
   declared in `missing[]`, never invented.
4. Validate: schema → semantic (lanes, facing, caption length, narration
   density, payoff hold) → visual smoke. Repair loop capped, errors structured.
5. Render: deterministic, pure function of t, seeded rng, 720x1280.
   Diagram-first narration sync by cue, not fixed blocks.
6. Cut: ffmpeg, captions from beats, audio last, contact sheet proof.
7. Gate: Matthew eye/ear. Validator catches schema; human catches truth.

## Reuse rules
- Cast compounds: every action appends to a character branch; counts/pips
  compute themselves. 37 sprites / 14 characters / 288 frames today.
- Backgrounds hybrid: far panorama reel, near modular grids, dedicated
  ground plane; fix sliding (stride-sync) before decorating.
- Sky is CONFIG: edit date/positions/asc/mc per day; noon-to-noon procession,
  Apollo prophecy close. Earth rotates, sphere fixed, color dot+track per body.
- Dependencies: Pillow, numpy, scipy + ffmpeg binary. Vanilla JS canvas,
  zero CDN/npm. New dep must beat that on a named pain, license checked,
  NOTICE credited (Plunder Law). Steal menu is not requirements.txt.
- HTML first: nail it in browser, port anywhere later (C/Raylib when frozen).

## Repo refactoring plan (observable phases, no calendar)
0. Consolidate (done here): studio door + manifest + this plan; freeze
   portal v1 + diagram v12 as core; requirements/NOTICE/license audit next.
1. Studio repo: mirror portal+cast+scenes+sky+workshop, MIT code / CC-BY
   cast+scenes, name/canon reserved; fresh-LLM acceptance test in CI.
2. Sky daily: CONFIG-driven noon-to-noon, ephemeris steal (Astronomy Engine
   MIT, first justified new dep), noon drop after gate.
3. Backgrounds: Woodland Crossing vertical slice, hybrid layers, stride test.
4. Cast growth: missing-poses loop from portal `missing[]` → Meta grid pack.
5. Showcase: Fables World / god battle, isometric joystick; Phaser only if
   canvas outgrown — decision gate, not default.
6. Article/manifesto + funding route (parked: sky first).
Refactor law: move by mirroring, never by breaking live doors; every phase
ends with a phone-tappable link and a validator/test proof.
