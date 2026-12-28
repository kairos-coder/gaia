from __future__ import annotations

import re
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal
from uuid import uuid4

from fastapi import FastAPI, Header, HTTPException, Query
from fastapi.responses import HTMLResponse, JSONResponse
from pydantic import BaseModel, Field

from . import database
from .database import (
    add_correction, add_memory_and_event, export_all, get_agent,
    get_memory, init_db, list_agents, list_events, memory_history,
    now_utc, register_agent, search_memories, stats, verify_integrity,
)

VERSION = "0.3.0"  # CK-002: identity, provenance, integrity
CONSOLE_PATH = Path(__file__).resolve().parent / "console.html"
AGENT_ID_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{1,63}$")

SourceType = Literal[
    "conversation", "document", "webpage", "direct_observation",
    "human_statement", "agent_inference", "imported_record", "unknown",
]
EpistemicStatus = Literal[
    "unverified", "reported", "observed", "corroborated", "disputed",
    "verified",
]


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="Continuity Kernel",
    version=VERSION,
    description=(
        "Local-first, model-independent memory service for AI agents. "
        "CK-002: authenticated agent identity, structured provenance, "
        "append-only corrections, hash-chained event history. Recording "
        "a claim does not verify its truth."
    ),
    lifespan=lifespan,
)


class MemoryInput(BaseModel):
    content: str = Field(min_length=1, max_length=100_000)
    kind: str = Field(default="observation", min_length=1, max_length=40)
    # Legacy alias for source_reference.
    source: str | None = Field(default=None, max_length=2_000)
    source_type: SourceType = "unknown"
    source_reference: str | None = Field(default=None, max_length=2_000)
    source_description: str | None = Field(default=None, max_length=2_000)
    epistemic_status: EpistemicStatus = "unverified"
    tags: list[str] = Field(default_factory=list, max_length=40)


class CorrectionInput(BaseModel):
    content: str = Field(min_length=1, max_length=100_000)
    reason: str = Field(min_length=1, max_length=2_000)
    kind: str | None = Field(default=None, max_length=40)
    source_type: SourceType | None = None
    source_reference: str | None = Field(default=None, max_length=2_000)
    source_description: str | None = Field(default=None, max_length=2_000)
    epistemic_status: EpistemicStatus | None = None
    tags: list[str] | None = Field(default=None, max_length=40)


class AgentInput(BaseModel):
    id: str = Field(min_length=2, max_length=64)
    display_name: str = Field(min_length=1, max_length=120)


def require_agent(authorization: str | None,
                  x_agent_token: str | None,
                  x_agent_id: str | None) -> dict:
    """Authenticated identity comes from the bearer token only.

    X-Agent-ID is a caller-supplied label, never proof: if present it
    must match the token's agent, otherwise the write is rejected as an
    impersonation attempt.
    """
    token = x_agent_token
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    agent = database.authenticate(token)
    if agent is None:
        raise HTTPException(
            status_code=401,
            detail="Valid agent token required "
                   "(Authorization: Bearer <token>). X-Agent-ID alone "
                   "is not identity.")
    if x_agent_id and x_agent_id.strip() != agent["id"]:
        raise HTTPException(
            status_code=403,
            detail=f"Impersonation rejected: token belongs to "
                   f"'{agent['id']}', not '{x_agent_id.strip()}'.")
    return agent


def _memory_record(body: MemoryInput, agent_id: str) -> dict:
    return {
        "id": str(uuid4()),
        "content": body.content,
        "kind": body.kind,
        "recorded_by": agent_id,
        "recorded_at": now_utc(),
        "source_type": body.source_type,
        "source_reference": body.source_reference or body.source,
        "source_description": body.source_description,
        "epistemic_status": body.epistemic_status,
        "tags": body.tags,
        "supersedes_id": None,
        "correction_reason": None,
        "auth_method": "token",
    }


def _public_memory(m: dict) -> dict:
    return {**m, "agent_id": m["recorded_by"],
            "source": m.get("source_reference"),
            "created_at": m["recorded_at"], "is_legacy": False,
            "superseded_by_id": None, "status": "current"}


@app.get("/health")
def health():
    return {"status": "ok", "service": "continuity-kernel",
            "version": VERSION}


# --- Identity -----------------------------------------------------------

@app.get("/v1/agents")
def agents():
    return {"count": len(list_agents()), "agents": list_agents()}


@app.get("/v1/agents/me")
def agents_me(authorization: str | None = Header(default=None),
              x_agent_token: str | None = Header(default=None,
                                                 alias="X-Agent-Token"),
              x_agent_id: str | None = Header(default=None,
                                              alias="X-Agent-ID")):
    return require_agent(authorization, x_agent_token, x_agent_id)


@app.post("/v1/agents", status_code=201)
def create_agent(body: AgentInput,
                 authorization: str | None = Header(default=None),
                 x_agent_token: str | None = Header(
                     default=None, alias="X-Agent-Token"),
                 x_agent_id: str | None = Header(default=None,
                                                 alias="X-Agent-ID")):
    """Register a new agent. Requires an existing agent's token; the new
    token is returned exactly once and only its hash is stored."""
    creator = require_agent(authorization, x_agent_token, x_agent_id)
    if not AGENT_ID_RE.match(body.id):
        raise HTTPException(status_code=422,
                            detail="id must match ^[a-z0-9][a-z0-9_-]{1,63}$")
    try:
        token = register_agent(body.id, body.display_name, creator["id"])
    except ValueError:
        raise HTTPException(status_code=409, detail="Agent already exists")
    return {"agent": get_agent(body.id), "token": token,
            "note": "Store this token now; it is not recoverable."}


@app.get("/v1/agents/{agent_id}")
def read_agent(agent_id: str):
    agent = get_agent(agent_id)
    if agent is None:
        raise HTTPException(status_code=404, detail="Agent not found")
    return agent


@app.get("/v1/agents/{agent_id}/memories")
def agent_memories(agent_id: str,
                   limit: int = Query(default=50, ge=1, le=200),
                   status: Literal["all", "current", "superseded"] = "all"):
    if get_agent(agent_id) is None:
        # Legacy recorded_by labels may predate registration.
        results = search_memories("", limit, agent=agent_id, status=status)
        if not results:
            raise HTTPException(status_code=404, detail="Agent not found")
    else:
        results = search_memories("", limit, agent=agent_id, status=status)
    return {"agent_id": agent_id, "count": len(results),
            "results": results}


# --- Memories -----------------------------------------------------------

@app.post("/v1/memories", status_code=201)
def create_memory(body: MemoryInput,
                  authorization: str | None = Header(default=None),
                  x_agent_token: str | None = Header(
                      default=None, alias="X-Agent-Token"),
                  x_agent_id: str | None = Header(default=None,
                                                  alias="X-Agent-ID")):
    agent = require_agent(authorization, x_agent_token, x_agent_id)
    memory = _memory_record(body, agent["id"])
    event = {
        "event_id": str(uuid4()), "event_type": "memory.created",
        "occurred_at": memory["recorded_at"], "actor": agent["id"],
        "payload": {"memory": _public_memory(memory)},
    }
    try:
        add_memory_and_event(memory, event)
    except Exception as exc:
        raise HTTPException(status_code=500,
                            detail="Could not persist memory") from exc
    return {"memory": _public_memory(memory), "event_id": event["event_id"],
            "event_hash": event["event_hash"]}


@app.get("/v1/memories/{memory_id}")
def read_memory(memory_id: str):
    memory = get_memory(memory_id)
    if memory is None:
        raise HTTPException(status_code=404, detail="Memory not found")
    return memory


@app.post("/v1/memories/{memory_id}/corrections", status_code=201)
@app.post("/v1/memories/{memory_id}/supersede", status_code=201)
def correct_memory(memory_id: str, body: CorrectionInput,
                   authorization: str | None = Header(default=None),
                   x_agent_token: str | None = Header(
                       default=None, alias="X-Agent-Token"),
                   x_agent_id: str | None = Header(default=None,
                                                   alias="X-Agent-ID")):
    """Append-only correction: creates a new record superseding the
    target. The original remains retrievable, marked superseded."""
    agent = require_agent(authorization, x_agent_token, x_agent_id)
    original = get_memory(memory_id)
    if original is None:
        raise HTTPException(status_code=404, detail="Memory not found")
    memory = {
        "id": str(uuid4()), "content": body.content,
        "kind": body.kind or original["kind"],
        "recorded_by": agent["id"], "recorded_at": now_utc(),
        "source_type": body.source_type or original["source_type"],
        "source_reference": (body.source_reference
                             if body.source_reference is not None
                             else original["source_reference"]),
        "source_description": body.source_description,
        "epistemic_status": (body.epistemic_status
                             or original["epistemic_status"]),
        "tags": body.tags if body.tags is not None else original["tags"],
        "supersedes_id": memory_id,
        "correction_reason": body.reason,
        "auth_method": "token",
    }
    event = {
        "event_id": str(uuid4()), "event_type": "memory.corrected",
        "occurred_at": memory["recorded_at"], "actor": agent["id"],
        "payload": {"memory": _public_memory(memory),
                    "supersedes_id": memory_id, "reason": body.reason},
    }
    try:
        add_correction(memory, event)
    except ValueError as exc:
        msg = str(exc)
        if msg.startswith("already_superseded:"):
            raise HTTPException(
                status_code=409,
                detail=f"Already superseded by {msg.split(':', 1)[1]}; "
                       "correct the current head instead.")
        raise HTTPException(status_code=404, detail="Memory not found")
    return {"memory": _public_memory(memory),
            "supersedes_id": memory_id,
            "event_id": event["event_id"],
            "event_hash": event["event_hash"]}


@app.get("/v1/memories/{memory_id}/history")
def read_history(memory_id: str):
    chain = memory_history(memory_id)
    if chain is None:
        raise HTTPException(status_code=404, detail="Memory not found")
    return {"memory_id": memory_id, "count": len(chain), "chain": chain}


@app.get("/v1/recall")
def recall(q: str = Query(default="", max_length=500),
           limit: int = Query(default=10, ge=1, le=100),
           agent: str | None = None,
           source_type: SourceType | None = None,
           epistemic_status: EpistemicStatus | None = None,
           kind: str | None = None,
           status: Literal["all", "current", "superseded"] = "all"):
    results = search_memories(
        q, limit, agent=agent, source_type=source_type,
        epistemic_status=epistemic_status, kind=kind, status=status)
    return {"query": q, "count": len(results), "results": results}


@app.get("/v1/events")
def events(limit: int = Query(default=50, ge=1, le=500)):
    results = list_events(limit)
    return {"count": len(results), "events": results}


@app.get("/v1/integrity/verify")
def integrity():
    return verify_integrity()


@app.get("/v1/stats")
def kernel_stats():
    return {"service": "continuity-kernel", "version": VERSION, **stats()}


@app.get("/v1/export")
def export():
    return JSONResponse(
        export_all(),
        headers={"Content-Disposition":
                 "attachment; filename=continuity-export.json"})


@app.get("/", response_class=HTMLResponse)
def root():
    """Mnemosyne console, served by the kernel itself (offline)."""
    return HTMLResponse(
        CONSOLE_PATH.read_text(encoding="utf-8"),
        headers={"Cache-Control": "no-store"})
