# Ealdforn Studios — LLM Portal

Public portal so **any LLM** (ChatGPT, Gemini, DeepSeek, Claude, a free-tier
API model, a local Ollama organ) can plug into the Reel Workshop and output a
reel scene we can cut. No keys, no account, plain static files.

**Start here (fetch in this order, one file at a time):**
1. `portal.json` — tiny summary, totals + hard rules + links
2. `spec.json` — scene format + house laws
3. `manifest.json` — every sprite key available ({'sprites': 37, 'characters': 14, 'frames': 296})
4. `example-scene.json` — a working scene to imitate

**Output:** one `scene.json` (preferred, validates against `schema.json`), or
one HTML file in the shape of `example.html` using `runtime.js`.
Sprites load at runtime from `sprites/<key>.json` (sheet as data URI + frame
meta) — never invent sprite URLs, only use keys in the manifest.

**Validate before handing back:** `python3 validate.py scene.json`
(errors = fix; warnings = eye-check stills).

**Render (house side):** headless Chromium seeks `window.__scene.setTime(t)`
at 24fps → ffmpeg → sequential measured TTS narration → Matthew eye/ear gate.
Nothing posts without his approval.

Workshop: https://kairos-coder.github.io/gaia/pixel-workshop/
Fables World: https://kairos-coder.github.io/gaia/fables-world/
