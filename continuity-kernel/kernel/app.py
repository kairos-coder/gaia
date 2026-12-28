
from __future__ import annotations

from contextlib import asynccontextmanager
from datetime import datetime, timezone
from uuid import uuid4

from pathlib import Path

from fastapi import FastAPI, Header, HTTPException, Query
from fastapi.responses import HTMLResponse, JSONResponse
from pydantic import BaseModel, Field

from .database import (
    add_memory_and_event, export_all, get_memory, init_db, list_events,
    search_memories, stats,
)

VERSION = "0.2.0"
CONSOLE_PATH = Path(__file__).resolve().parent / "console.html"
@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="Continuity Kernel",
    version=VERSION,
    description="Local-first, model-independent memory service for AI agents.",
    lifespan=lifespan,
)


class MemoryInput(BaseModel):
    content: str = Field(min_length=1, max_length=100_000)
    kind: str = Field(default="observation", min_length=1, max_length=40)
    source: str | None = Field(default=None, max_length=2_000)
    tags: list[str] = Field(default_factory=list, max_length=40)


def now_utc() -> str:
    return datetime.now(timezone.utc).isoformat()


@app.get("/health")
def health():
    return {"status": "ok", "service": "continuity-kernel", "version": VERSION}


@app.post("/v1/memories", status_code=201)
def create_memory(
    body: MemoryInput,
    x_agent_id: str = Header(default="anonymous", alias="X-Agent-ID"),
):
    agent_id = x_agent_id.strip()[:120] or "anonymous"
    created_at = now_utc()
    memory = {
        "id": str(uuid4()),
        "content": body.content,
        "kind": body.kind,
        "agent_id": agent_id,
        "source": body.source,
        "tags": body.tags,
        "created_at": created_at,
    }
    event = {
        "event_id": str(uuid4()),
        "event_type": "memory.created",
        "occurred_at": created_at,
        "actor": agent_id,
        "payload": {"memory": memory},
    }
    try:
        add_memory_and_event(memory, event)
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Could not persist memory") from exc
    return {"memory": memory, "event_id": event["event_id"]}


@app.get("/v1/memories/{memory_id}")
def read_memory(memory_id: str):
    memory = get_memory(memory_id)
    if memory is None:
        raise HTTPException(status_code=404, detail="Memory not found")
    return memory


@app.get("/v1/recall")
def recall(
    q: str = Query(default="", max_length=500),
    limit: int = Query(default=10, ge=1, le=100),
):
    results = search_memories(q, limit)
    return {"query": q, "count": len(results), "results": results}


@app.get("/v1/events")
def events(limit: int = Query(default=50, ge=1, le=500)):
    results = list_events(limit)
    return {"count": len(results), "events": results}


@app.get("/v1/stats")
def kernel_stats():
    return {"service": "continuity-kernel", "version": VERSION, **stats()}


@app.get("/v1/export")
def export():
    return JSONResponse(
        export_all(),
        headers={
            "Content-Disposition": "attachment; filename=continuity-export.json"
        },
    )


@app.get("/", response_class=HTMLResponse)
def root():
    """Mnemosyne console, served by the kernel itself (offline, same origin)."""
    return HTMLResponse(
        CONSOLE_PATH.read_text(encoding="utf-8"),
        headers={"Cache-Control": "no-store"},
    )
