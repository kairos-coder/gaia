# TRIBES OF EALDFORN — The Research Brief

**One document for every agent of the house. Read it whole before building anything.**
Date: 2026-12-09 · Consolidated from the plunder research report, the classic-ancestors and language-court sections of the Plunder Research space, the measured language spike, and the council dev round.
Full report: `research-plunder-report-2026-12-09.md` · Published set: https://kairos-coder.github.io/gaia/tribes/research/

---

## 1. The Plunder Law

**Integrate before you generate.** Every agent's blindspot is wanting to prove capability by rebuilding from scratch. The house default is the opposite: ask *"what open-source code can we steal for this?"* FIRST — and spend our own hours only on the parts that are actually ours (the Ledger, the laws, the worlds). Rebuilding a tried-and-true system we could have integrated is a failure mode, not a flex.

Rules of the plunder:

- **Check the licence before you touch the code.** Permissive (MIT / ISC / Apache-2.0 / CC0 / public domain) can be vendored with attribution. Copyleft (GPL / AGPL) is *mechanics only*: read the numbers, write your own code. Mechanics are not copyrightable (US Copyright Office FL-108); assets and code are.
- **Traps, memorised:** FreeCiv GPL-2+, Freeciv-web AGPL-3+, RichDEM GPL-3, fire2a/C2F-W GPL-3 (not the same as the original Cell2Fire), OpenRCT2 GPL-3, soillib has 3 LGPL-3 files inside an otherwise-MIT repo, and **APSIM is not open source for commerce at all** — concepts only, forever.
- **Determinism and Ledger-citability are sacred.** Anything stochastic must run on the hash-of-coordinates pattern (§2) so any draw can be cited and replayed exactly.
- **Hedges travel with the findings.** Where the research said *inference* or *unverified*, this brief says so too. Do not upgrade a hedge into a fact downstream.

## 2. The Open-Source Shelf — what a builder needs

Condensed from the full report. "Steal" = the integration mode: **vendor** (drop the code in), **port** (reimplement the algorithm), **data** (take numbers/design only).

| Take | Steal | Licence |
|---|---|---|
| **Priority-Flood + D8** | The river system: fill depressions → flow direction → accumulation → rivers above threshold. ~100 lines, port from the papers. WhiteboxTools (MIT, Rust) is the offline test oracle — never a dependency. **Highest-value port in the survey.** | Algorithms (papers); WhiteboxTools MIT |
| **Hash-of-coordinates RNG** | `rand(seed, tick, x, y, purpose)` as a pure function (splitmix-style). No stream state to desync; any cell/tick recomputable in isolation; Ledger events cite the exact draw. Foundational — do before adding anything stochastic. | Public-domain technique |
| **seedrandom / Alea** | Stream PRNG where a stream is genuinely needed; state save/restore means a restart resumes the exact stream. Never use its global `Math.seedrandom()` replacement; instantiate per-system RNGs. | MIT |
| **skeeto/fantasyname** | Pattern-compiler names: one pattern string per culture = distinct tribal phonologies; the pattern is a Ledger string, so names are reproducible and auditable. | Public domain / Unlicense |
| **dariusk/corpora** | Seed lexicons (rivers, towns, animals, plants, colours, myth figures) — morpheme fodder for toponyms and epithets. | CC0 (data) |
| **@kari/markov-namegen** | Train a Markov chain per tribe on its founding names; on split, retrain on parent names + drift — names diverge with genealogy. | MIT |
| **WGEN Markov weather** (via PrecipGen's design) | First-order Markov chain on wet/dry with monthly P(W\|W), P(W\|D); amounts ~ Gamma on wet days. Droughts and wet spells *cluster* — spell behaviour instead of dice weather. ~60 lines + data tables. | MIT |
| **Tracery** | The Chronicle voice: grammar objects expand Ledger events into prose; grammars are data, per age/culture — voice drift over ages. Pair with the seeded RNG so a line is replay-identical. | Apache-2.0 |
| **Rothermel (1972) + Cell2Fire bookkeeping** | One ROS equation under per-cell fire spread: wind and slope as vector factors; 3 fuel classes (grass/brush/forest); ignition time per cell, so every ignition is Ledger-citable. Verify the LICENSE of the exact Cell2Fire repo cloned — the original line is MIT, fire2a's is GPL-3. | Public-domain science; Cell2Fire MIT (verify repo) |
| **Mesa example models** (Wolf-Sheep, SIR) | One parameter vocabulary for herds (energy, regrowth timers, reproduction thresholds), disease (SIR waves), and knowledge loss (SIS with waning — knowledge dies when no practitioner remains). Port the parameter structures, not Python. | Apache-2.0 |
| **FreeCiv diplomacy numbers** | Grievance as a "love" metric decaying ~5% of itself per turn; reputation hits for treaty-breaking: −50% ceasefire, −33% peace, −20% alliance. Give each grievance `magnitude, decay, casus-belli threshold, expiry` — all Ledger-citable, all in data. | Mechanics only — FreeCiv is GPL-2+ |
| **Unciv modifier-table design** | Relationship as decaying numeric opinion with *named* modifiers (event + magnitude + decay). Port the table design into data files; do not port Kotlin. | MPL-2.0 (file-level; design reuse is cleanest) |
| **Flatbush / KDBush** | Static spatial index over typed arrays (herds, monuments, ruins), rebuilt per season; the buffer is serialisable into saves. | ISC |
| **Landlab (StreamPower + FlowAccumulator)** | Erosion over time as composable components: steal the component decomposition and parameter names, port only these two. | MIT |
| **jobtalle/HydraulicErosion** | Droplet erosion for terrain ageing at world-gen. Run offline at gen-time only; fix droplet order by seed or replay determinism breaks. | MIT, native JS |
| **Eventure / Custodian** | Ledger patterns, read-don't-depend: parent-child cascade refs, tick-boundary snapshots; the layer discipline objective reality → perception → knowledge → belief → decision → committed event. Custodian is new/small — maturity unverified. | MIT both |
| **ROTATE fallow model** | Soil as two pools (fast N + slow humus/"old" N): N rises under fallow with diminishing rate, falls under cropping, equilibrium after 3–4 cycles. Plus an ash pulse from burning. | Research output (curve shape only) |

**Top 10 by value-to-cost** (from the report's synthesis): 1. Priority-Flood + D8 · 2. Hash-of-coordinates RNG · 3. fantasyname + corpora · 4. WGEN weather · 5. Tracery · 6. Rothermel-lite fire · 7. FreeCiv/Unciv diplomacy numbers · 8. Flatbush/KDBush · 9. Mesa parameter structures · 10. **Oral-tradition drift** (an idea, not code: Ledger events mutate as tribes retell them — names localise, magnitudes inflate, events merge — while the original stays canonical; the cheapest mythology engine available, built on Tracery + Ledger versions).

**Ideas shelf** (mechanics from adjacent fields, all in the full report): disease as a Ledger citizen · language divergence via per-generation sound change · trade networks with emergent barter-ratio value · ritual/calendrical scheduling constraints · kinship & inheritance (splits follow fission lines) · river-as-highway cost field (along-river ¼, downstream ⅙, upstream ½, portages at breaks) · pyrodiversity (forage peaks at intermediate burn mosaic — mixed evidence, implement as a tunable hypothesis) · island biogeography · trophic cascades after apex loss · salt/bog-iron/ochre point resources · multi-year flood/drought oscillation · comets/omens as pure social forces · tattoo/scarification identity marks · fosterage & hostage diplomacy · granary storage & famine politics · monument erosion & archaeology formation (ruins pass occupied → abandoned → robbed → buried → fossil, and later tribes misread them).

## 3. The Classic Ancestors — mechanics only

RollerCoaster Tycoon, Civilization III, and Pharaoh are **proprietary: no code, assets, names, or exact formulas may be taken** — their exact internal formulas are unverified (taken from manuals, guides, reviews). What is taken is how each makes a simulation legible, territorial, and lived-in. Translations into Tribes terms are *inference*.

**RollerCoaster Tycoon (1999, Chris Sawyer) — the lesson: a simulation people can read.** Guests cannot be ordered; they decide from what they see and feel, and the player reads them back — the posture of chiefs choosing from a legal menu while the world answers.
- **The guest-thought ledger** (the headline borrowing): every guest carries a current thought; one window totals thoughts by frequency, so the top complaint *is* the diagnosis. Tribes: households emit thought lines — *"no salt since the flood"*, *"the shaman never comes"* — aggregated per settlement for the chief's menu and the viewer; every line Ledger-citable. (Calliope's dev-round answer independently made this the game's face: family thoughts distilling into tribal collective thoughts that drive grievance politics and feed the Chronicle.)
- **Needs as chains:** eating creates bathroom/bin needs; salty food creates thirst. Second-order needs make a good decision cost something real.
- **Ratings derived from construction:** rides rated for excitement/intensity/nausea from design, scenery, novelty (which decays); too-intense rides find no riders. Tribes: monuments/rites get awe/dread/burden derived from size, materials, siting — and a rite too dreadful simply empties.
- **Heterogeneous tolerance:** guests differ in preferred intensity and nausea tolerance; a happy guest stretches further. Tribes: contented settlements widen the chief's menu; miserable ones narrow it.
- **Park rating with its warning label:** a 0–1000 sum that says *something* is wrong, not what — always pair any standing number with the thought ledger so the number can explain itself.
- **Upkeep made visible:** staff patrol areas; litter and breakdowns accumulate where nobody is assigned. Tribes: keeper roles for granary, shrine, paths — neglect shows on the ground before it shows in numbers.
- *Leave:* the loan/advertising economy, scenario timers, win screens. *First prototype:* the thought ledger — one line per household per season, aggregated by frequency. Data-only, deterministic.

**Civilization III (2001, Firaxis) — the lesson: territory is culture, not just occupation.**
- **Culture borders and flipping:** culture from temples/wonders pushes borders out; a culturally weak city beside a strong one can defect on its own. Tribes: an influence field from monuments, rites, named places; grounds then settlements drift allegiance toward the stronger story; a flip is a Ledger event with a citable cause.
- **Resources gated by connection:** a resource counts only when a road/harbour connects it. Tribes: salt, bog iron, ochre become capability only when a path or river route connects them — sever the route, lose the capability.
- **Corruption as distance:** waste rises with distance from the capital and city count; a second centre (Forbidden Palace) relieves it. Tribes: governance decay with distance from the chief's seat — the mechanical reason tribes fission instead of growing forever.
- **Traits, signature, Golden Age:** two traits + one unique unit per civ; deeds in character trigger a bounded Golden Age. Tribes: two inherited traits, one signature practice, golden ages as named expiring eras in the Chronicle.
- **The bargaining table:** structured, expiring deals (resources, knowledge, treaties) in one negotiation, priced by reputation.
- *Leave:* the tech tree, victory conditions, tile-yield micromanagement. *First prototype:* the influence field.

**Pharaoh (1999, Impressions) — the lesson: a settlement is services, delivered.** Closest of the three to Tribes' own ground: floodplain, granary, shrine, stone.
- **Housing evolution — and devolution:** homes climb tiers as water, food variety, religion, entertainment, education, health *reach* them, and slide back when provision lapses. Tribes: settlement tiers (camp → village → town) earned and losable, gated by delivered services, never by declaration.
- **Walker-delivered services:** coverage is a route walked, not a radius drawn — a badly laid street starves in sight of a full granary. Tribes: shaman/healer/trader walkers; service gaps emerge from geography. *Warning (inference):* use deterministic destination walkers, not Pharaoh's wandering ones — randomness would break Ledger citability.
- **The floodplain cycle:** floodplain farms plant/harvest in the brief window after the flood recedes — high-yield, high-variance against stable meadow farms; flood quality is forecast and argued about. Tribes: floodplain fields tied to the river system and Markov weather; upland fields the safe alternative.
- **Monuments as staged logistics:** pyramids rise over years via quarries, sled teams, gangs — not bought in a click. Tribes: multi-season projects consuming labour, stone, food; interruption leaves a ruin for archaeology to work on.
- **Domain gods + kingdom rating:** each god's blessings/curses land in their domain (Osiris moves the flood, Ra moves standing/trade, Seth strikes troops); a patron expects more. Tribes: patron power per tribe, favour as domain-specific modifiers, tribute/requests as recurring menu pressure.
- **Desirability:** gardens/statues/temples raise ground; industry lowers it; housing won't evolve on undesirable land. Tribes: a siting field around monuments, granaries, tanneries, middens.
- *Leave:* mission ratings as win gates; labour-allocation micromanagement. *First prototype:* settlement tiers — the settlement's appearance becomes its report card.

**If only three things enter Tribes:** RCT's thought ledger (the world explains itself), Civ III's influence borders (territory changes hands without war), Pharaoh's settlement tiers (a place visibly becomes — or stops being — a town). All three are data and arithmetic; each writes Ledger events a chronicle can quote.

## 4. The Language Court — and the decision

**DECIDED (Matthew, the Tribune, 2026-12-09): the native Tribes game is built in C.** Rust stands as the measured, respectable alternative on record, not chosen.

Context: browser development continues — the living worlds keep turning — while the native path is built for a Steam-sellable game with bigger worlds and more detailed maps. The court judged on the actual build desk: **Debian 13 (trixie) on the Dell OptiPlex 9020 — i7-4770 (Haswell, 4c/8t, AVX2), 15 GiB RAM, Intel HD 4600 (OpenGL 4.3, no official Vulkan)**. Development is Debian; Windows is the export; Linux/Steam Deck is first-class.

The court's short verdict (*inference*, pre-spike): C is the safer pursuit — fastest iteration on this CPU, deepest vendored-library shelf, the RollerCoaster Tycoon shape. Rust is the stronger product bet *if* its build times pass — a compiler that catches the memory/concurrency bugs an agent-written sim would otherwise ship silently into people's saved histories. Graphics floor is the same either way: **OpenGL 3.3 core** (the HD 4600 has no Vulkan to develop against; a map that runs here runs on a Steam Deck and a decade of customer iGPUs). The build machine is the minimum spec — a gift, not a limitation.

Head-to-head, condensed:

- **Iteration on the 4770:** C compiles in seconds (few-file build, vendored headers, no package manager) — C's single biggest advantage here. Rust's lean loop (cargo check, incremental, low crate count) is workable; a Bevy-scale tree cold-builds in minutes on Haswell.
- **Sim speed at scale:** a draw, honestly. At 512×512 (262,144 cells) both run single-threaded if data is flat structure-of-arrays; the bottleneck is cache behaviour and algorithm choice, not language. Integer/fixed-point for anything the Ledger cites; floats for rendering only. AVX2 is an optional path, never the baseline.
- **Deterministic multicore:** C = manual discipline (pthreads/job system, fixed-order reductions; flecs brings a lockless scheduler). Rust = structurally safer (Send/Sync, rayon over chunks) — "the compiler proved no two threads touched this" is worth real money for a replayable history.
- **Agent-written code:** C's fluent-with-UB looks exactly like correct C until a save corrupts (mitigations: ASan/UBSan in every test build, warnings as errors, arenas). Rust's compiler errors are verbose, specific, machine-actionable — an agent iterates without a human in the loop; graph-shaped data (kinship, diplomacy) is handled the Tribes way anyway: integer IDs into tables, not pointers.
- **Plunder shelf:** C — SDL3 (zlib), raylib (zlib), sokol (zlib), flecs (MIT), SQLite (public domain), Lua (MIT), stb (PD/MIT) — vendored files, nothing phones a registry. Rust — macroquad or Bevy (MIT/Apache), serde, egui, steamworks crate (MIT/Apache); every crate is a transitive-dependency audit; Cargo.lock + vendoring mandatory.
- **Windows from Debian:** C via mingw-w64 (in trixie, GCC 14.2, UCRT variants); Rust via `x86_64-pc-windows-gnu` target on the same mingw underneath. MSVC-from-Linux is a detour for both.
- **Linux/Steam Deck trap (both):** a binary built on Debian 13 wants glibc 2.41 and refuses older systems — build releases inside the Steam Linux Runtime (sniper: Debian 11 base, glibc 2.31) or equivalent old baseline.
- **Steamworks:** SDK is proprietary either way. C uses the flat C API or a small C++ shim; Rust has the ready-made steamworks crate.
- **Saves/Ledger modelling:** C gives no help and no hindrance (explicit serialisation, versioned headers, SQLite). Rust's enums/Option/Result + serde are a quiet decisive advantage for "your world belongs to you" across updates.
- **Maintenance:** C11 written today compiles in twenty years; vendored libs are files in the repo. Rust's language is stable but its ecosystem churns (Bevy breaks ~quarterly) — survivable with pinning and a short dependency list.
- **Architecture note (either language):** sim core with no renderer in it; integer IDs and flat columns; deterministic chunk-parallel ticks; OpenGL 3.3 behind a thin seam; Lua/data files for tuning; SQLite under the Ledger; a platform shim owning window, files, Steam. Build that shape and the language choice stays reversible.

*The rest of the field, briefly:* **C++** — Steamworks-native, Dear ImGui/EnTT/flecs; pays in Haswell compile times and a surface no two agents write alike (pragmatic middle: C core + C++ shim). **Odin** — designed for exactly this, ships real products, but pre-1.0 with monthly breaking changes and thin council fluency. **Zig** — superb cross-compilation (`zig cc` worth using as a tool), pre-1.0 churn, sparse game shelf. **Go + Ebitengine** (Apache-2.0) — fast builds, trivial cross-compile, proven 2D on Steam; GC + 2D ceiling make it a tools language here. **C#/MonoGame or Godot** (MIT) — fastest road to a sellable game, but an engine owns the loop and a 262k-cell deterministic sim wants to own it itself (Godot + native extension is the honest version). **Jai** — closed invite-only beta; not pursuable. **JavaScript/Electron/Tauri** — the browser in a trench coat; that is the hamstring being left.

### The spike — measured on the OptiPlex, 2026-12-09

Same integer-only ternary-stencil + coord-hash workload in both languages; checksums **identical across all builds** (parity gate passed: 210,670,218 at 512×512; 39,442,115 at 256×192). Measured with the five worlds live, load average ≈ 45, single core pinned, median of 3 runs.

| | C `gcc -O2` | C `gcc -O3 -march=native` | Rust `cargo --release` |
|---|---|---|---|
| Tick, 512×512 | **9.04 ms** (111 t/s) | **7.74 ms** (129 t/s) | 13.11 ms (76 t/s) |
| Tick, 256×192 | **1.41 ms** (710 t/s) | 1.59 ms | 2.29 ms (436 t/s) |
| Clean build | **0.50 s** | 0.57 s | 3.15 s |
| Incremental build | **0.57 s** | 0.62 s | 1.96 s |
| Binary size | 16 KB | 20 KB | 494 KB (386 KB stripped) |
| Peak RSS (512×512) | 6,356 KB | 6,272 KB | 6,784 KB |

Reading: Rust's tick costs ~1.45× C −O2 (~1.69× C native); its build times **pass** at prototype scale (3.2 s clean / 2.0 s incremental for one crate; a many-crate engine would grow them — the caveat stands). C is faster per tick and builds ~6× faster clean — the safer pursuit, confirmed. But both crush the 4 Hz design target (Rust = ~19× headroom at 512×512), so the technical objection to Rust was removed; the choice turned on safety/ecosystem/taste, and **the Tribune chose C**. (The Rust gap's likely cause — bounds checks in safe inner loops — is *inference* in the spike report.) Full record: `tribes-language-spike-2026-12-09.md`; sources on the PC at `~/devstation/spike-lang/`, re-runnable.

## 5. The Dev Round — the product frame

The council (Livia, Calliope, Daedalus) was asked the corrected question — the Tribune's correction stands at the head of the round: **"No we dont need identical. We need to take our dev tests and port it into an actual game we could sell on steam."** Bigger worlds and better, more detailed maps are hard requirements. Browser dev continues meanwhile. **Verdict: unanimous C** — a standalone native product, NOT a port of the living sims and NOT identical replay. The five station worlds remain untouched: workshop and witnesses.

- **What carries** (Daedalus): the ternary matrix engine + the Quiet; herds + bestiary species-as-data; rivers (Priority-Flood + D8) + the river-as-highway cost field; GW-1 grievance/ultimatum politics; the Ledger as chronicle source and save spine; hash-of-coordinates RNG; the age/monument knowledge ladder; fire and weather; winter pressure.
- **What is rebuilt:** player agency. Populous frame — indirect rule, a guiding hand not a commander, few priced verbs (mana = population; the god shapes the ground; the rally point is the only order). A campaign of countries, the player's tribe carrying traits + ledger across them. Win conditions: age-crowning and monument-raising. Failure: winter and politics. The lab never had win/fail states; the game needs both.
- **What stays in the lab:** the keeper fleet, keeper-act gate, per-seat digests, daemon management. Qwen chiefs are a design question (opponent or off-by-default flavour), not a requirement — **the game must play fully offline with no model**.
- **Scale targets:** standard map **256×192** (49,152 cells, 7× the current 96×72); large option **512×384** (196,608 cells). Terrain ~10 B/cell: elements at 1 B + height int16 + soil int8 + moisture int8 + hydrology int32 (~500 KB terrain at standard size). Rivers become real drainage at that resolution; the height layer gives the 3D view actual relief. Speed discipline: matrices tick every tick; agents tick only in awake regions; terrain computed at seed, re-run only on change; spatial index rebuilt per season, not per tick; renderer reads a double buffer + chunked mesh.
- **Milestones:** M1 Prototype (C core, ternary engine, herds, rivers, one tribe, 256×192 in minimal 3D — proves scale) → M2 Vertical slice (the four player verbs priced in hidden population, one campaign country, one monument-crowned age transition, a winter that can kill — proves the game) → M3 Demo (campaign shell of three countries, traits carrying forward, Ledger chronicle as the player's history, save/load round-trip — proves the product) → M4 Steam page (Windows build, store page, trailer, press build — proves the market). **First code written: the tick loop + double-buffered state + awake-region scheduler. The spine first; the game is the flesh.**
- **The face** (Calliope): the first ten minutes must show a world breathing and let the player pull one lever and watch the ripple (open a ford, shift a patrol, back a claim). RCT-style readable thoughts at family level distilling into tribal collective thoughts. Detail that earns its place: named rivers doing real work, terrain readable at a glance, seasons you can see. Waste: any detail with no simulation hook. Sellable shape: handcrafted scenarios with real stakes + open sandbox; campaign optional, never gating the core.
- **The record in the product** (Livia): the Chronicle becomes a headline feature in three levels — the **Chronicle** (readable annal; important events proper entries, routine events honestly summarised; it must never invent history to fill a quiet page), the **Historical Atlas** (the map remembers: ruins, old borders, extinct species, former settlements inspectable), the **World Ledger** (full event history, searchable, exportable as JSON; the Chronicle exportable as a formatted history book). Fact vs story-about-fact is law: model-written epithets are literary annotation, not evidence. Canon in three tiers: inherited laws never contradicted (ternary matrices, the Quiet, fossilised-never-deleted, persistent ruins, continuous simulation); inherited country expandable but never quietly rewritten; product invention owes a stranger an on-ramp without house mythology. The Ealdenmot in-game is emergent, not an unlock: Assembly → Representation → Deliberation → Decision → Consequence; the player remains Witness-with-Hands. Save law: three versions never collapsed (save-format, ruleset, game); updates preserve worlds under their original ruleset, new rules prospective only; migration = backup, validate, migrate a copy, verify, then replace, failure restores. Customer-visible law: **"Your world belongs to you"** — no mandatory cloud account, no server for single-player, local saves, portable exports.
- **The shared hardest problem — legibility.** All three seats named it independently: Daedalus — the player must see what their hand cost without ever seeing a number (the Visible/Hidden law forbids the census). Calliope — readable causality at scale; causes blur unless UI, map cues, and Chronicle surface the chains. Livia — large *and* legible; geography must give history reasons (watersheds, fertile valleys, mountains shaping weather), because "a 512×512 grid of random terrain is merely a larger random terrain." The dev tests solved the simulation; the product must solve the read.

## 6. Sources

- Full plunder report (per-candidate detail, Q2 ideas, licence court, unverified list): `research-plunder-report-2026-12-09.md` in this folder; local master at `~/workspace/research_notes/tribes-open-source-plunder-research-20261209-1624/report.md`.
- Classic ancestors + language court as published: the Plunder Research space, *Tribes of Ealdforn — Plunder Research* (sections "Three classic ancestors" and "Native languages: C vs Rust"). Ancestors drawn from manuals/guides/reviews (frameadvance.net for RCT; civ3.evergamer.com for Civ III; MobyGames/StrategyWiki/PC Gamer for Pharaoh) — exact proprietary formulas unverified. Language section was desk research at publication (Intel HD 4600 table, Debian mingw-w64 packages, Steamworks docs, SDL3/raylib/sokol/flecs/Bevy/macroquad/steamworks-crate/Odin/Zig/Godot/MonoGame/Ebitengine pages) — its compile/tick judgements were labelled inference and were later superseded by the measured spike below.
- Language spike (measured): `~/workspace/your_files/tribes-language-spike-2026-12-09.md`; sources `spike.c` / `spike.rs`, also on the PC at `~/devstation/spike-lang/`.
- Dev round (filed): `~/workspace/goals/tribes-of-ealdforn/files/tribes-of-ealdforn/plan-dev-round-steam-{livia,calliope,daedalus}.md`.
- Unverified items carried from the report: the exact LICENSE of the canonical Cell2Fire repo (MIT seen on a mirror; the fire2a line is GPL-3) — check the repo actually cloned; licences for FS25 SoilFertilizer, predator-flocks, df-storyteller unchecked (ideas only); Custodian's maturity unestablished; star counts/activity are search-index values from 2026-12-09.

*Every value above carries its source; every hedge the research attached travels with it.*
