# Contributing to DeepAgent

Thanks for taking the time to contribute! This guide covers local setup, project conventions,
validation commands, and the pull request process.

By participating, you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md).

## Ways to contribute

- Report bugs and request features using the repository issue templates.
- Improve documentation, examples, and developer experience.
- Submit focused pull requests that fix bugs or add well-scoped features.
- Review open pull requests and help other contributors.

## Prerequisites

- **Node.js** 20 or newer (22 LTS recommended)
- **npm** (the repository ships `package-lock.json` files)
- **Docker** with Compose (for Redis 8) or a local Redis 8 / Redis Stack instance
- **DeepSeek API key** and **Tavily API key** for live runs

## Local development

### 1. Fork and clone

```bash
git clone https://github.com/<your-username>/deep-agent.git
cd deep-agent
```

### 2. Backend setup

```bash
cd backend
cp .env.example .env          # fill in DEEPSEEK_API_KEY, TAVILY_API_KEY
npm install
npm run redis:up              # Redis 8 (RedisJSON + RediSearch) on :6379
npm run dev                   # http://localhost:3000
```

### 3. Frontend setup

```bash
cd frontend
cp .env.example .env.local    # optional: set BACKEND_API_KEY to match backend API_KEY
npm install
npm run dev                   # http://localhost:3001
```

The frontend intentionally runs on port `3001` because the backend API uses `3000`.

## Project conventions

### General

- Keep changes focused; avoid unrelated refactors in the same pull request.
- Prefer existing dependencies and patterns over adding new packages.
- Never commit secrets, `.env` files, API keys, or generated reports.
- Keep documentation and `.env.example` files in sync with behavior changes.

### Backend (`backend/`)

- TypeScript strict mode with `NodeNext` resolution. Relative imports use `.js` extensions.
- Validate all external input with Zod. Keep API/CLI shared logic on the single `runAnalysis` path.
- Preserve **context isolation**: researchers read raw pages; only bounded `CompetitorProfile` data
  crosses the boundary to the orchestrator. Do not pass raw page content to the orchestrator.
- Structured output: wrap researcher schemas with `toolStrategy(...)` from `langchain`. Passing a bare
  Zod schema makes LangChain select `ProviderStrategy` because `ChatDeepSeek` advertises native JSON
  schema support, which DeepSeek outputs fail to satisfy.
- Add comments only when they explain non-obvious intent, constraints, or tradeoffs.

### Frontend (`frontend/`)

- Next.js App Router with `cacheComponents` enabled. Read the local Next.js docs in
  `frontend/node_modules/next/dist/docs/` before using unfamiliar APIs.
- Keep secrets server-side: only route handlers under `frontend/app/api/` may read `BACKEND_API_KEY`.
- Prefer Client Components only where interactivity requires them; keep initial render deterministic
  (load `localStorage`/browser state in effects or external stores, not during render).
- Use the design tokens (`bg-surface`, `text-muted`, `border-line`, `accent`) and the yellow accent
  theme from `frontend/app/globals.css` instead of ad-hoc colors.
- Keep UI copy concise and remove redundant visual elements rather than adding clutter.

## Validation

Run these before opening a pull request:

```bash
# Backend
cd backend
npm run typecheck

# Frontend
cd frontend
npm run lint
npm run build
```

For behavior changes, also run the backend with Redis and exercise the API from the UI or with `curl`.
There is no automated test suite yet; adding tests is welcome and should follow the existing stack.

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/):

```
feat: add per-competitor confidence to the report
fix: use toolStrategy for DeepSeek structured output
docs: add architecture diagrams
refactor: simplify the run progress panel
```

Keep commits small, self-contained, and reviewable.

## Pull requests

1. Create a topic branch from `main`.
2. Make your change and update docs/examples as needed.
3. Run the validation commands above.
4. Open a pull request and complete the checklist in the PR template.
5. Describe the problem, the approach, and any follow-up work or tradeoffs.

Maintainers may request changes to keep the codebase consistent and the context-isolation boundary intact.

## Adding a competitor profile field

When changing the researcher output schema:

1. Update `backend/src/schemas/competitor-profile.ts`.
2. Update the researcher prompt in `backend/src/prompts/competitor-researcher.ts`.
3. Update the orchestrator instructions in `backend/src/prompts/orchestrator.ts` if the report should use it.
4. Consider existing Redis checkpoints and resume compatibility.
5. Verify with a live run that profiles validate and the report renders cleanly in the frontend.

## Reporting security issues

Please do not open public issues for vulnerabilities. Follow [SECURITY.md](SECURITY.md).
