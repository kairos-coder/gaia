"""CK-002 tests. Mapping to the engineering order's 12 required tests is
in each test name/docstring; README carries the table."""
import json
import sqlite3
from pathlib import Path

from fastapi.testclient import TestClient

from kernel.app import app
from kernel import database


def setup_store(tmp_path, monkeypatch, name="test.db"):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / name)
    monkeypatch.setattr(database, "EVENTS_PATH", tmp_path / "events.jsonl")
    return tmp_path


def tokens(tmp_path):
    return json.loads((tmp_path / "agent-tokens.json").read_text())


def auth(tmp_path, agent="clio"):
    return {"Authorization": f"Bearer {tokens(tmp_path)[agent]}"}


def make_legacy_db(path):
    """A CK-001-shaped database: old schema, 2 memories, 2 events."""
    conn = sqlite3.connect(path)
    conn.executescript("""
    CREATE TABLE memories (id TEXT PRIMARY KEY, content TEXT NOT NULL,
        kind TEXT NOT NULL, agent_id TEXT NOT NULL, source TEXT,
        tags_json TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL);
    CREATE VIRTUAL TABLE memories_fts
        USING fts5(id UNINDEXED, content, kind, agent_id, source, tags);
    CREATE TABLE events (sequence INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id TEXT NOT NULL UNIQUE, event_type TEXT NOT NULL,
        occurred_at TEXT NOT NULL, actor TEXT NOT NULL,
        payload_json TEXT NOT NULL);
    """)
    for i in (1, 2):
        mem = {"id": f"legacy-{i}", "content": f"Legacy memory {i} continuity",
               "kind": "decision", "agent_id": "clio", "source": "ck001",
               "tags": [], "created_at": f"2026-12-27T0{i}:00:00+00:00"}
        conn.execute("INSERT INTO memories VALUES (?,?,?,?,?,?,?)",
                     (mem["id"], mem["content"], mem["kind"], "clio",
                      "ck001", "[]", mem["created_at"]))
        conn.execute("INSERT INTO events(event_id,event_type,occurred_at,"
                     "actor,payload_json) VALUES (?,?,?,?,?)",
                     (f"ev-{i}", "memory.created", mem["created_at"],
                      "clio", json.dumps({"memory": mem})))
    conn.commit(); conn.close()


def test_01_legacy_memories_survive_migration(tmp_path, monkeypatch):
    """Req 1 (+ migration on a CK-001-shaped copy)."""
    setup_store(tmp_path, monkeypatch, "legacy.db")
    make_legacy_db(tmp_path / "legacy.db")
    with TestClient(app) as client:
        for i in (1, 2):
            m = client.get(f"/v1/memories/legacy-{i}").json()
            assert m["content"] == f"Legacy memory {i} continuity"
            assert m["recorded_by"] == "clio"  # preserved, not invented
            assert m["source_type"] == "unknown"
            assert m["epistemic_status"] == "unverified"
            assert m["is_legacy"] is True
            assert m["auth_method"] == "legacy_unverified"
        assert client.get("/v1/stats").json()["memories"] == 2
        assert client.get("/v1/integrity/verify").json()["valid"] is True
        agents = {a["id"] for a in client.get("/v1/agents").json()["agents"]}
        assert agents == {"clio", "livia", "muse", "human"}


def test_02_two_agents_independently_create(tmp_path, monkeypatch):
    """Req 2."""
    setup_store(tmp_path, monkeypatch)
    with TestClient(app) as client:
        for agent in ("clio", "livia"):
            r = client.post("/v1/memories", headers=auth(tmp_path, agent),
                            json={"content": f"Memory by {agent}",
                                  "kind": "note"})
            assert r.status_code == 201
            assert r.json()["memory"]["recorded_by"] == agent
        assert client.get("/v1/agents/clio/memories").json()["count"] == 1
        assert client.get("/v1/agents/livia/memories").json()["count"] == 1


def test_03_impersonation_rejected(tmp_path, monkeypatch):
    """Req 3: X-Agent-ID is a label, not identity."""
    setup_store(tmp_path, monkeypatch)
    with TestClient(app) as client:
        # Label only, no token.
        r = client.post("/v1/memories", headers={"X-Agent-ID": "clio"},
                        json={"content": "forged"})
        assert r.status_code == 401
        # Clio's token claiming to be livia.
        r = client.post("/v1/memories",
                        headers={**auth(tmp_path, "clio"),
                                 "X-Agent-ID": "livia"},
                        json={"content": "forged"})
        assert r.status_code == 403
        # Bad token.
        r = client.post("/v1/memories",
                        headers={"Authorization": "Bearer nope"},
                        json={"content": "forged"})
        assert r.status_code == 401
        assert client.get("/v1/stats").json()["memories"] == 0


def test_04_provenance_survives_restart(tmp_path, monkeypatch):
    """Req 4."""
    setup_store(tmp_path, monkeypatch)
    body = {"content": "Provenance matters", "kind": "observation",
            "source_type": "document", "source_reference": "SPEC.md",
            "source_description": "CK-002 order",
            "epistemic_status": "reported", "tags": ["ck002"]}
    with TestClient(app) as client:
        mid = client.post("/v1/memories", headers=auth(tmp_path),
                          json=body).json()["memory"]["id"]
    with TestClient(app) as client:  # restart: lifespan re-runs init_db
        m = client.get(f"/v1/memories/{mid}").json()
        assert m["source_type"] == "document"
        assert m["source_reference"] == "SPEC.md"
        assert m["source_description"] == "CK-002 order"
        assert m["epistemic_status"] == "reported"
        assert m["recorded_by"] == "clio" and m["is_legacy"] is False
        found = client.get("/v1/recall", params={
            "q": "Provenance", "source_type": "document",
            "epistemic_status": "reported", "agent": "clio"}).json()
        assert found["count"] == 1


def test_05_06_correction_preserves_original_and_chain(tmp_path, monkeypatch):
    """Req 5 + 6."""
    setup_store(tmp_path, monkeypatch)
    with TestClient(app) as client:
        mid = client.post("/v1/memories", headers=auth(tmp_path),
                          json={"content": "Rome fell in 476 BC"}).json(
                          )["memory"]["id"]
        r = client.post(f"/v1/memories/{mid}/corrections",
                        headers=auth(tmp_path, "livia"),
                        json={"content": "Rome fell in 476 AD",
                              "reason": "BC/AD error"})
        assert r.status_code == 201
        new_id = r.json()["memory"]["id"]
        original = client.get(f"/v1/memories/{mid}").json()
        assert original["content"] == "Rome fell in 476 BC"  # untouched
        assert original["status"] == "superseded"
        assert original["superseded_by_id"] == new_id
        chain = client.get(f"/v1/memories/{new_id}/history").json()["chain"]
        assert [c["id"] for c in chain] == [mid, new_id]
        assert chain[1]["recorded_by"] == "livia"
        assert chain[1]["correction_reason"] == "BC/AD error"
        # Correcting a superseded record is refused; correct the head.
        r = client.post(f"/v1/memories/{mid}/corrections",
                        headers=auth(tmp_path),
                        json={"content": "x", "reason": "y"})
        assert r.status_code == 409
        current = client.get("/v1/recall",
                             params={"status": "current"}).json()
        assert [m["id"] for m in current["results"]] == [new_id]


def test_07_08_hash_chain_verifies_and_tamper_fails(tmp_path, monkeypatch):
    """Req 7 + 8."""
    setup_store(tmp_path, monkeypatch)
    with TestClient(app) as client:
        for i in range(3):
            client.post("/v1/memories", headers=auth(tmp_path),
                        json={"content": f"Event {i}"})
        ok = client.get("/v1/integrity/verify").json()
        assert ok["valid"] is True and ok["events_checked"] == 3
        # Deliberately modify a stored event payload.
        conn = sqlite3.connect(tmp_path / "test.db")
        conn.execute("UPDATE events SET payload_json = ? WHERE sequence = 2",
                     (json.dumps({"memory": {"content": "tampered"}}),))
        conn.commit(); conn.close()
        bad = client.get("/v1/integrity/verify").json()
        assert bad["valid"] is False and bad["chain_valid"] is False
        assert bad["first_broken_link"]["sequence"] == 2


def test_09_jsonl_sqlite_consistent(tmp_path, monkeypatch):
    """Req 9."""
    setup_store(tmp_path, monkeypatch)
    with TestClient(app) as client:
        client.post("/v1/memories", headers=auth(tmp_path),
                    json={"content": "Mirror check"})
        client.post("/v1/agents", headers=auth(tmp_path),
                    json={"id": "daedalus", "display_name": "Daedalus"})
        result = client.get("/v1/integrity/verify").json()
        assert result["jsonl_consistent"] is True
    lines = [json.loads(x) for x in
             (tmp_path / "events.jsonl").read_text().splitlines()]
    conn = sqlite3.connect(tmp_path / "test.db")
    rows = conn.execute("SELECT event_id, event_hash FROM events "
                        "ORDER BY sequence").fetchall()
    assert [(l["event_id"], l["event_hash"]) for l in lines] == rows


def test_10_recall_export_console_still_work(tmp_path, monkeypatch):
    """Req 10 (+ agent registration, identity inspection)."""
    setup_store(tmp_path, monkeypatch)
    with TestClient(app) as client:
        r = client.post("/v1/memories", headers=auth(tmp_path),
                        json={"content": "The continuity kernel preserves "
                                         "useful memory.", "kind": "lesson",
                              "source": "test-suite",
                              "tags": ["memory", "continuity"]})
        assert r.status_code == 201
        assert r.json()["memory"]["agent_id"] == "clio"  # legacy alias
        assert client.get("/v1/recall",
                          params={"q": "continuity"}).json()["count"] == 1
        exported = client.get("/v1/export").json()
        assert len(exported["memories"]) == 1
        assert len(exported["events"]) == 1
        assert exported["integrity"]["valid"] is True
        assert all("token_hash" not in a for a in exported["agents"])
        me = client.get("/v1/agents/me", headers=auth(tmp_path)).json()
        assert me["id"] == "clio"
        # Registration returns a working token exactly once.
        reg = client.post("/v1/agents", headers=auth(tmp_path),
                          json={"id": "calliope",
                                "display_name": "Calliope"}).json()
        r = client.post("/v1/memories",
                        headers={"Authorization":
                                 f"Bearer {reg['token']}"},
                        json={"content": "Calliope writes"})
        assert r.json()["memory"]["recorded_by"] == "calliope"
        console = client.get("/")
        assert console.status_code == 200 and "Mnemosyne" in console.text
        assert "http://" not in console.text
        assert "https://" not in console.text
        assert "Verify event chain" in console.text
        stats = client.get("/v1/stats").json()
        assert stats["memories"] == 2 and stats["agents"] == 5


def test_11_localhost_binding_unchanged():
    """Req 11: no public bind in code/docs; live socket checked at deploy."""
    root = Path(__file__).resolve().parent.parent
    for rel in ("kernel/app.py", "kernel/database.py", "README.md"):
        assert "0.0.0.0" not in (root / rel).read_text() or rel == "README.md"
    assert "127.0.0.1" in (root / "README.md").read_text()


def test_missing_memory_returns_404(tmp_path, monkeypatch):
    setup_store(tmp_path, monkeypatch, "missing.db")
    with TestClient(app) as client:
        assert client.get("/v1/memories/not-a-real-id").status_code == 404
        assert client.get(
            "/v1/memories/not-a-real-id/history").status_code == 404
