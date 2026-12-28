
# CK-001 Technical Specification

## 1. Mission

Provide a durable, portable, model-independent memory substrate that AI agents can write to and retrieve from across sessions.

## 2. Selected architecture

- Deployment: local Gaia subsystem.
- Interface: open, documented REST API.
- Initial access boundary: loopback only.
- Priority: memory and continuity.
- Database: SQLite.
- Event stream: append-only event records in SQLite, mirrored to JSONL.
- Search: SQLite FTS5.
- Data interchange: JSON.
- Model dependency: none.

## 3. Design invariants

1. Memories have stable identifiers.
2. Every write identifies its agent and timestamp.
3. Every write emits an immutable event.
4. Corrections in future versions must be represented as new events, not silent mutation.
5. Export must not require a proprietary service.
6. The kernel stores information; it does not decide that stored information is true.
7. The API must remain usable without a specific model vendor.
8. Network exposure must be explicit and protected.

## 4. Initial API

- `GET /health`
- `POST /v1/memories`
- `GET /v1/memories/{memory_id}`
- `GET /v1/recall?q=...`
- `GET /v1/export`
- `GET /v1/events?limit=...` (Chronicle, newest first)
- `GET /v1/stats`
- `GET /` (Mnemosyne console, served by the kernel; offline, no external assets)

Agent identity is supplied by `X-Agent-ID`. If omitted, it is recorded as `anonymous`.

## 5. Initial record

```json
{
  "id": "UUID",
  "content": "Text",
  "kind": "observation",
  "agent_id": "clio",
  "source": "source label",
  "tags": ["tag-a"],
  "created_at": "UTC ISO-8601"
}
```

## 6. Event model

Each memory write produces a `memory.created` event containing:
- event ID
- event type
- timestamp
- actor
- memory ID
- complete memory payload

SQLite is authoritative. JSONL is a portable mirror regenerated from SQLite on service startup.

## 7. Non-goals for v0.1

- Public unauthenticated hosting.
- Autonomous truth scoring.
- Vector database.
- Agent personality simulation.
- Automatic ingestion of private conversations.
- Cross-machine synchronization.

## 8. Acceptance criteria

- Memory survives process restart.
- Search returns matching records.
- Two distinct agent IDs can write to the same store.
- Each write has a corresponding event.
- Export includes memories and events.
- Tests pass on Python 3.11+.

## 9. CK-002 — Identity, Provenance & Integrity (v0.3.0)

- Agents table; initial identities clio, livia, muse, human. Bearer-token
  authentication for writes, SHA-256 token hashes only, seed tokens in
  `data/agent-tokens.json` (0600, gitignored). X-Agent-ID is a label;
  mismatch with the token's agent is rejected as impersonation.
- Provenance fields recorded_by/at, source_type, source_reference,
  source_description, epistemic_status. Legacy records: unknown /
  unverified / is_legacy, original label preserved, never auto-verified.
- Corrections are append-only new records (supersedes_id + reason);
  superseded status is derived, originals never mutated; full chain via
  `/v1/memories/{id}/history`.
- Events are hash-chained (prev_hash/event_hash over canonical JSON);
  `/v1/integrity/verify` recomputes and checks the JSONL mirror. Legacy
  events chained at migration. A privileged operator rewriting both
  stores and recomputing the chain is out of scope until an external
  anchor (signed/published chain head) exists.
- Reads remain unauthenticated behind the loopback bind; per-agent read
  permissions and Tailnet exposure controls are the next milestone.
- Migration is idempotent and non-destructive; back up DB + JSONL first.
