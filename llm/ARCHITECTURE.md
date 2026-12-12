# Gaia LLM Workbench — Architecture

## Purpose

A local-first model and agent gateway for Gaia. It gives Gaia one honest inventory of installed runtimes, models, and tool surfaces, then provides a controlled route to local inference. The OptiPlex is the first execution node.

This is infrastructure, not another persona and not a replacement for Hermes.

## Existing systems to preserve

- **Hermes** remains Gaia's internal routing concept and existing implementation.
- **The existing Pipeline** remains the established content-flow implementation.
- **Gaia's static APIs and pages** remain usable as they are.
- **The LLM gateway** is a thin local service that exposes model discovery and inference. It should integrate with these systems through explicit adapters rather than reimplement them.

## Current topology

```text
Gaia pages / local clients
          |
          v
  LLM Workbench UI
          |
          v
  Local Python gateway  (127.0.0.1:8788)
          |
          +---- /api/health
          +---- /api/models
          +---- /api/chat
          |
          v
  Ollama API (127.0.0.1:11434)
          |
          +---- local chat / coding models
          +---- local embedding model
```

The first milestone exposes inference only. It does not expose a shell, filesystem mutation, arbitrary URL fetch, or unrestricted tool calling.

## Boundaries

- The gateway binds to loopback only. Do not expose it to a LAN, public interface, or Tailscale until authentication, authorization, and transport are designed and tested.
- Model names are checked against Ollama's current installed-model list before chat requests.
- Request size, message count, message size, and allowed message roles are bounded.
- The browser cannot invoke arbitrary shell commands through this service.
- Tool execution is deny-by-default. Each future tool needs a declared schema, permission tier, audit record, and approval behavior.
- ChatGPT-side connectors (GitHub, Supabase, Firecrawl, TinyFish, Remote Desktop Commander, vidIQ, Automations) are not automatically callable from local Ollama agents. They need an explicit MCP or service bridge; the inventory labels them accordingly.

## Planned layers

1. **Discovery** — installed models, model metadata/capabilities, runtime binaries, service health.
2. **Gateway** — stable local API independent of the model provider.
3. **Routing** — advisory model selection based on task and measured performance; never hard-code evolutionary job identities.
4. **Context and memory** — adapters to Gaia's existing archives and retrieval indexes, with provenance and source boundaries.
5. **Tools / MCP** — explicit allowlists, validated schemas, least privilege, logging, and human approval for external side effects.
6. **Agent sessions** — isolated workspaces, independent contexts, resource budgets, cancellation, and resumable state.
7. **Evaluation** — reproducible trials, blind scoring, lineage, and behavioral diversity for the Phoenician Evolution Engine.

## Relationship to Phoenician Evolution Engine

The Evolution Engine should be a client of this gateway, not fused into it. It supplies genome-conditioned instructions and task/environment definitions; the gateway supplies model inference and, later, approved tools. Genomes do not receive fixed occupational labels. Behavioral specializations are observed from outcomes and can only be described after they emerge.

## Next implementation sequence

- Finish model/runtime discovery and local chat (current milestone).
- Add configuration validation and structured request logging with redaction.
- Add a model adapter interface and benchmark harness.
- Add read-only Gaia archive retrieval with citations/provenance.
- Add tool registry and MCP bridge behind explicit permissions.
- Add isolated agent sessions and resource-aware concurrency.
- Integrate the evolutionary population, selection, mutation, crossover, and experiment ledger.
- Consider private remote access only after authentication and authorization are implemented.
