# Inheritance — standalone dynasty sim

Tribune's order (2026-12-10): *"Maybe we should dev standalone inheritance
Sim that way we just sort of merge then."* So this is the bloodline game
developed clean, on its own, designed from the first line to merge into
Tribes of Ealdforn without a rewrite.

**Play:** open `index.html` (any static host / APK WebView assets — three
files, no build, no network, no permissions). Saves to localStorage.
**Test:** `node test.js` — 100-year runs under every law, determinism,
actions, regency, Tribes bridge roundtrip.

## Files

| File | What |
|---|---|
| `inheritance.js` | Pure engine. No DOM, no deps, deterministic seeded RNG. Browser global `Inheritance` + Node `module.exports`. |
| `index.html` + `style.css` + `ui.js` | Playable page: throne room, court claimants, family tree, character cards, chronicle, neighbour houses, tutorial-lite. |
| `test.js` | Node proof suite. |
| `shots/` | Screenshot proof. |

## The game

- **Starter kin, no lone founder** — dead grandfather, parents, a rival
  uncle's branch that remembers being denied, siblings. Politics from turn one.
- **Four succession laws** — primogeniture, eldest-child, elective moot,
  gavelkind (holdings split among siblings). Changeable mid-reign at a
  grievance cost. Measured over 100-year runs: elective successions are
  smooth; hereditary laws crisis when a rival outweighs the lawful heir
  plus the law's own weight (+20).
- **Claimant metric** — Tribes' bloodScore/claimantScore, generalised to
  any house: blood, age, prestige, support, maternal lineage, title tier,
  root lean, designation bonus, grievance drag. Ternary band −1/0/+1.
- **Regency** — a child on the seat is ruled for until sixteen; a
  grievance-laden regent may refuse to lay it down.
- **Ternary character verbs** — listen +1 / talk 0 / rebuke −1; marriage
  stance tribute +1 / claim 0 / raid-claim −1. They remember.
- **Designate, exile, challenge** — command the chaos.
- **Neighbour houses** simulate too (own laws, own successions), so
  marriage ties real dynasties together.
- **Succession never breaks** — no claimant of the blood means the moot
  raises one of the people and the title is diminished. Proven: 16 runs ×
  100 years, seat never empty.
- **Deterministic** — same seed + same actions = same history, same
  `stateHash()`. No `Date`, no `Math.random` in the engine.

## Merge plan into Tribes

The engine is a **superset** of Tribes' `HOUSE` (dynasty.js). Merge is
wiring, in four steps:

### 1. Drop in the engine
Copy `inheritance.js` into the Tribes app assets beside `dynasty.js`.
It has no dependencies and no DOM; it will not fight the core sim.

### 2. Bridge the save shape (already written + tested)
```js
// Tribes HOUSE -> engine state (on load / founding)
var inh = Inheritance.importTribesHouse(HOUSE, { year: yearOf(st) * 2 + 1 });
// engine state -> Tribes HOUSE (on save)
HOUSE = Inheritance.exportTribesHouse(inh, inh.playerHouseId, yearOf(st));
```
Shape mapping:

| Tribes `HOUSE` / person | Inheritance | Note |
|---|---|---|
| `tribeId`, `titleRoot`, `titleTier` | `house.tribeId/titleRoot/titleTier` | identical |
| `chiefId`, `regentId`, `nextId`, `rng` | same names | identical |
| `alliances {tribeId: -1/0/1}` | `house.alliances {houseId: -1/0/1}` | bridge converts via each house's `tribeId` |
| person `bornGen` + `startAge` | person `bornYear` | Tribes gen = 2 years: `age = startAge + (gen − bornGen) × 2`; bridge converts at the seam |
| person `deathGen` | `deathYear` | same conversion |
| `traits[5]` ternary, `prestige`, `support`, `grievance`, `memory`, `epithet`, `exiled`, `father/mother/spouse` | identical | copied verbatim |
| role `'wife'` | role `'spouse'` | bridge translates both ways |
| — (new) | `house.law`, `designatedHeirId`, `holdings` | exported under `HOUSE.inheritance.*`; Tribes ignores unknown keys today, so old saves stay valid |

### 3. Replace the generation tick
Tribes `DYN_onGen()` (births/deaths/succession inside dynasty.js) becomes:
```js
// once per Tribes season progress:
var evs = Inheritance.advanceSeason(inh);
evs.forEach(function (e) { chron(e.type, e.text); alert_(e.text); });
HOUSE = Inheritance.exportTribesHouse(inh, inh.playerHouseId, yearOf(st));
```
Neighbour tribes each get a house (`foundHouse` per tribe, `tribeId`
set) — that replaces court.js's neighbour-ruler stubs with real
dynasties, and wife-claim already ties into the parent ruler.

### 4. Reuse the UI pieces
`familyTree(state, house)` returns render-ready rows (generation, claim,
isChief/isHeir/isRegent) for the Tribes tree sheet; `claimants()` feeds
the Claim sheet; `marriageCandidates()`/`marry()` feed the Wife sheet
(price is advisory — Tribes deducts stock itself); `designateHeir`,
`exile`, `challenge`, `interact` are the court verbs. Law choice joins
the founding screen beside title-root choice.

### API surface
```
createState({seed, titleRoot, law, houseName, tribeId, chiefName, neighbours})
advanceSeason(state) / advanceYear(state)        -> events[]
claimants(state, house) / lawfulHeir / heir      -> {p, s:{total,band,blood}}
marriageCandidates(state, house, person)         -> candidates[]
marry(state, house, personId, cand, stance)      -> {ok, msg}
designateHeir / exile / challenge / interact(±1/0) / setLaw
familyTree(state, house)                         -> render rows
exportTribesHouse / importTribesHouse            -> merge bridge
stateHash(state)                                 -> determinism check
```

## Honest limits

- Holdings are a counter, not map cells — Tribes owns land; gavelkind
  splits the counter until the merge maps it to works/grounds.
- Marriage price is not deducted here (no stockpile standalone); Tribes
  deducts on merge.
- Population brake keeps a house a court (~30–45 living), not a census.
- Title evolution gates (monuments/population) stay Tribes-side; the
  engine carries `titleTier` but does not raise it.

## v0.2 — The Keep (2026-12-10)
Tribune verdict on v0.1: "Terrible. No tree or people." UI rebuilt as a
Fallout-Shelter-style castle cutaway: Solar/Chapel/Armoury, Nursery/
Throne Room/Great Hall, Gate/Crypt/Stores. People are totem figures
living and walking in rooms (ruler enthroned, children in nursery,
elders in chapel, rival lurking at the gate); tap anyone. Family tree
is a tapestry panel with generations, spouse links and a crypt row.
Framing: Tribes map = exterior world; this keep = interior. Merge
later as "enter keep". Engine and tests unchanged.

## Keep v3 council build (build v4, 2026-12-10)
Council consensus implemented on Gaia before Tribes merge:
- Livia: household verbs, routines interrupted by Need/Relationship/Claim/Opportunity/Consequence, three inventories (following/keep/country), one season one commit, tapestry grows (birth woven, marriage band, death dimmed, exile cut thread).
- Calliope: thought bubbles, ternary room verbs Favor/Hold/Sideline, Stock/Ration/Open, Bar/Watch/Muster.
- Daedalus: petitioner loop (named someone, +1 grant / 0 defer-promise / -1 refuse, visible cost, memory returns as gift/betrayal/grievance), visible build watermark, 2D fallback always draws.
Tests: petitioner, cost, consequence return, deferral return, inventories, verbs, tapestry marks.
