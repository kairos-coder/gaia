from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("CK_DATA_DIR", BASE_DIR / "data"))
DB_PATH = Path(os.environ.get("CK_DB_PATH", DATA_DIR / "continuity.db"))
EVENTS_PATH = Path(os.environ.get("CK_EVENTS_PATH", DATA_DIR / "events.jsonl"))

SOURCE_TYPES = {
    "conversation", "document", "webpage", "direct_observation",
    "human_statement", "agent_inference", "imported_record", "unknown",
}
EPISTEMIC_STATUSES = {
    "unverified", "reported", "observed", "corroborated", "disputed",
    "verified",
}
INITIAL_AGENTS = {
    "clio": "Clio",
    "livia": "Livia",
    "muse": "Muse",
    "human": "Human operator",
}
GENESIS_HASH = "0" * 64


def now_utc() -> str:
    return datetime.now(timezone.utc).isoformat()


def connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    conn.execute("PRAGMA synchronous = FULL")
    return conn


def tokens_path() -> Path:
    return DB_PATH.parent / "agent-tokens.json"


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def event_hash(event: dict[str, Any]) -> str:
    """Hash canonical event content. Sequence is excluded: it is assigned
    by SQLite at insert; linkage is carried by prev_hash."""
    canonical = {
        "event_id": event["event_id"],
        "event_type": event["event_type"],
        "occurred_at": event["occurred_at"],
        "actor": event["actor"],
        "payload": event["payload"],
        "prev_hash": event["prev_hash"],
    }
    blob = json.dumps(
        canonical, ensure_ascii=False, sort_keys=True, separators=(",", ":")
    ).encode("utf-8")
    return hashlib.sha256(blob).hexdigest()


def _columns(conn: sqlite3.Connection, table: str) -> set[str]:
    return {r[1] for r in conn.execute(f"PRAGMA table_info({table})")}


def _add_column(conn, table, name, decl):
    if name not in _columns(conn, table):
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {name} {decl}")


def init_db() -> None:
    """Create schema and run the idempotent CK-001 -> CK-002 migration.

    Non-destructive: existing memory/event rows are never deleted or
    rewritten in content. Legacy memories gain provenance columns marked
    unknown/unverified/legacy; legacy events gain hash-chain columns
    computed at migration time (tamper evidence from migration onward).
    """
    with connect() as conn:
        conn.executescript("""
        CREATE TABLE IF NOT EXISTS memories (
            id TEXT PRIMARY KEY,
            content TEXT NOT NULL,
            kind TEXT NOT NULL,
            agent_id TEXT NOT NULL,
            source TEXT,
            tags_json TEXT NOT NULL DEFAULT '[]',
            created_at TEXT NOT NULL
        );
        CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts
        USING fts5(id UNINDEXED, content, kind, agent_id, source, tags);
        CREATE TABLE IF NOT EXISTS events (
            sequence INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id TEXT NOT NULL UNIQUE,
            event_type TEXT NOT NULL,
            occurred_at TEXT NOT NULL,
            actor TEXT NOT NULL,
            payload_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS agents (
            id TEXT PRIMARY KEY,
            display_name TEXT NOT NULL,
            token_hash TEXT NOT NULL,
            created_at TEXT NOT NULL,
            created_by TEXT,
            disabled INTEGER NOT NULL DEFAULT 0
        );
        """)
        # CK-002 memory provenance / correction columns.
        for name, decl in [
            ("recorded_by", "TEXT"),
            ("recorded_at", "TEXT"),
            ("source_type", "TEXT NOT NULL DEFAULT 'unknown'"),
            ("source_reference", "TEXT"),
            ("source_description", "TEXT"),
            ("epistemic_status", "TEXT NOT NULL DEFAULT 'unverified'"),
            ("supersedes_id", "TEXT REFERENCES memories(id)"),
            ("correction_reason", "TEXT"),
            ("auth_method", "TEXT NOT NULL DEFAULT 'legacy_unverified'"),
            ("is_legacy", "INTEGER NOT NULL DEFAULT 1"),
        ]:
            _add_column(conn, "memories", name, decl)
        # Backfill legacy rows only where provenance is absent. Content,
        # agent_id, source and created_at are untouched.
        conn.execute("""
            UPDATE memories SET
                recorded_by = COALESCE(recorded_by, agent_id),
                recorded_at = COALESCE(recorded_at, created_at),
                source_reference = COALESCE(source_reference, source)
            WHERE recorded_by IS NULL OR recorded_at IS NULL
        """)
        for name, decl in [("prev_hash", "TEXT"), ("event_hash", "TEXT")]:
            _add_column(conn, "events", name, decl)
        # Hash-chain backfill for pre-CK-002 events, in sequence order.
        rows = conn.execute(
            "SELECT sequence, event_id, event_type, occurred_at, actor, "
            "payload_json, prev_hash, event_hash FROM events "
            "ORDER BY sequence"
        ).fetchall()
        prev = GENESIS_HASH
        for r in rows:
            if r["event_hash"]:
                prev = r["event_hash"]
                continue
            ev = {
                "event_id": r["event_id"], "event_type": r["event_type"],
                "occurred_at": r["occurred_at"], "actor": r["actor"],
                "payload": json.loads(r["payload_json"]), "prev_hash": prev,
            }
            digest = event_hash(ev)
            conn.execute(
                "UPDATE events SET prev_hash = ?, event_hash = ? "
                "WHERE sequence = ?",
                (prev, digest, r["sequence"]),
            )
            prev = digest
        _seed_agents(conn)
        conn.execute("DELETE FROM memories_fts")
        conn.execute("""
            INSERT INTO memories_fts(id, content, kind, agent_id, source, tags)
            SELECT id, content, kind, agent_id, COALESCE(source, ''),
                   tags_json FROM memories
        """)
    sync_jsonl()


def _seed_agents(conn: sqlite3.Connection) -> None:
    """Register initial identities; plaintext tokens go only to the
    operator token file (mode 0600, gitignored), hashes to SQLite."""
    new_tokens: dict[str, str] = {}
    for agent_id, display in INITIAL_AGENTS.items():
        exists = conn.execute(
            "SELECT 1 FROM agents WHERE id = ?", (agent_id,)
        ).fetchone()
        if exists:
            continue
        token = secrets.token_urlsafe(32)
        conn.execute(
            "INSERT INTO agents(id, display_name, token_hash, created_at, "
            "created_by) VALUES (?, ?, ?, ?, ?)",
            (agent_id, display, hash_token(token), now_utc(), "ck002-seed"),
        )
        new_tokens[agent_id] = token
    if new_tokens:
        path = tokens_path()
        existing = {}
        if path.exists():
            try:
                existing = json.loads(path.read_text(encoding="utf-8"))
            except (ValueError, OSError):
                existing = {}
        existing.update(new_tokens)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(existing, indent=2) + "\n", encoding="utf-8")
        os.chmod(path, 0o600)


def authenticate(token: str | None) -> dict[str, Any] | None:
    if not token:
        return None
    digest = hash_token(token)
    with connect() as conn:
        rows = conn.execute(
            "SELECT id, display_name, token_hash, created_at, created_by "
            "FROM agents WHERE disabled = 0"
        ).fetchall()
    for r in rows:
        if hmac.compare_digest(r["token_hash"], digest):
            return {k: r[k] for k in
                    ("id", "display_name", "created_at", "created_by")}
    return None


def list_agents() -> list[dict[str, Any]]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT id, display_name, created_at, created_by, disabled "
            "FROM agents ORDER BY id"
        ).fetchall()
    return [dict(r) for r in rows]


def get_agent(agent_id: str) -> dict[str, Any] | None:
    with connect() as conn:
        r = conn.execute(
            "SELECT id, display_name, created_at, created_by, disabled "
            "FROM agents WHERE id = ?", (agent_id,)
        ).fetchone()
    return dict(r) if r else None


def register_agent(agent_id: str, display_name: str,
                   created_by: str) -> str:
    """Create identity + agent.registered event; return token once."""
    token = secrets.token_urlsafe(32)
    created_at = now_utc()
    event = {
        "event_id": str(uuid4()), "event_type": "agent.registered",
        "occurred_at": created_at, "actor": created_by,
        "payload": {"agent": {"id": agent_id,
                              "display_name": display_name,
                              "created_by": created_by}},
    }
    with connect() as conn:
        if conn.execute("SELECT 1 FROM agents WHERE id = ?",
                        (agent_id,)).fetchone():
            raise ValueError("agent_exists")
        conn.execute(
            "INSERT INTO agents(id, display_name, token_hash, created_at, "
            "created_by) VALUES (?, ?, ?, ?, ?)",
            (agent_id, display_name, hash_token(token), created_at,
             created_by),
        )
        _insert_event(conn, event)
    sync_jsonl()
    return token


def _insert_event(conn: sqlite3.Connection, event: dict[str, Any]) -> None:
    row = conn.execute(
        "SELECT event_hash FROM events ORDER BY sequence DESC LIMIT 1"
    ).fetchone()
    event["prev_hash"] = row[0] if row and row[0] else GENESIS_HASH
    event["event_hash"] = event_hash(event)
    conn.execute(
        "INSERT INTO events(event_id, event_type, occurred_at, actor, "
        "payload_json, prev_hash, event_hash) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (event["event_id"], event["event_type"], event["occurred_at"],
         event["actor"],
         json.dumps(event["payload"], ensure_ascii=False),
         event["prev_hash"], event["event_hash"]),
    )


def sync_jsonl() -> None:
    EVENTS_PATH.parent.mkdir(parents=True, exist_ok=True)
    with connect() as conn:
        rows = conn.execute(
            "SELECT sequence, event_id, event_type, occurred_at, actor, "
            "payload_json, prev_hash, event_hash FROM events "
            "ORDER BY sequence"
        ).fetchall()
    tmp = EVENTS_PATH.with_suffix(EVENTS_PATH.suffix + ".tmp")
    with tmp.open("w", encoding="utf-8") as handle:
        for row in rows:
            record = {
                "sequence": row["sequence"],
                "event_id": row["event_id"],
                "event_type": row["event_type"],
                "occurred_at": row["occurred_at"],
                "actor": row["actor"],
                "payload": json.loads(row["payload_json"]),
                "prev_hash": row["prev_hash"],
                "event_hash": row["event_hash"],
            }
            handle.write(json.dumps(record, ensure_ascii=False) + "\n")
        handle.flush()
        os.fsync(handle.fileno())
    tmp.replace(EVENTS_PATH)


_MEMORY_SELECT = (
    "SELECT m.*, s.id AS superseded_by_id FROM memories m "
    "LEFT JOIN memories s ON s.supersedes_id = m.id "
)


def _insert_memory(conn, memory):
    conn.execute(
        """INSERT INTO memories
           (id, content, kind, agent_id, source, tags_json, created_at,
            recorded_by, recorded_at, source_type, source_reference,
            source_description, epistemic_status, supersedes_id,
            correction_reason, auth_method, is_legacy)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)""",
        (memory["id"], memory["content"], memory["kind"],
         memory["recorded_by"], memory.get("source_reference"),
         json.dumps(memory["tags"], ensure_ascii=False),
         memory["recorded_at"], memory["recorded_by"],
         memory["recorded_at"], memory["source_type"],
         memory.get("source_reference"),
         memory.get("source_description"), memory["epistemic_status"],
         memory.get("supersedes_id"), memory.get("correction_reason"),
         memory.get("auth_method", "token")),
    )
    conn.execute(
        "INSERT INTO memories_fts(id, content, kind, agent_id, source, tags)"
        " VALUES (?, ?, ?, ?, ?, ?)",
        (memory["id"], memory["content"], memory["kind"],
         memory["recorded_by"], memory.get("source_reference") or "",
         " ".join(memory["tags"])),
    )


def add_memory_and_event(memory: dict[str, Any], event: dict[str, Any]) -> None:
    with connect() as conn:
        _insert_memory(conn, memory)
        _insert_event(conn, event)
    sync_jsonl()


def add_correction(memory: dict[str, Any], event: dict[str, Any]) -> None:
    """Append-only correction. Original row is never mutated; its
    superseded status is derived from the new record's supersedes_id."""
    target = memory["supersedes_id"]
    with connect() as conn:
        if not conn.execute("SELECT 1 FROM memories WHERE id = ?",
                            (target,)).fetchone():
            raise ValueError("not_found")
        head = conn.execute(
            "SELECT id FROM memories WHERE supersedes_id = ?", (target,)
        ).fetchone()
        if head:
            raise ValueError(f"already_superseded:{head[0]}")
        _insert_memory(conn, memory)
        _insert_event(conn, event)
    sync_jsonl()


def get_memory(memory_id: str) -> dict[str, Any] | None:
    with connect() as conn:
        row = conn.execute(
            _MEMORY_SELECT + "WHERE m.id = ?", (memory_id,)
        ).fetchone()
    return row_to_memory(row) if row else None


def memory_history(memory_id: str) -> list[dict[str, Any]] | None:
    """Full correction chain containing memory_id, oldest first."""
    with connect() as conn:
        row = conn.execute(
            _MEMORY_SELECT + "WHERE m.id = ?", (memory_id,)
        ).fetchone()
        if row is None:
            return None
        # Walk to root.
        root = row
        seen = set()
        while root["supersedes_id"] and root["id"] not in seen:
            seen.add(root["id"])
            parent = conn.execute(
                _MEMORY_SELECT + "WHERE m.id = ?", (root["supersedes_id"],)
            ).fetchone()
            if parent is None:
                break
            root = parent
        chain = []
        current = root
        seen = set()
        while current is not None and current["id"] not in seen:
            seen.add(current["id"])
            chain.append(row_to_memory(current))
            nxt = current["superseded_by_id"]
            current = conn.execute(
                _MEMORY_SELECT + "WHERE m.id = ?", (nxt,)
            ).fetchone() if nxt else None
    return chain


def search_memories(query: str, limit: int = 10, *,
                    agent: str | None = None,
                    source_type: str | None = None,
                    epistemic_status: str | None = None,
                    kind: str | None = None,
                    status: str = "all") -> list[dict[str, Any]]:
    clauses, params = [], []
    if agent:
        clauses.append("m.recorded_by = ?"); params.append(agent)
    if source_type:
        clauses.append("m.source_type = ?"); params.append(source_type)
    if epistemic_status:
        clauses.append("m.epistemic_status = ?")
        params.append(epistemic_status)
    if kind:
        clauses.append("m.kind = ?"); params.append(kind)
    if status == "current":
        clauses.append("s.id IS NULL")
    elif status == "superseded":
        clauses.append("s.id IS NOT NULL")
    where = (" AND " + " AND ".join(clauses)) if clauses else ""
    with connect() as conn:
        if query.strip():
            sql = (_MEMORY_SELECT.replace(
                "FROM memories m",
                "FROM memories_fts f JOIN memories m ON m.id = f.id")
                + "WHERE memories_fts MATCH ?" + where
                + " ORDER BY rank LIMIT ?")
            try:
                rows = conn.execute(sql, (query, *params, limit)).fetchall()
            except sqlite3.OperationalError:
                safe = '"' + query.replace('"', '""') + '"'
                rows = conn.execute(sql, (safe, *params, limit)).fetchall()
        else:
            rows = conn.execute(
                _MEMORY_SELECT + "WHERE 1=1" + where
                + " ORDER BY m.created_at DESC LIMIT ?",
                (*params, limit),
            ).fetchall()
    return [row_to_memory(r) for r in rows]


def list_events(limit: int = 50) -> list[dict[str, Any]]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT sequence, event_id, event_type, occurred_at, actor, "
            "payload_json, prev_hash, event_hash FROM events "
            "ORDER BY sequence DESC LIMIT ?", (limit,)
        ).fetchall()
    return [_event_row(r) for r in rows]


def _event_row(r: sqlite3.Row) -> dict[str, Any]:
    return {
        "sequence": r["sequence"], "event_id": r["event_id"],
        "event_type": r["event_type"], "occurred_at": r["occurred_at"],
        "actor": r["actor"], "payload": json.loads(r["payload_json"]),
        "prev_hash": r["prev_hash"], "event_hash": r["event_hash"],
    }


def verify_integrity() -> dict[str, Any]:
    """Recompute the hash chain and compare SQLite with the JSONL mirror.

    Detects post-hoc edits, deletions and reordering of events. It does
    NOT stop a privileged operator with write access to both stores from
    rewriting history and recomputing the whole chain; that requires an
    external anchor (signed/published chain head), deferred.
    """
    with connect() as conn:
        rows = conn.execute(
            "SELECT sequence, event_id, event_type, occurred_at, actor, "
            "payload_json, prev_hash, event_hash FROM events "
            "ORDER BY sequence"
        ).fetchall()
    prev = GENESIS_HASH
    broken = None
    for r in rows:
        ev = _event_row(r)
        if ev["prev_hash"] != prev:
            broken = {"sequence": r["sequence"], "event_id": r["event_id"],
                      "reason": "prev_hash does not match previous "
                                "event_hash"}
            break
        if event_hash(ev) != ev["event_hash"]:
            broken = {"sequence": r["sequence"], "event_id": r["event_id"],
                      "reason": "event_hash does not match recomputed "
                                "canonical content"}
            break
        prev = ev["event_hash"]
    jsonl_ok, jsonl_detail = True, "mirror matches SQLite"
    try:
        lines = [json.loads(x) for x in
                 EVENTS_PATH.read_text(encoding="utf-8").splitlines()
                 if x.strip()]
        if len(lines) != len(rows):
            jsonl_ok = False
            jsonl_detail = (f"JSONL has {len(lines)} lines, SQLite has "
                            f"{len(rows)} events")
        else:
            for line, r in zip(lines, rows):
                if (line.get("event_id") != r["event_id"]
                        or line.get("event_hash") != r["event_hash"]):
                    jsonl_ok = False
                    jsonl_detail = (f"JSONL/SQLite mismatch at sequence "
                                    f"{r['sequence']}")
                    break
    except (OSError, ValueError) as exc:
        jsonl_ok, jsonl_detail = False, f"JSONL unreadable: {exc}"
    return {
        "valid": broken is None and jsonl_ok,
        "chain_valid": broken is None,
        "events_checked": len(rows),
        "chain_head": prev if rows else GENESIS_HASH,
        "first_broken_link": broken,
        "jsonl_consistent": jsonl_ok,
        "jsonl_detail": jsonl_detail,
    }


def stats() -> dict[str, Any]:
    with connect() as conn:
        memories = conn.execute("SELECT COUNT(*) FROM memories").fetchone()[0]
        events = conn.execute("SELECT COUNT(*) FROM events").fetchone()[0]
        agents = conn.execute("SELECT COUNT(*) FROM agents").fetchone()[0]
        superseded = conn.execute(
            "SELECT COUNT(DISTINCT supersedes_id) FROM memories "
            "WHERE supersedes_id IS NOT NULL").fetchone()[0]
        kinds = {r["kind"]: r["n"] for r in conn.execute(
            "SELECT kind, COUNT(*) AS n FROM memories GROUP BY kind")}
        by_agent = {r["recorded_by"]: r["n"] for r in conn.execute(
            "SELECT recorded_by, COUNT(*) AS n FROM memories "
            "GROUP BY recorded_by")}
        latest = conn.execute(
            "SELECT MAX(created_at) FROM memories").fetchone()[0]
        head = conn.execute(
            "SELECT event_hash FROM events ORDER BY sequence DESC LIMIT 1"
        ).fetchone()
    return {
        "memories": memories, "events": events, "agents": agents,
        "memories_by_agent": by_agent, "superseded": superseded,
        "kinds": kinds, "latest_memory_at": latest,
        "chain_head": head[0] if head else GENESIS_HASH,
        "db_bytes": DB_PATH.stat().st_size if DB_PATH.exists() else 0,
        "events_jsonl_bytes": (EVENTS_PATH.stat().st_size
                               if EVENTS_PATH.exists() else 0),
    }


def export_all() -> dict[str, Any]:
    with connect() as conn:
        memories = conn.execute(
            _MEMORY_SELECT + "ORDER BY m.created_at").fetchall()
        events = conn.execute(
            "SELECT sequence, event_id, event_type, occurred_at, actor, "
            "payload_json, prev_hash, event_hash FROM events "
            "ORDER BY sequence").fetchall()
    return {
        "format": "continuity-kernel-export",
        "version": "0.3.0",
        "exported_at": now_utc(),
        "agents": list_agents(),
        "memories": [row_to_memory(r) for r in memories],
        "events": [_event_row(r) for r in events],
        "integrity": verify_integrity(),
    }


def row_to_memory(row: sqlite3.Row) -> dict[str, Any]:
    keys = row.keys()
    superseded_by = row["superseded_by_id"] if "superseded_by_id" in keys else None
    return {
        "id": row["id"],
        "content": row["content"],
        "kind": row["kind"],
        # Backward-compatible aliases.
        "agent_id": row["recorded_by"] or row["agent_id"],
        "source": row["source_reference"] if "source_reference" in keys
                  else row["source"],
        "tags": json.loads(row["tags_json"]),
        "created_at": row["created_at"],
        # CK-002 provenance.
        "recorded_by": row["recorded_by"] or row["agent_id"],
        "recorded_at": row["recorded_at"] or row["created_at"],
        "source_type": row["source_type"],
        "source_reference": row["source_reference"],
        "source_description": row["source_description"],
        "epistemic_status": row["epistemic_status"],
        "auth_method": row["auth_method"],
        "is_legacy": bool(row["is_legacy"]),
        # Correction state (derived; original row never mutated).
        "supersedes_id": row["supersedes_id"],
        "superseded_by_id": superseded_by,
        "correction_reason": row["correction_reason"],
        "status": "superseded" if superseded_by else "current",
    }
