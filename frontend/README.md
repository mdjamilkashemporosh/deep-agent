# DeepAgent console

> Part of the [DeepAgent](../README.md) monorepo. See the root [README](../README.md) for the project
> overview, quick start, and [architecture diagrams](../docs/ARCHITECTURE.md).

Next.js UI for the competitor-analysis deep agent in `../backend`.

- Start an analysis (company, competitors, focus areas)
- Watch the agent swarm live over Server-Sent Events
- Resume interrupted or failed runs from their Redis checkpoint
- Read the markdown comparison report with section navigation, copy, and download
- Reopen recent runs saved in `localStorage`

## Run locally

The backend listens on `http://localhost:3000`, so this app runs on port `3001`.

```bash
cp .env.example .env.local   # optional: set BACKEND_API_KEY to match backend/.env
npm install
npm run dev                  # http://localhost:3001
```

Start the backend first:

```bash
cd ../backend
npm run dev                  # http://localhost:3000
```

## Evaluation dashboard

Open [Evals](http://localhost:3001/evals) to see the latest sample or live run.
Expand **View report** for each successful case. If no report exists, run
`npm run eval` from the repository root and refresh the page.

The page fetches `GET /api/evals/latest` directly from the backend on the Next.js server
using the configured backend URL and API key. Only the backend needs access to the saved file.

## How the proxy works

Browser requests go to Next.js route handlers under `app/api/*`, which forward to the backend and
inject `x-api-key` from `BACKEND_API_KEY` (falling back to `API_KEY`) server-side. The SSE route
streams the backend event stream straight through, so the API key never reaches the browser and no
backend CORS setup is required.

| Next route                       | Backend route                        |
| -------------------------------- | ------------------------------------ |
| `GET /api/health`                | `GET /health`                        |
| `POST /api/analyses`             | `POST /api/analyses`                 |
| `GET /api/analyses/[id]`         | `GET /api/analyses/:id`              |
| `GET /api/analyses/[id]/events`  | `GET /api/analyses/:id/events` (SSE) |
| `POST /api/analyses/[id]/resume` | `POST /api/analyses/:id/resume`      |
