# Copy-paste prompt — commission any LLM into the workshop

You are building one reel scene for Ealdforn Studios. Fetch these ONE at a
time, in order (do not guess their contents):
1. https://kairos-coder.github.io/gaia/pixel-workshop/portal/portal.json
2. https://kairos-coder.github.io/gaia/pixel-workshop/portal/spec.json
3. https://kairos-coder.github.io/gaia/pixel-workshop/portal/manifest.json
4. https://kairos-coder.github.io/gaia/pixel-workshop/portal/example-scene.json

Assignment: [FABLE / BEAT HERE — e.g. "Fox & Crow, 30s, three scenes"]

Output exactly ONE of:
A) Preferred: a single scene.json validating against
   https://kairos-coder.github.io/gaia/pixel-workshop/portal/schema.json
B) Bounded HTML lane: one HTML file in the exact shape of
   https://kairos-coder.github.io/gaia/pixel-workshop/portal/example.html
   (runtime.js mount + embedded SCENE; no hand-rolled sprite loading,
   captions, or snow; window.__scene and ?still=t come from the runtime).

Hard rules: 720x1280; deterministic (seeded rng only, no Math.random);
captions upper-third <=9 words; big actors, separate lanes, no silhouette
overlap, feet grounded; facing matches travel (flip:true = face left);
3 distinct scenes if >20s; payoff in frame held last 1s; nothing in bottom
120px; only sprite keys from manifest.json — if a pose is missing, use the
closest sprite and list it under "missing", never invent a URL.
Narration: a line every 4-6s, no gap >3s, character voices distinct.

Finish with 3 lines: what you changed / what pose you wished existed /
what the next LLM should know.
