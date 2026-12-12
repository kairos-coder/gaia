# Gaia LLM Workbench

A local-first model and runtime workbench for Gaia. First milestone: live Ollama discovery and a test chat interface on the OptiPlex. Python standard library only.

## Start

On `kairos-coder`:

```bash
cd /home/matthew/repos/gaia
python3 llm/gateway.py
```

Open on the OptiPlex itself:

```text
http://127.0.0.1:8788/
```

Stop with Ctrl+C. The gateway binds to loopback only.

## API

- `GET /api/health` — gateway, Ollama service, and runtime binary discovery.
- `GET /api/models` — live model list from Ollama.
- `POST /api/chat` — non-streaming local chat. Body: `{"model":"qwen2.5-coder:7b","messages":[{"role":"user","content":"Hello"}]}`.

The chat endpoint only accepts models currently installed in Ollama and system/user/assistant messages. It does not expose shell execution or arbitrary tools.

## Configuration

- `models.json` — descriptive model roster and advisory routing hints.
- `tools.json` — separates OptiPlex-local capabilities from ChatGPT-side connectors. A connected ChatGPT connector is not automatically available to local agents.

Live availability always comes from the running Ollama API, not from the static roster.

## Current limitations

- Localhost only; no LAN or Tailscale access.
- Ollama is the only live model provider adapter.
- No shell, filesystem, MCP, external connector, or agent-session execution.
- No automatic model downloads or dependency installation.

See [ARCHITECTURE.md](ARCHITECTURE.md) for boundaries and the build sequence.
