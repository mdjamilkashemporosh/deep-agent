# Competitor analysis deep agent

> Part of the [DeepAgent](../README.md) monorepo. See the root [README](../README.md) for the project
> overview, quick start, and [architecture diagrams](../docs/ARCHITECTURE.md). Full HTTP reference:
> [docs/API.md](../docs/API.md).

An orchestrator deep agent with **one isolated sub-agent per competitor**. Each researcher searches and reads
raw pages in its own context and returns a small structured profile. The orchestrator only ever sees those
profiles, then compares them. That is the context-isolation demo.

Stack: TypeScript, `deepagents`, LangChain, DeepSeek (`@langchain/deepseek`), Redis checkpointer
(`@langchain/langgraph-checkpoint-redis`), Tavily for search/extract.

## Architecture

```
orchestrator (no research tools; write_todos + task only)
 ├─ researcher-notion   ─┐  web_search + read_pages
 ├─ researcher-coda      ├─ raw pages stay here; returns CompetitorProfile (zod, bounded)
 └─ researcher-slite    ─┘
```

```
src/
  config/env.ts                  validated env (zod)
  models/deepseek.ts             one ChatDeepSeek factory
  infra/checkpointer.ts          RedisSaver.fromUrl
  tools/research-tools.ts        Tavily search + extract (sub-agents only)
  schemas/competitor-profile.ts  the only data that crosses the isolation boundary
  prompts/                       orchestrator + researcher prompts
  subagents/competitor-researcher.ts   factory: one SubAgent per competitor
  agent.ts                       createDeepAgent wiring
  services/analysis-runner.ts    ONE run path shared by CLI and API
  services/analysis-service.ts   background jobs, concurrency cap, resume
  services/job-store.ts          job metadata in Redis
  services/event-hub.ts          in-process pub/sub with replay (feeds SSE)
  server/                        Express app, routes, auth, errors, SSE
  server.ts                      API entry point (graceful shutdown)
  cli.ts                         CLI entry point
```

## Run the API

```bash
cp .env.example .env        # add DEEPSEEK_API_KEY and TAVILY_API_KEY (and API_KEY)
npm install
npm run redis:up            # Redis 8 (RedisJSON + RediSearch included)
npm run dev                 # or: npm start
```

| Method | Path                       | Purpose                               |
| ------ | -------------------------- | ------------------------------------- |
| GET    | `/health`                  | Liveness + Redis check (no auth)      |
| POST   | `/api/analyses`            | Start an analysis, returns `202` + id |
| GET    | `/api/analyses/:id`        | Status and final report               |
| GET    | `/api/analyses/:id/events` | Live progress via Server-Sent Events  |
| POST   | `/api/analyses/:id/resume` | Continue a failed or interrupted run  |

```bash
# start
curl -s -X POST localhost:3000/api/analyses \
  -H 'content-type: application/json' -H 'x-api-key: $API_KEY' \
  -d '{"company":"Acme","competitors":["Notion","Coda","Slite"],"focus":"pricing, AI features"}'

# watch progress (-N disables curl buffering)
curl -N -H 'x-api-key: $API_KEY' localhost:3000/api/analyses/<id>/events

# fetch the result
curl -s -H 'x-api-key: $API_KEY' localhost:3000/api/analyses/<id>
```

Status values: `running`, `completed`, `failed`, and `interrupted` (marked running but no worker owns it,
for example after a server restart; `POST .../resume` continues from the Redis checkpoint).
SSE events: `agent_started`, `completed` (with the report), `failed`.

## Run the CLI

```bash
npm run cli -- --company "Acme" --competitors "Notion, Coda, Slite" --focus "pricing, AI features"
npm run cli -- --competitors "Notion, Coda, Slite" --thread competitors-123 --resume
```

The report is printed and saved to `reports/<thread>.md`.

## Evaluations

Run `npm run eval` for offline samples or `npm run eval -- --live` for paid agent runs.
Both publish to `reports/evals/latest.json` and replace the previous result.
Failed checks and agent errors produce a nonzero exit code. Inspect the JSON for individual
checks and the terminal for execution errors.

Run `node --import tsx --test src/evals/suite.test.ts` from this directory to test the scorer
without replacing a report. See [Report evaluations](../README.md#report-evaluations).

## Notes

- `deepseek-chat` / `deepseek-reasoner` were retired on 2026-07-24. Defaults are `deepseek-v4-pro`
  (orchestrator) and `deepseek-flash` (researchers); override via env.
- Stick to DeepSeek's non-thinking mode here: researchers rely on tool calling and structured output.
- Researchers wrap their schema in `toolStrategy(competitorProfileSchema)`. Passing the bare Zod schema
  makes LangChain pick `ProviderStrategy` (because `ChatDeepSeek.profile.structuredOutput` is `true`),
  which DeepSeek outputs fail to satisfy; tool-calling extraction is reliable and retries on bad args.
- Keep `@langchain/langgraph-checkpoint-redis` at `>=1.0.2` (fixes CVE-2026-27022, a RediSearch query injection).
- `npm start` now runs the API; the CLI moved to `npm run cli`.
- Subagents are fixed when the agent is created, so resume with the same `--competitors` list.
