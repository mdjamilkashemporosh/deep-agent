# DeepAgent — Competitive Intelligence

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js&logoColor=white)](https://nextjs.org)

A deep-agent competitive-analysis platform: an orchestrator fans out **one isolated researcher per
competitor**, each researcher reads the web in its own context, and only small structured profiles are
returned for comparison. Includes a resumable Express + SSE API, a CLI, and a Next.js console.

## Contents

- [Why DeepAgent](#why-deepagent)
- [Demo](#demo)
- [Features](#features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Repository layout](#repository-layout)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [API overview](#api-overview)
- [CLI usage](#cli-usage)
- [Report evaluations](#report-evaluations)
- [How it works](#how-it-works)
- [Design notes](#design-notes)
- [Validation and CI](#validation-and-ci)
- [Troubleshooting](#troubleshooting)
- [Contributing and community](#contributing-and-community)
- [Security](#security)
- [License](#license)

## Why DeepAgent

Comparing competitors with a single long-running agent fills one context window with raw web pages,
noise, and conflicting sources. DeepAgent isolates each competitor in its own researcher sub-agent:

- Researchers search, read pages, and summarize **inside their own context**.
- Only a bounded, Zod-validated `CompetitorProfile` crosses the boundary.
- The orchestrator never sees raw pages; it only compares profiles and writes the final brief.

This keeps contexts small, lets researchers work in parallel, and limits the blast radius of untrusted
web content.

## Demo

<img width="2056" height="870" alt="image" src="https://github.com/user-attachments/assets/8aeda05c-e0db-4258-a8f1-e2f2e86036e1" />
<img width="2056" height="870" alt="image" src="https://github.com/user-attachments/assets/de553d18-b682-46f4-9155-1216b555a4c4" />

## Features

**Agent and API**

- **Isolated researchers** — one sub-agent per competitor, with web search and page-read tools only.
- **Bounded structured output** — `CompetitorProfile` Zod schema enforced via LangChain `toolStrategy`
  (tool-calling extraction with automatic validation retries).
- **Parallel comparison** — the orchestrator plans with `write_todos`, delegates with `task`, and writes a
  markdown report with executive summary, comparison table, strengths/weaknesses, opportunities/threats,
  and next steps.
- **Resumable runs** — LangGraph checkpoints in Redis; failed or interrupted runs resume from the last
  checkpoint.
- **Live progress** — Server-Sent Events stream agent start events and the final report.
- **Production-minded HTTP layer** — API-key auth (timing-safe), Helmet, CORS allowlist, Zod validation,
  request size limits, per-IP rate limiting, concurrency cap, and graceful shutdown.
- **CLI** — shares the exact same run pipeline as the API and prints the report to the terminal.

**Console UI**

- Analysis composer with competitor chips, focus suggestions, and input validation.
- Live agent swarm view with orchestrator/researcher status, elapsed time, and an event trace.
- Resumable failed/interrupted runs and a clear error surface.
- Markdown report renderer with tables, lists, code blocks, section navigation, copy, and download.
- Recent-runs history in `localStorage` with status indicators.
- Responsive dark theme with a single yellow accent, large typography, and reduced-motion support.
- Next.js proxy routes keep the backend API key server-side and stream SSE through.

## Architecture

```mermaid
flowchart LR
    subgraph Browser["Browser"]
        UI["DeepAgent Console UI"]
    end

    subgraph FE["frontend - Next.js 16"]
        Page["App Router page + client console"]
        Proxy["Route handlers /api/*<br/>server-side proxy"]
    end

    subgraph BE["backend - Express 5"]
        API["REST API + SSE"]
        Service["AnalysisService"]
        Hub["EventHub"]
        Store["JobStore"]
        Runner["runAnalysis"]
    end

    subgraph Agent["DeepAgent graph"]
        Orch["Orchestrator<br/>write_todos + task"]
        R1["researcher-notion"]
        R2["researcher-coda"]
        R3["researcher-slite"]
    end

    Redis[("Redis 8<br/>checkpoints + job metadata")]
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

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser console
    participant P as Next.js proxy
    participant A as Express API
    participant S as AnalysisService
    participant H as EventHub
    participant G as DeepAgent
    participant R as Redis

    B->>P: POST /api/analyses
    P->>A: POST /api/analyses + x-api-key
    A->>S: create(request)
    S->>R: save job metadata (running)
    S-->>A: job
    A-->>P: 202 { id, status, links }
    P-->>B: 202 { id }

    B->>P: GET /api/analyses/:id/events
    P->>A: SSE + x-api-key
    A->>H: subscribe(id) and replay buffer

    S->>G: runAnalysis(streamMode=messages, subgraphs=true)
    G-->>S: agent_started events
    S->>H: publish(event)
    H-->>A: event
    A-->>P: SSE event
    P-->>B: SSE event

    G-->>S: final markdown report
    S->>R: update job (completed, report)
    S->>H: publish(completed)
    H-->>P: SSE completed
    P-->>B: report + status
```

For context-isolation, job lifecycle, and failure-mode diagrams, see
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Tech stack

| Layer               | Technology                                                                          |
| ------------------- | ----------------------------------------------------------------------------------- |
| Agent orchestration | [`deepagents`](https://www.npmjs.com/package/deepagents), LangChain, LangGraph      |
| Models              | DeepSeek via `@langchain/deepseek` (`deepseek-v4-pro`, `deepseek-flash` by default) |
| Research tools      | Tavily search and extract via `@langchain/tavily`                                   |
| Backend API         | Node.js 20+, TypeScript, Express 5, Zod, Helmet, CORS, `express-rate-limit`         |
| Persistence         | Redis 8 (RedisJSON + RediSearch) via `@langchain/langgraph-checkpoint-redis`        |
| Frontend            | Next.js 16 (App Router, Cache Components), React 19, Tailwind CSS 4                 |
| Streaming           | Server-Sent Events with replay                                                      |

## Repository layout

```text
deep-agent/
├── backend/
│   ├── src/
│   │   ├── config/env.ts                  # validated environment configuration
│   │   ├── domain/analysis.ts             # request, job, event types
│   │   ├── infra/                         # Redis client + LangGraph checkpointer
│   │   ├── models/deepseek.ts             # ChatDeepSeek factories
│   │   ├── prompts/                       # orchestrator + researcher prompts
│   │   ├── schemas/competitor-profile.ts  # isolation boundary contract
│   │   ├── server/                        # Express app, routes, auth, errors, SSE
│   │   ├── services/                      # analysis service, runner, job store, event hub
│   │   ├── subagents/                     # per-competitor researcher factory
│   │   ├── tools/research-tools.ts        # Tavily search + page extract
│   │   ├── utils/                         # slug, messages, HTTP error helpers
│   │   ├── agent.ts                       # createDeepAgent wiring
│   │   ├── cli.ts                         # CLI entry point
│   │   └── server.ts                      # API entry point
│   ├── docker-compose.yml                 # Redis 8 for local development
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── app/
│   │   ├── api/                           # server-side proxy routes (REST + SSE)
│   │   ├── globals.css                    # theme, tokens, motion
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/                        # console, composer, workspace, report, markdown
│   ├── lib/                               # browser API client, proxy backend helpers, store
│   ├── .env.example
│   └── package.json
├── docs/
│   ├── ARCHITECTURE.md                    # diagrams, components, scaling, decisions
│   └── API.md                             # full REST + SSE reference
├── .github/
│   ├── ISSUE_TEMPLATE/
│   ├── workflows/ci.yml
│   └── PULL_REQUEST_TEMPLATE.md
├── CHANGELOG.md
├── CODE_OF_CONDUCT.md
├── CONTRIBUTING.md
├── SECURITY.md
├── LICENSE
└── README.md
```

## Getting started

### Prerequisites

- **Node.js** 20 or newer (22 LTS recommended)
- **npm**
- **Docker** with Compose, or a local **Redis 8+** / Redis Stack (needs RedisJSON and RediSearch)
- **DeepSeek API key** and **Tavily API key**

### 1. Start the backend

```bash
cd backend
cp .env.example .env          # set DEEPSEEK_API_KEY, TAVILY_API_KEY, and optionally API_KEY
npm install
npm run redis:up              # starts Redis 8 on localhost:6379
npm run dev                   # API on http://localhost:3000
```

### 2. Start the frontend

```bash
cd ../frontend
cp .env.example .env.local    # set BACKEND_API_KEY if backend API_KEY is enabled
npm install
npm run dev                   # UI on http://localhost:3001
```

Open **http://localhost:3001**. The frontend runs on `3001` so it does not collide with the backend on
`3000`.

## Configuration

### Backend (`backend/.env`)

| Variable                  | Required | Default                  | Description                                                  |
| ------------------------- | -------- | ------------------------ | ------------------------------------------------------------ |
| `DEEPSEEK_API_KEY`        | Yes      | —                        | DeepSeek API key                                             |
| `TAVILY_API_KEY`          | Yes      | —                        | Tavily API key for search/extract                            |
| `REDIS_URL`               | No       | `redis://localhost:6379` | Redis 8 connection URL                                       |
| `CHECKPOINT_TTL_MINUTES`  | No       | `1440`                   | TTL in minutes for checkpoints and job metadata              |
| `ORCHESTRATOR_MODEL`      | No       | `deepseek-v4-pro`        | Model for the orchestrator                                   |
| `RESEARCHER_MODEL`        | No       | `deepseek-flash`         | Model for researcher sub-agents                              |
| `PORT`                    | No       | `3000`                   | API port                                                     |
| `API_KEY`                 | No       | —                        | If set (min 16 chars), `/api/*` requires `x-api-key`         |
| `CORS_ORIGINS`            | No       | —                        | Comma-separated allowed browser origins; empty disables CORS |
| `MAX_CONCURRENT_ANALYSES` | No       | `3`                      | Maximum simultaneously running analyses                      |

### Frontend (`frontend/.env.local`)

| Variable          | Required | Default                 | Description                                                                    |
| ----------------- | -------- | ----------------------- | ------------------------------------------------------------------------------ |
| `BACKEND_URL`     | No       | `http://localhost:3000` | Backend base URL used by proxy route handlers                                  |
| `BACKEND_API_KEY` | No       | —                       | Matches backend `API_KEY`; read server-side only, never exposed to the browser |

Both apps ship `.env.example` templates.

## API overview

| Method | Path                       | Purpose                            |
| ------ | -------------------------- | ---------------------------------- |
| `GET`  | `/health`                  | Liveness + Redis check (no auth)   |
| `GET`  | `/api/evals/latest`        | Latest evaluation or JSON `null`   |
| `POST` | `/api/analyses`            | Start an analysis (`202` + job id) |
| `GET`  | `/api/analyses/:id`        | Job status and final report        |
| `GET`  | `/api/analyses/:id/events` | Live progress via SSE              |
| `POST` | `/api/analyses/:id/resume` | Resume a failed or interrupted run |

Status values: `running`, `completed`, `failed`, `interrupted`.
SSE events: `agent_started`, `completed`, `failed`.

```bash
# create
curl -s -X POST http://localhost:3000/api/analyses \
  -H 'content-type: application/json' \
  -H "x-api-key: $API_KEY" \
  -d '{"company":"Acme","competitors":["Notion","Coda","Slite"],"focus":"pricing, AI features"}'

# watch (use -N to disable curl buffering)
curl -N -H "x-api-key: $API_KEY" \
  http://localhost:3000/api/analyses/<id>/events

# fetch the result
curl -s -H "x-api-key: $API_KEY" \
  http://localhost:3000/api/analyses/<id>
```

Full request/response schemas, error shapes, limits, and SSE framing: [docs/API.md](docs/API.md).

## CLI usage

```bash
cd backend
npm run cli -- --company "Acme" --competitors "Notion, Coda, Slite" --focus "pricing, AI features"
npm run cli -- --competitors "Notion, Coda, Slite" --thread competitors-123 --resume
```

The report is printed to the terminal.

## Report evaluations

Install backend dependencies, then run either command from the repository root or `backend/`.

| Command                  | What it evaluates                                                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `npm run eval`           | Six fixed sample reports. Runs offline and tests the scoring workflow.                                                       |
| `npm run eval -- --live` | Six fresh agent reports, generated sequentially. Requires Redis and backend credentials and incurs model and search charges. |

The [suite](backend/src/evals/suite.ts) gives equal weight to 48 checks across six cases.
It checks competitor names, focus keywords, summary and recommendation wording, Markdown tables
and word limits. A perfect score says nothing about factual accuracy or citation quality.

### Where reports are stored

Both modes write **`backend/reports/evals/latest.json`**. Each completed run replaces the previous
report, even when checks fail. Copy the file before running again if you want to keep a result.
Git ignores the directory. The file survives restarts as long as the filesystem persists.

With both servers running, open [Evals](http://localhost:3001/evals) and refresh after a run.
Anyone with console access can read the full reports. If the CLI and backend run in separate
containers, mount the same reports directory in both. See the [evaluation API](docs/API.md#get-apievalslatest).

## How it works

1. The UI submits `{ company?, competitors, focus? }` to the Next.js proxy, which forwards it with
   `x-api-key` to the backend.
2. The API validates input, stores a running job in Redis, and launches `runAnalysis` in the background.
3. The orchestrator creates a plan with `write_todos` and delegates to all researcher sub-agents in
   parallel.
4. Each researcher searches and reads pages in its own context, then submits a bounded
   `CompetitorProfile` through a structured-output tool.
5. The orchestrator compares profiles and returns the final markdown brief.
6. Progress and completion stream to the browser over SSE; the report is stored on the job in Redis.

## Design notes

- **Context isolation is the core invariant.** Raw pages stay in researcher contexts; only the bounded
  profile crosses to the orchestrator.
- **DeepSeek structured output uses `toolStrategy(...)`.** `ChatDeepSeek` advertises native JSON-schema
  output, which caused LangChain to choose `ProviderStrategy` and fail parsing on DeepSeek responses.
  Tool-calling extraction is reliable and retries on invalid arguments.
- **Redis 8 is required** for RedisJSON and RediSearch used by the LangGraph checkpointer.
- **Next.js as a BFF** keeps the API key server-side, avoids CORS in the browser, and streams SSE
  through route handlers.
- **Resumability** relies on LangGraph checkpoints keyed by the job UUID; sub-agents are fixed at agent
  creation time, so resume with the same competitor list.
- **Cost controls**: per-IP rate limiting on create/resume, a concurrency cap, and job/checkpoint TTLs.

More detail in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Validation and CI

```bash
# Backend
cd backend
npm run typecheck

# Frontend
cd frontend
npm run lint
npm run build
```

CI runs these checks on pushes and pull requests (see `.github/workflows/ci.yml`). A live end-to-end
check requires Redis, a DeepSeek key, and a Tavily key.

## Troubleshooting

| Symptom                                               | Fix                                                                                                     |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Structured output error mentioning `providerStrategy` | Ensure the researcher `responseFormat` is wrapped with `toolStrategy(competitorProfileSchema)`          |
| Checkpointer/Redis errors about JSON or search        | Use Redis 8+ or Redis Stack; run `npm run redis:up` or set `REDIS_URL`                                  |
| `401 Invalid or missing API key`                      | Match backend `API_KEY` with frontend `BACKEND_API_KEY` (or clear both locally)                         |
| `429 Too many requests` / capacity error              | Wait for the rate-limit window or active runs; adjust `MAX_CONCURRENT_ANALYSES` if needed               |
| Port conflict on `3000`                               | Backend uses `3000`; frontend runs on `3001` (`npm run dev` scripts are preconfigured)                  |
| Frontend says API offline                             | Confirm the backend is running on `3000` and `BACKEND_URL` is correct                                   |
| Report is long when you want brevity                  | Add an instruction such as `make it short` to the Focus field; the orchestrator honors brevity requests |

## Contributing and community

- [Contributing guide](CONTRIBUTING.md) — local setup, conventions, validation, PR process.
- [Support](SUPPORT.md) — where to get help and what to include in reports.
- [Code of Conduct](CODE_OF_CONDUCT.md) — Contributor Covenant 2.1.
- [Changelog](CHANGELOG.md) — release history (Keep a Changelog).
- [Architecture](docs/ARCHITECTURE.md) and [API reference](docs/API.md).
- Use the GitHub issue templates for bugs and feature requests; follow the pull request template.

## Security

Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md). Do not open public issues
for security problems. Never commit `.env` files or API keys.

## License

Released under the [MIT License](LICENSE). © 2026 Md Jamil Kashem Porosh.

## Acknowledgements

Built with [deepagents](https://www.npmjs.com/package/deepagents), [LangChain](https://www.langchain.com/),
[LangGraph](https://www.langchain.com/langgraph), [DeepSeek](https://www.deepseek.com/),
[Tavily](https://tavily.com/), [Next.js](https://nextjs.org/), [Express](https://expressjs.com/), and
[Redis](https://redis.io/).
