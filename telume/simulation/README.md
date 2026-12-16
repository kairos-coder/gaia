# Telumë Simulation Records — 3450 AC

Additive persistent records for the Aristopol campaign. ChatGPT is Game Master;
Clio is simulation manager / technical steward; Matthew is Tribune and ratifies canon.

## Authorities (do not duplicate or overwrite)
- Geography: `kairos-coder/ealdforn` → `telume/atlas.html`
- Population: `../json/population_3450.json` (gaia)
- Economy: `../json/economy_3450.json` (gaia)
- Military: `../json/military_3450.json` (gaia)

## Records
- `state.json` — index, pending decisions
- `senate.json` — institutions, members (none invented), benches (PROPOSAL)
- `houses.json` — political houses (none documented; template only)
- `cities.json` — seven Haldorian cities + three realms, accession status
- `treaties.json` — Radogost Treaty of Sisterhood: SUBMITTED, vote pending
- `grain-compact.json` — compact terms, food estimates, unknowns
- `ledger.json` — chronological decision/ratification ledger (append-only)
- `events.json` — monthly events (append-only)
- `index.html` — lightweight viewer (serve over HTTP; fetch fails on file://)

## Rules
Provenance on every record: CANON / CAMPAIGN_ESTABLISHED / ESTIMATE / PROPOSAL / UNKNOWN.
Never promote a proposal to canon. Never invent population, treasury, reserves,
trade volumes, prices, or military strengths. Ratification votes are recorded
only after they happen in play.
