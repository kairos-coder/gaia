
import json
from fastapi.testclient import TestClient

from kernel.app import app
from kernel import database


def test_store_recall_and_export(tmp_path, monkeypatch):
    db = tmp_path / "test.db"
    events = tmp_path / "events.jsonl"
    monkeypatch.setattr(database, "DB_PATH", db)
    monkeypatch.setattr(database, "EVENTS_PATH", events)

    with TestClient(app) as client:
        response = client.post(
            "/v1/memories",
            headers={"X-Agent-ID": "clio"},
            json={
                "content": "The continuity kernel preserves useful memory.",
                "kind": "lesson",
                "source": "test-suite",
                "tags": ["memory", "continuity"],
            },
        )
        assert response.status_code == 201
        memory = response.json()["memory"]
        assert memory["agent_id"] == "clio"

        found = client.get("/v1/recall", params={"q": "continuity"})
        assert found.status_code == 200
        assert found.json()["count"] == 1
        assert found.json()["results"][0]["id"] == memory["id"]

        fetched = client.get(f"/v1/memories/{memory['id']}")
        assert fetched.status_code == 200

        exported = client.get("/v1/export").json()
        assert len(exported["memories"]) == 1
        assert len(exported["events"]) == 1

    lines = events.read_text(encoding="utf-8").splitlines()
    assert len(lines) == 1
    assert json.loads(lines[0])["event_type"] == "memory.created"


def test_mnemosyne_console_events_and_stats(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "console.db")
    monkeypatch.setattr(database, "EVENTS_PATH", tmp_path / "events.jsonl")
    with TestClient(app) as client:
        client.post(
            "/v1/memories",
            headers={"X-Agent-ID": "clio"},
            json={"content": "Mnemosyne opens the ledger.", "kind": "note"},
        )
        console = client.get("/")
        assert console.status_code == 200
        assert "text/html" in console.headers["content-type"]
        assert "Mnemosyne" in console.text
        # Offline console: no external assets to fetch.
        assert "http://" not in console.text
        assert "https://" not in console.text

        events = client.get("/v1/events").json()
        assert events["count"] == 1
        assert events["events"][0]["event_type"] == "memory.created"
        assert events["events"][0]["sequence"] == 1

        stats = client.get("/v1/stats").json()
        assert stats["memories"] == 1
        assert stats["events"] == 1
        assert stats["agents"] == 1


def test_missing_memory_returns_404(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "missing.db")
    monkeypatch.setattr(database, "EVENTS_PATH", tmp_path / "events.jsonl")
    with TestClient(app) as client:
        response = client.get("/v1/memories/not-a-real-id")
        assert response.status_code == 404
