# Continuity Kernel

A local-first, model-independent memory service for Gaia and other AI agents.

**Release:** 0.3.0 (CK-002 — Identity, Provenance & Integrity; baseline CK-001 v0.2.0, commit `256d1fc`)
**Architecture:** local service, open REST interface, memory-first
**Storage:** SQLite + append-only JSONL event mirror, hash-chained
**Runtime:** Python 3.11+

The kernel distinguishes who recorded something, what it says, where it
originated, whether it is an observation / sourced claim / interpretation /
decision, and whether it has been corrected or challenged. **Recording a
claim does not verify its truth.** Nothing is auto-promoted to `verified`.

## Identity (CK-002)

Initial agents: `clio`, `livia`, `muse`, `human`. Writes require a bearer
token; only the token's SHA-256 hash is stored. `X-Agent-ID` is a
caller-supplied label, never proof — if it disagrees with the token's agent
the write is rejected (403, impersonation). No/invalid token: 401.

Seed tokens are written once to `data/agent-tokens.json` (mode 0600,
gitignored) at first migration. Register more agents either via the API
(requires an existing agent's token, new token returned once) or the
operator CLI on the host:

```bash
python3 scripts/register_agent.py daedalus Daedalus   # prints token once
python3 scripts/register_agent.py --rotate clio       # rotate a token
```

Reads are unauthenticated in this milestone; the security boundary is the
loopback bind (see below). Authentication before any Tailnet exposure is
the next milestone.

## Provenance

Every memory carries `recorded_by`, `recorded_at`, `source_type`
(conversation, document, webpage, direct_observation, human_statement,
agent_inference, imported_record, unknown), `source_reference`,
`source_description`, and `epistemic_status` (unverified, reported,
observed, corroborated, disputed, verified). Pre-CK-002 records are marked
`source_type: unknown`, `epistemic_status: unverified`, `is_legacy: true`,
`auth_method: legacy_unverified` — their original `agent_id` label is
preserved as `recorded_by`, not upgraded to authenticated identity.
Legacy aliases `agent_id`, `source`, `created_at` remain in responses.

## Corrections

Append-only. `POST /v1/memories/{id}/corrections` (alias `.../supersede`)
creates a new record with `supersedes_id` and a required `reason`; the
original row is never mutated and stays retrievable with derived
`status: superseded`. Correcting an already-superseded record returns 409
pointing at the current head. `GET /v1/memories/{id}/history` returns the
full chain, oldest first, with correcting agent and reason per version.

## Integrity

Each event has a stable `event_id`, `prev_hash`, and `event_hash` =
SHA-256 of its canonical JSON (event_id, type, time, actor, payload,
prev_hash). `GET /v1/integrity/verify` recomputes the chain, reports the
first broken link, and checks the JSONL mirror against SQLite.

What this protects against: silent post-hoc edits, deletions, or reordering
of events after they were chained (legacy CK-001 events were chained at
migration time, so evidence runs from migration onward). What it does
**not** do: stop a privileged operator with write access to both stores
from rewriting history and recomputing the whole chain. That needs an
external anchor (signed/published chain head) — deferred, see SPEC.

## Security boundary

The server binds to `127.0.0.1:8787` only. "Open agent interface" means a
documented interface compatible agents can use; it does **not** mean
exposing the service to the public internet or Tailnet. Do not bind to a
public address. No secrets, live databases, tokens, or private exports are
committed (`.gitignore` covers `data/*.db`, `data/events.jsonl`,
`data/agent-tokens.json`, `data/backups/`).

## Quick start

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn kernel.app:app --host 127.0.0.1 --port 8787
```

Mnemosyne console at `http://127.0.0.1:8787/` (Recall with agent / source
type / epistemic / status filters, Preserve with token + provenance,
Chronicle with event hashes, Inspect with correction history and integrity
verification, Export, Health — offline, no external assets). API docs at
`/docs`.

## API examples

```bash
TOKEN=$(python3 -c "import json;print(json.load(open('data/agent-tokens.json'))['clio'])")

# Store with provenance
curl -X POST http://127.0.0.1:8787/v1/memories \
  -H 'Content-Type: application/json' -H "Authorization: Bearer $TOKEN" \
  -d '{"content":"The kernel stores durable agent memories.",
       "kind":"observation","source_type":"direct_observation",
       "source_reference":"manual-test","epistemic_status":"observed",
       "tags":["kernel"]}'

# Correct (append-only)
curl -X POST http://127.0.0.1:8787/v1/memories/MEMORY_ID/corrections \
  -H 'Content-Type: application/json' -H "Authorization: Bearer $TOKEN" \
  -d '{"content":"Corrected text.","reason":"What was wrong"}'

curl http://127.0.0.1:8787/v1/memories/MEMORY_ID/history
curl 'http://127.0.0.1:8787/v1/recall?q=durable&agent=clio&status=current'
curl http://127.0.0.1:8787/v1/agents
curl http://127.0.0.1:8787/v1/agents/clio/memories
curl http://127.0.0.1:8787/v1/integrity/verify
curl http://127.0.0.1:8787/v1/export -o continuity-export.json
```

Endpoints: `GET /health`, `POST|GET /v1/memories[/{id}]`,
`POST /v1/memories/{id}/corrections|supersede`,
`GET /v1/memories/{id}/history`, `GET /v1/recall` (filters: agent,
source_type, epistemic_status, kind, status), `GET|POST /v1/agents`,
`GET /v1/agents/me`, `GET /v1/agents/{id}[/memories]`, `GET /v1/events`,
`GET /v1/integrity/verify`, `GET /v1/stats`, `GET /v1/export`, `GET /`.

## Migration

`init_db()` migrates CK-001 in place, idempotently and non-destructively:
adds provenance/correction/hash columns, backfills legacy provenance as
unknown/unverified, chains existing events, seeds initial agents. Back up
`data/continuity.db` and `data/events.jsonl` before deploying a new
version (deployment procedure used for CK-002 is in the report; backups
live under `data/backups/`, gitignored).

## Run tests

```bash
pytest -q
```

10 tests covering the CK-002 order's 12 requirements (1 legacy migration,
2 two agents, 3 impersonation, 4 provenance restart, 5–6 correction +
chain, 7–8 chain verify + tamper, 9 JSONL/SQLite, 10 recall/export,
11 localhost binding, 12 clean-environment suite).
