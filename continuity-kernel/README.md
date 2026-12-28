
# Continuity Kernel CK-001

A local-first, model-independent memory service for Gaia and other AI agents.

**Release:** 0.2.0 (CK-001 baseline + Mnemosyne console v0.1)  
**Architecture:** local service, open REST interface, memory-first  
**Storage:** SQLite + append-only JSONL event mirror  
**Runtime:** Python 3.11+

## What works in this prototype

- Store durable memories with stable IDs.
- Search memories by text.
- Retrieve an individual memory.
- Record agent identity and source metadata.
- Preserve an immutable event history in SQLite.
- Mirror events to `data/events.jsonl`.
- Export memories and events as JSON.
- Run automated tests.
- **Mnemosyne console** at `/`: Recall, Preserve, Chronicle, Inspect, Export, Health — served by the kernel itself, same origin, no external assets, works offline. A GitHub Pages page cannot reach `127.0.0.1` on the host; the console lives next to the memory substrate.

## Security boundary

The server binds to `127.0.0.1` by default. This is intentional. "Open agent interface" means a documented interface that compatible agents can use; it does **not** mean exposing an unauthenticated service to the public internet.

For access from other trusted devices, put the service behind a private network such as Tailscale and a firewall. Do not bind to `0.0.0.0` on an untrusted network. Authentication, per-agent permissions, rate limits, and remote exposure controls are not yet implemented.

## Quick start

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn kernel.app:app --host 127.0.0.1 --port 8787
```

Open the Mnemosyne console at `http://127.0.0.1:8787/` and the interactive API docs at `http://127.0.0.1:8787/docs`.

## API

### Store a memory

```bash
curl -X POST http://127.0.0.1:8787/v1/memories \
  -H 'Content-Type: application/json' \
  -H 'X-Agent-ID: clio' \
  -d '{
    "content": "The kernel stores durable agent memories.",
    "kind": "observation",
    "source": "manual-test",
    "tags": ["kernel", "architecture"]
  }'
```

### Search memories

```bash
curl 'http://127.0.0.1:8787/v1/recall?q=durable&limit=10'
```

### Retrieve a memory

```bash
curl http://127.0.0.1:8787/v1/memories/MEMORY_ID
```

### Chronicle and stats

```bash
curl 'http://127.0.0.1:8787/v1/events?limit=50'
curl http://127.0.0.1:8787/v1/stats
```

### Export

```bash
curl http://127.0.0.1:8787/v1/export -o continuity-export.json
```

## Data model

A memory has:
- `id`: stable UUID
- `content`: stored text
- `kind`: observation, note, lesson, decision, or other
- `agent_id`: writer identity
- `source`: optional provenance label
- `tags`: searchable labels
- `created_at`: UTC timestamp

Each write also creates an immutable event record. The SQLite `events` table is authoritative; `events.jsonl` is a rebuildable mirror. On startup, the mirror is reconciled from the database.

## Run tests

```bash
pytest -q
```

## Current limitations

CK-001 v0.1 is a working foundation, not a production multi-tenant system:
- No authentication or per-agent authorization yet.
- No semantic/vector search yet; search is lexical.
- No claim verification or relationship graph yet.
- No automatic conversation ingestion.
- No public-network deployment.
- No multi-host replication.

These are deliberate exclusions from the first milestone.
