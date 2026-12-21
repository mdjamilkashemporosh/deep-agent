# Architecture

DeepAgent is a two-service monorepo: a Next.js console (`frontend/`) and an Express + LangChain deep
agent API (`backend/`). The defining constraint is **context isolation** — raw web pages are read only
inside one isolated researcher sub-agent per competitor, and only small, bounded profiles reach the
orchestrator.

## Contents

- [System context](#system-context)
- [Context isolation](#context-isolation)
- [Request lifecycle](#request-lifecycle)
- [Job lifecycle and resumability](#job-lifecycle-and-resumability)
- [Component responsibilities](#component-responsibilities)
- [Execution pipeline](#execution-pipeline)
- [Data contracts](#data-contracts)
- [Persistence](#persistence)
- [Streaming and events](#streaming-and-events)
- [Security model](#security-model)
- [Failure modes and recovery](#failure-modes-and-recovery)
- [Scaling and limitations](#scaling-and-limitations)
- [Design decisions](#design-decisions)
- [Extending the system](#extending-the-system)

## System context

```mermaid
flowchart LR
    subgraph Browser["Browser"]
        UI["DeepAgent Console UI"]
    end

    subgraph FE["frontend - Next.js 16"]
        Page["App Router page + client console"]
        Proxy["Route handlers under /api/*<br/>server-side proxy"]
    end

    subgraph BE["backend - Express 5"]
        API["REST API + SSE"]
        Service["AnalysisService<br/>jobs, concurrency, resume"]
        Hub["EventHub<br/>in-process pub/sub + replay"]
        Store["JobStore<br/>job metadata in Redis"]
        Runner["runAnalysis<br/>single shared run path"]
    end

    subgraph Agent["DeepAgent graph"]
        Orch["Orchestrator<br/>write_todos + task"]
        R1["researcher-notion"]
        R2["researcher-coda"]
        R3["researcher-slite"]
    end

    Redis[("Redis 8<br/>checkpoints + jobs")]
    DeepSeek["DeepSeek API"]
    Tavily["Tavily API"]

    UI --> Page
    Page --> Proxy
    Proxy -->|"x-api-key attached server-side"| API
    API --> Service
    Service --> Store
    Service --> Runner
    Runner --> Orch
    Orch -->|"task, isolated context"| R1
    Orch -->|"task, isolated context"| R2
    Orch -->|"task, isolated context"| R3
    R1 -->|"web_search / read_pages"| Tavily
    R2 -->|"web_search / read_pages"| Tavily
    R3 -->|"web_search / read_pages"| Tavily
    Orch --> DeepSeek
    R1 --> DeepSeek
    R2 --> DeepSeek
    R3 --> DeepSeek
    Runner <-->|"thread checkpoints"| Redis
    Store <--> Redis
    Service -->|"publish progress"| Hub
    Hub -->|"SSE replay + live"| API
```

**Key boundaries**

- The browser never talks to the backend directly and never receives the backend API key. Next.js route
  handlers forward requests and stream SSE bodies through.
- The orchestrator has no research tools. It can only plan (`write_todos`), delegate (`task`
  ), and reason
  over returned profiles.
- Each researcher has its own LangChain agent graph, its own context window, and web tools
  (`web_search`, `read_pages`).

## Context isolation

```mermaid
flowchart TB
    subgraph OrchCtx["Orchestrator context - no raw web pages"]
        O["Orchestrator model"]
        P1["CompetitorProfile: Notion"]
        P2["CompetitorProfile: Coda"]
    end

    subgraph R1Ctx["researcher-notion context - isolated"]
        T1["web_search + read_pages"] --> Raw1["Raw pages"]
        Raw1 --> V1["toolStrategy + Zod validation"]
        V1 --> Out1["Bounded profile"]
    end

    subgraph R2Ctx["researcher-coda context - isolated"]
        T2["web_search + read_pages"] --> Raw2["Raw pages"]
        Raw2 --> V2["toolStrategy + Zod validation"]
        V2 --> Out2["Bounded profile"]
    end

    O -->|"task: research Notion"| T1
    O -->|"task: research Coda"| T2
    Out1 -->|"profile only"| P1
    Out2 -->|"profile only"| P2
    P1 --> O
    P2 --> O
```

The isolation boundary is enforced by `backend/src/schemas/competitor-profile.ts`, which caps strings and
array lengths and is the only structured data returned by a researcher. Raw page content never enters the
orchestrator's message history, which keeps its context small and reduces prompt-injection surface area.

Structured output uses `toolStrategy(competitorProfileSchema)` from LangChain. Passing the bare Zod
schema would trigger LangChain's `ProviderStrategy` because `ChatDeepSeek.profile.structuredOutput` is
`true`; DeepSeek outputs did not reliably satisfy that provider validation. Tool-calling extraction is
supported by DeepSeek models and LangChain automatically retries the structured tool call when arguments
fail schema validation.

## Request lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser console
    participant P as Next.js proxy
    participant A as Express API
    participant S as AnalysisService
    participant J as JobStore
    participant H as EventHub
    participant G as DeepAgent
    participant R as Redis

    B->>P: POST /api/analyses
    P->>A: POST /api/analyses + x-api-key
    A->>S: create(request)
    S->>J: save job (status=running)
    J->>R: SET analysis:job:id (TTL)
    S-->>A: job
    A-->>P: 202 { id, status, links }
    P-->>B: 202 { id }

    B->>P: GET /api/analyses/id/events
    P->>A: GET SSE + x-api-key
    A->>H: subscribe(id)
    H-->>A: replay buffered events

    S->>G: runAnalysis(streamMode=messages, subgraphs=true)
    G-->>S: agent_started events
    S->>H: publish(event)
    H-->>A: event
    A-->>P: event: agent_started
    P-->>B: event: agent_started

    G-->>S: final markdown report
    S->>J: update job (completed, report)
    S->>H: publish(completed)
    H-->>A: completed event
    A-->>P: event: completed
    P-->>B: event: completed + report
```

## Job lifecycle and resumability

```mermaid
stateDiagram-v2
    [*] --> running: POST /api/analyses
    running --> completed: report produced
    running --> failed: error thrown
    running --> interrupted: process restart / no active worker
    failed --> running: POST /api/analyses/:id/resume
    interrupted --> running: POST /api/analyses/:id/resume
    completed --> [*]
```

- Each analysis uses its job UUID as the LangGraph `thread_id`.
- LangGraph state is checkpointed in Redis via `@langchain/langgraph-checkpoint-redis` (`RedisSaver`).
- Job metadata (request, status, report, error, timestamps) is stored separately under
  `analysis:job:<id>` with a TTL controlled by `CHECKPOINT_TTL_MINUTES` (default 24 hours).
- `AnalysisService` keeps a set of active job IDs in memory. A job stored as `running` that is not in
  that set is reported as `interrupted` by `GET /api/analyses/:id`.
- Resuming calls `runAnalysis` with `resume: true`, passing `null` input so LangGraph continues from the
  latest checkpoint. Sub-agents are fixed when the agent graph is built, so the same competitor list is
  required.
- If the process shuts down, in-flight SSE connections close and the job remains resumable. Graceful
  shutdown closes connections and flushes Redis clients with a 10-second fallback exit.

## Component responsibilities

### Frontend (`frontend/`)

| Path                                    | Responsibility                                                           |
| --------------------------------------- | ------------------------------------------------------------------------ |
| `app/page.tsx`                          | Renders the console client component                                     |
| `app/layout.tsx`                        | Fonts, metadata, base document shell                                     |
| `app/globals.css`                       | Tailwind v4 theme tokens, yellow accent, motion, background              |
| `app/api/health/route.ts`               | Proxy `GET /health`                                                      |
| `app/api/analyses/route.ts`             | Proxy `POST /api/analyses`                                               |
| `app/api/analyses/[id]/route.ts`        | Proxy `GET /api/analyses/:id`                                            |
| `app/api/analyses/[id]/events/route.ts` | Streams backend SSE through Next.js                                      |
| `app/api/analyses/[id]/resume/route.ts` | Proxy `POST /api/analyses/:id/resume`                                    |
| `components/analysis-console.tsx`       | Page shell, health polling, SSE state machine, run actions               |
| `components/composer.tsx`               | Company, competitor chips, focus input, validation                       |
| `components/history-list.tsx`           | Recent runs from local storage                                           |
| `components/run-workspace.tsx`          | Run header, swarm nodes, trace, tabs, resume notice                      |
| `components/report-view.tsx`            | Report toolbar, section navigation, copy/download                        |
| `components/markdown.tsx`               | Markdown renderer with tables, lists, code, TOC ids                      |
| `lib/api.ts`                            | Browser fetch wrappers and error normalization                           |
| `lib/backend.ts`                        | Server-only upstream URL, API key header, passthrough helpers            |
| `lib/runs.ts`                           | External store for recent runs (`localStorage` + `useSyncExternalStore`) |

Next.js has `cacheComponents` enabled. API route handlers access request data/network, so they render at
request time. The page is static and hydrates into the interactive client console.

### Backend (`backend/src/`)

| Path                                 | Responsibility                                                     |
| ------------------------------------ | ------------------------------------------------------------------ |
| `server.ts`                          | Bootstraps Redis clients, services, HTTP server, graceful shutdown |
| `server/app.ts`                      | Pure Express app factory (routes, Helmet, CORS, auth, errors)      |
| `server/routes/analyses.ts`          | REST + SSE endpoints, rate limiting, links                         |
| `server/middleware/auth.ts`          | Timing-safe `x-api-key` verification                               |
| `server/middleware/errors.ts`        | Zod/HTTP/unexpected error mapping                                  |
| `server/sse.ts`                      | SSE headers, heartbeat, send/close helpers                         |
| `config/env.ts`                      | Zod-validated environment configuration                            |
| `domain/analysis.ts`                 | Request, job, and event types                                      |
| `models/deepseek.ts`                 | `ChatDeepSeek` factory for orchestrator/researcher models          |
| `schemas/competitor-profile.ts`      | Bounded profile schema crossing the isolation boundary             |
| `prompts/`                           | Orchestrator and researcher system prompts                         |
| `subagents/competitor-researcher.ts` | One declarative sub-agent per competitor                           |
| `agent.ts`                           | `createDeepAgent` wiring                                           |
| `tools/research-tools.ts`            | Tavily search and page extract tools (researchers only)            |
| `services/analysis-runner.ts`        | Single run path shared by API and CLI                              |
| `services/analysis-service.ts`       | Background jobs, active set, concurrency cap, resume               |
| `services/job-store.ts`              | Job metadata persistence in Redis                                  |
| `services/event-hub.ts`              | In-process pub/sub with replay buffer                              |
| `infra/checkpointer.ts`              | LangGraph Redis checkpointer                                       |
| `infra/redis-client.ts`              | Redis client factory                                               |
| `cli.ts`                             | CLI runner saving reports to `reports/<thread>.md`                 |

## Execution pipeline

1. **Validate** request with Zod (`company`, 2–8 unique `competitors`, optional `focus`).
2. **Create job**: generate UUID, persist `{ id, status: "running", request, createdAt, updatedAt }` in
   Redis, add ID to the active set, open an event channel.
3. **Build agent**: `createCompetitorAnalysisAgent` creates an orchestrator with `write_todos` and per-
   competitor researcher sub-agents. Each researcher uses the researcher model, web tools, and the
   structured profile response format.
4. **Stream execution**: `runAnalysis` streams LangGraph messages with subgraphs; unique
   `metadata.lc_agent_name` values emit `agent_started` events (agent names only, never page content).
5. **Collect report**: read final state, extract the last assistant text message as the markdown report.
6. **Complete**: update the job to `completed` with the report and publish the terminal event.
7. **Cleanup**: remove the job from the active set; the event hub drops the replay channel 60 seconds
   after a terminal event.

## Data contracts

- `AnalysisRequest` — user input from the composer or CLI.
- `JobView` — API representation of a job; adds `interrupted` status derived at read time.
- `AnalysisEvent` — `agent_started`, `completed`, or `failed`; terminal events close SSE clients.
- `CompetitorProfile` — the only data crossing from researchers to the orchestrator. See
  [API Reference](API.md#competitorprofile) for field bounds.

## Persistence

Redis 8 (or Redis Stack) provides both RedisJSON and RediSearch, which the LangGraph checkpointer needs.

| Key / data                                          | Owner                                   | TTL                                                             |
| --------------------------------------------------- | --------------------------------------- | --------------------------------------------------------------- |
| LangGraph thread checkpoints (`thread_id = job.id`) | `@langchain/langgraph-checkpoint-redis` | `CHECKPOINT_TTL_MINUTES` (configured on client/saver TTL usage) |
| `analysis:job:<id>` job metadata                    | `JobStore`                              | `CHECKPOINT_TTL_MINUTES` (default 1440 minutes)                 |

The [evaluation store](../backend/src/evals/store.ts) writes a temporary JSON file and
atomically renames it to `backend/reports/evals/latest.json`. Readers see the previous result
until publication. Concurrent runs share the same file, so the last publication wins.
Live runs use Redis for agent checkpoints. The evaluation file has no Redis TTL and requires
persistent shared storage if the CLI and API run on different hosts.

The event hub is **not** persisted; it is an in-process buffer for replaying recent events to SSE
clients that connect while the API process is alive. Finished jobs can still answer SSE connections from
the stored job record.

## Streaming and events

- Backend SSE writes named events with JSON payloads and 15-second `: ping` comment heartbeats.
- Next.js SSE proxy preserves streaming by returning a `Response` backed by the upstream `ReadableStream`
  and disabling buffering headers. It forwards the browser request abort signal upstream.
- The client `EventSource` listens for named events, records local receipt times for the trace, switches
  to the report tab on completion, updates recent-run statuses, and marks connection state for the UI.
- If the SSE connection drops, `EventSource` reconnects automatically; the backend replies with the
  stored terminal event if the job finished in the meantime.

## Security model

- **API key isolation**: `BACKEND_API_KEY` is read only in `frontend/lib/backend.ts` (server route
  handlers). It is never sent to the browser.
- **Timing-safe auth**: backend compares `x-api-key` with `crypto.timingSafeEqual`.
- **Input limits**: JSON bodies capped at 10 kb, Zod validation on bodies and UUID params, Helmet headers.
- **Cost guards**: 10 creates/resumes per minute per IP, plus a configurable concurrent-run cap.
- **CORS off by default**: the browser uses the same-origin Next.js proxy, so no CORS is required.
- **Context isolation**: bounded researcher profiles reduce untrusted-content exposure to the orchestrator.
- **Secrets**: `.env` files are ignored; only `.env.example` templates are committed.

Checklist for production deployments is in [SECURITY.md](../SECURITY.md).

## Failure modes and recovery

| Situation                         | Behavior                                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------------------------- |
| Researcher/tool/model error       | Job marked `failed` with message; SSE `failed` event; resume available                            |
| Server restart mid-run            | Stored job is `running` with no active worker → API reports `interrupted`; resume from checkpoint |
| SSE client disconnects            | Backend unsubscribes on connection close; job continues; reconnect replays buffered events        |
| Redis unavailable                 | `/health` and job endpoints fail; startup fails fast if env/Redis is invalid                      |
| Concurrent capacity reached       | `429` with `Too many analyses running, try again shortly`                                         |
| Resume on completed/active job    | `409` conflict; UI refreshes the job to show current truth                                        |
| Backend unreachable from frontend | Next.js proxy returns `502` with a clear error message                                            |

## Scaling and limitations

- `EventHub` and `AnalysisService.active` are process-local. For multiple API instances, replace the hub
  with Redis pub/sub and move job ownership/concurrency control to a shared queue or distributed lock.
- `express-rate-limit` uses its default in-memory store; use a shared store (e.g. Redis) behind multiple
  instances.
- SSE connections are held per client; size proxy timeouts and load balancer idle timeouts accordingly.
  Heartbeats every 15 seconds prevent idle timeouts.
- Each analysis makes many paid DeepSeek and Tavily calls; concurrency and per-IP rate limits exist to
  protect cost and capacity.
- `deepseek-v4-pro` (orchestrator) and `deepseek-flash` (researchers) are the defaults; override with
  `ORCHESTRATOR_MODEL` and `RESEARCHER_MODEL`.

## Design decisions

| Decision                                      | Rationale                                                                                |
| --------------------------------------------- | ---------------------------------------------------------------------------------------- |
| One isolated researcher per competitor        | Keeps contexts small, allows parallel fan-out, and demonstrates context isolation        |
| Zod-bounded profile as the boundary contract  | Prevents raw pages from leaking into the orchestrator                                    |
| `toolStrategy(...)` for researcher output     | Reliable structured output on DeepSeek via function calling with validation retries      |
| Single `runAnalysis` path for CLI and HTTP    | Identical agent behavior and event semantics across entry points                         |
| Job metadata + LangGraph checkpoints in Redis | Durable status and resumable runs without a separate database                            |
| In-process EventHub with replay               | Simple SSE delivery for a single instance; swap for Redis pub/sub when scaling           |
| Next.js BFF proxy                             | Keeps API key server-side, avoids CORS, and supports SSE passthrough                     |
| `localStorage` recent runs in UI              | Lightweight history without another persistence service; backend remains source of truth |
| Concurrency cap and rate limits               | Each run triggers many paid LLM/search calls                                             |

## Extending the system

- **New profile field**: update `schemas/competitor-profile.ts`, researcher prompt, orchestrator prompt,
  and possibly report rendering; see [CONTRIBUTING.md](../CONTRIBUTING.md#adding-a-competitor-profile-field).
- **New tool for researchers**: add to `tools/research-tools.ts` and update researcher prompt if needed;
  keep tools unavailable to the orchestrator.
- **Different model provider**: adjust `models/deepseek.ts`; if the new provider lacks native structured
  output, `toolStrategy` already works via tool calling. Verify profile/structured-output behavior.
- **Multi-instance deployment**: externalize `EventHub`, job ownership, and rate-limit storage; keep Redis
  checkpointing as the shared state layer.
- **Automated tests**: add unit tests around schemas, job service state transitions, and SSE framing; add
  integration tests with a mocked model and stub Redis where practical.
