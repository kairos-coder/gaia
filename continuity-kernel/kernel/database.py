
from __future__ import annotations

import json
import os
import sqlite3
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("CK_DATA_DIR", BASE_DIR / "data"))
DB_PATH = Path(os.environ.get("CK_DB_PATH", DATA_DIR / "continuity.db"))
EVENTS_PATH = Path(os.environ.get("CK_EVENTS_PATH", DATA_DIR / "events.jsonl"))


def connect() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    conn.execute("PRAGMA synchronous = FULL")
    return conn


def init_db() -> None:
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
        """)
        # Rebuildable index: recreate rows from authoritative memories.
        conn.execute("DELETE FROM memories_fts")
        conn.execute("""
            INSERT INTO memories_fts(id, content, kind, agent_id, source, tags)
            SELECT id, content, kind, agent_id, COALESCE(source, ''),
                   tags_json FROM memories
        """)
    sync_jsonl()


def sync_jsonl() -> None:
    """Rebuild JSONL mirror from authoritative SQLite event table."""
    EVENTS_PATH.parent.mkdir(parents=True, exist_ok=True)
    with connect() as conn:
        rows = conn.execute(
            "SELECT event_id, event_type, occurred_at, actor, payload_json "
            "FROM events ORDER BY sequence"
        ).fetchall()
    tmp = EVENTS_PATH.with_suffix(EVENTS_PATH.suffix + ".tmp")
    with tmp.open("w", encoding="utf-8") as handle:
        for row in rows:
            record = {
                "event_id": row["event_id"],
                "event_type": row["event_type"],
                "occurred_at": row["occurred_at"],
                "actor": row["actor"],
                "payload": json.loads(row["payload_json"]),
            }
            handle.write(json.dumps(record, ensure_ascii=False) + "\n")
        handle.flush()
        os.fsync(handle.fileno())
    tmp.replace(EVENTS_PATH)


def add_memory_and_event(memory: dict[str, Any], event: dict[str, Any]) -> None:
    """Commit memory and event atomically; then refresh portable JSONL mirror."""
    with connect() as conn:
        conn.execute(
            """INSERT INTO memories
               (id, content, kind, agent_id, source, tags_json, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (
                memory["id"], memory["content"], memory["kind"],
                memory["agent_id"], memory.get("source"),
                json.dumps(memory["tags"], ensure_ascii=False),
                memory["created_at"],
            ),
        )
        conn.execute(
            """INSERT INTO events
               (event_id, event_type, occurred_at, actor, payload_json)
               VALUES (?, ?, ?, ?, ?)""",
            (
                event["event_id"], event["event_type"], event["occurred_at"],
                event["actor"], json.dumps(event["payload"], ensure_ascii=False),
            ),
        )
        conn.execute(
            """INSERT INTO memories_fts(id, content, kind, agent_id, source, tags)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (
                memory["id"], memory["content"], memory["kind"],
                memory["agent_id"], memory.get("source") or "",
                " ".join(memory["tags"]),
            ),
        )
    sync_jsonl()


def get_memory(memory_id: str) -> dict[str, Any] | None:
    with connect() as conn:
        row = conn.execute("SELECT * FROM memories WHERE id = ?", (memory_id,)).fetchone()
    return row_to_memory(row) if row else None


def search_memories(query: str, limit: int = 10) -> list[dict[str, Any]]:
    with connect() as conn:
        if query.strip():
            try:
                rows = conn.execute(
                    """SELECT m.* FROM memories_fts f
                       JOIN memories m ON m.id = f.id
                       WHERE memories_fts MATCH ?
                       ORDER BY rank LIMIT ?""",
                    (query, limit),
                ).fetchall()
            except sqlite3.OperationalError:
                # Treat malformed FTS syntax as a literal phrase.
                safe_query = '"' + query.replace('"', '""') + '"'
                rows = conn.execute(
                    """SELECT m.* FROM memories_fts f
                       JOIN memories m ON m.id = f.id
                       WHERE memories_fts MATCH ?
                       ORDER BY rank LIMIT ?""",
                    (safe_query, limit),
                ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM memories ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
    return [row_to_memory(row) for row in rows]


def list_events(limit: int = 50) -> list[dict[str, Any]]:
    """Newest events first, for the Mnemosyne Chronicle."""
    with connect() as conn:
        rows = conn.execute(
            "SELECT sequence, event_id, event_type, occurred_at, actor, "
            "payload_json FROM events ORDER BY sequence DESC LIMIT ?",
            (limit,),
        ).fetchall()
    return [
        {
            "sequence": r["sequence"],
            "event_id": r["event_id"],
            "event_type": r["event_type"],
            "occurred_at": r["occurred_at"],
            "actor": r["actor"],
            "payload": json.loads(r["payload_json"]),
        }
        for r in rows
    ]


def stats() -> dict[str, Any]:
    with connect() as conn:
        memories = conn.execute("SELECT COUNT(*) FROM memories").fetchone()[0]
        events = conn.execute("SELECT COUNT(*) FROM events").fetchone()[0]
        agents = conn.execute(
            "SELECT COUNT(DISTINCT agent_id) FROM memories"
        ).fetchone()[0]
        kinds = {
            r["kind"]: r["n"]
            for r in conn.execute(
                "SELECT kind, COUNT(*) AS n FROM memories GROUP BY kind"
            )
        }
        latest = conn.execute(
            "SELECT MAX(created_at) FROM memories"
        ).fetchone()[0]
    return {
        "memories": memories,
        "events": events,
        "agents": agents,
        "kinds": kinds,
        "latest_memory_at": latest,
        "db_bytes": DB_PATH.stat().st_size if DB_PATH.exists() else 0,
        "events_jsonl_bytes": (
            EVENTS_PATH.stat().st_size if EVENTS_PATH.exists() else 0
        ),
    }


def export_all() -> dict[str, Any]:
    with connect() as conn:
        memories = conn.execute(
            "SELECT * FROM memories ORDER BY created_at"
        ).fetchall()
        events = conn.execute(
            "SELECT event_id, event_type, occurred_at, actor, payload_json "
            "FROM events ORDER BY sequence"
        ).fetchall()
    return {
        "format": "continuity-kernel-export",
        "version": "0.1.0",
        "memories": [row_to_memory(r) for r in memories],
        "events": [
            {
                "event_id": r["event_id"],
                "event_type": r["event_type"],
                "occurred_at": r["occurred_at"],
                "actor": r["actor"],
                "payload": json.loads(r["payload_json"]),
            }
            for r in events
        ],
    }


def row_to_memory(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "content": row["content"],
        "kind": row["kind"],
        "agent_id": row["agent_id"],
        "source": row["source"],
        "tags": json.loads(row["tags_json"]),
        "created_at": row["created_at"],
    }
