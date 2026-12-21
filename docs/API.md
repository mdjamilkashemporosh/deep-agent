# API Reference

The backend exposes an Express 5 REST API with a Server-Sent Events (SSE) progress stream.

- **Base URL (local):** `http://localhost:3000`
- **Auth:** `x-api-key: <API_KEY>` on every `/api/*` request when the backend `API_KEY` is configured.
- **Content type:** `application/json` for requests and standard JSON responses.
- **Health check:** `GET /health` is unauthenticated.

The Next.js frontend exposes matching proxy routes under `/api/*` on port `3001` that forward to this API
and attach the API key server-side. See [Frontend proxy routes](#frontend-proxy-routes).

## Contents

- [Authentication](#authentication)
- [Rate limits and concurrency](#rate-limits-and-concurrency)
- [Error format](#error-format)
- [Endpoints](#endpoints)
  - [Health](#get-health)
  - [Create an analysis](#post-apianalyses)
  - [Get an analysis](#get-apianalysesid)
  - [Stream analysis events](#get-apianalysesidevents)
  - [Resume an analysis](#post-apianalysesidresume)
  - [Latest evaluation](#get-apievalslatest)
- [Data models](#data-models)
- [Frontend proxy routes](#frontend-proxy-routes)

## Authentication

Set `API_KEY` in `backend/.env` (minimum 16 characters). If it is set, every `/api/*` request must send:

```http
x-api-key: <API_KEY>
```

Missing or incorrect keys return:

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{ "error": "Invalid or missing API key" }
```

If `API_KEY` is unset, authentication is disabled (local development only).

## Rate limits and concurrency

| Limit                       | Value                                   | Response                                                          |
| --------------------------- | --------------------------------------- | ----------------------------------------------------------------- |
| Analysis creation/resume    | 10 requests per minute per IP           | `429 { "error": "Too many requests" }`                            |
| Concurrent running analyses | `MAX_CONCURRENT_ANALYSES` (default `3`) | `429 { "error": "Too many analyses running, try again shortly" }` |

Rate-limit responses include `RateLimit` and `RateLimit-Policy` headers (`draft-8` standard headers).

## Error format

Validation errors (Zod):

```json
{
  "error": "Invalid request",
  "details": [
    {
      "path": "competitors",
      "message": "Provide at least two distinct competitors"
    }
  ]
}
```

Other errors:

```json
{ "error": "Analysis not found" }
```

Status `500` responses return `{ "error": "Internal server error" }`; details are logged server-side.

## Endpoints

### `GET /health`

Liveness and Redis connectivity check. No authentication required.

**Response `200`**

```json
{
  "status": "ok",
  "activeAnalyses": 1
}
```

If Redis is unreachable, the request fails with `500`.

---

### `POST /api/analyses`

Create and start a background analysis. Returns immediately; progress is delivered via SSE or polling.

**Request body**

| Field         | Type     | Required | Constraints                                                                    |
| ------------- | -------- | -------- | ------------------------------------------------------------------------------ |
| `company`     | string   | No       | 1–100 characters after trimming                                                |
| `competitors` | string[] | Yes      | 2–8 names, 1–100 characters each; trimmed and de-duplicated case-insensitively |
| `focus`       | string   | No       | Max 300 characters after trimming                                              |

```bash
curl -s -X POST http://localhost:3000/api/analyses \
  -H 'content-type: application/json' \
  -H "x-api-key: $API_KEY" \
  -d '{
    "company": "Acme",
    "competitors": ["Notion", "Coda", "Slite"],
    "focus": "pricing, AI features"
  }'
```

**Response `202 Accepted`**

```json
{
  "id": "dff6450f-6845-4cdc-adc4-0997a55f007f",
  "status": "running",
  "links": {
    "self": "/api/analyses/dff6450f-6845-4cdc-adc4-0997a55f007f",
    "events": "/api/analyses/dff6450f-6845-4cdc-adc4-0997a55f007f/events",
    "resume": "/api/analyses/dff6450f-6845-4cdc-adc4-0997a55f007f/resume"
  }
}
```

`Location: /api/analyses/<id>` header is also set.

**Possible errors**

- `400 Invalid request` — validation failed (including fewer than two distinct competitors)
- `401` — invalid or missing API key
- `429` — per-IP rate limit or concurrency capacity reached

---

### `GET /api/analyses/:id`

Fetch the job status and, once available, the final report.

**Path parameters**

| Parameter | Type | Description     |
| --------- | ---- | --------------- |
| `id`      | UUID | Analysis job ID |

**Response `200`**

```json
{
  "id": "dff6450f-6845-4cdc-adc4-0997a55f007f",
  "status": "completed",
  "request": {
    "company": "Acme",
    "competitors": ["Notion", "Coda", "Slite"],
    "focus": "pricing, AI features"
  },
  "report": "# Competitive brief ...",
  "createdAt": "2026-12-21T10:55:48.000Z",
  "updatedAt": "2026-12-21T10:58:12.000Z"
}
```

`status` is one of:

| Status | Meaning |
| --- | --- |
| `running` | Owned by an active worker in this process |
| `completed` | Finished successfully; `report` is populated |
| `failed` | Stopped with an error; `error` is populated |
| `interrupted` | Stored as `running` but no worker owns it (for example after a server restart); resume it |

**Possible errors**

- `400` — `id` is not a valid UUID
- `401` — invalid or missing API key
- `404` — `{ "error": "Analysis not found" }`

---

### `GET /api/analyses/:id/events`

Open a Server-Sent Events stream for live progress. Late subscribers receive buffered events first.

**Response headers**

```http
Content-Type: text/event-stream
Cache-Control: no-cache, no-transform
Connection: keep-alive
X-Accel-Buffering: no
```

**Event framing**

```text
: connected

event: agent_started
data: {"type":"agent_started","agent":"orchestrator"}

event: agent_started
data: {"type":"agent_started","agent":"researcher-notion"}

event: completed
data: {"type":"completed","report":"# Competitive brief ..."}
```

Comment heartbeats (`: ping`) are sent every 15 seconds to keep proxies from closing idle streams.
Terminal events (`completed`, `failed`) close the stream.

| Event | Payload | Notes |
| --- | --- | --- |
| `agent_started` | `{ "type": "agent_started", "agent": string }` | Emitted once per unique agent (`orchestrator`, `researcher-<slug>`) |
| `completed` | `{ "type": "completed", "report": string }` | Final markdown report |
| `failed` | `{ "type": "failed", "error": string }` | Includes `"Interrupted. POST /resume to continue."` for interrupted jobs |

If the job is already finished when the client connects, the API replays the stored terminal event from
the job record. For active jobs, the in-process event hub replays buffered events and then streams new ones.

**Example**

```bash
curl -N -H "x-api-key: $API_KEY" \
  http://localhost:3000/api/analyses/dff6450f-6845-4cdc-adc4-0997a55f007f/events
```

**Possible errors**

- `400` — invalid UUID
- `401` — invalid or missing API key
- `404` — analysis not found

---

### `POST /api/analyses/:id/resume`

Continue a `failed` or `interrupted` run from its Redis checkpoint. The original competitor list is
required to rebuild the same sub-agent topology.

**Response `202 Accepted`**

```json
{
  "id": "dff6450f-6845-4cdc-adc4-0997a55f007f",
  "status": "running",
  "links": {
    "self": "/api/analyses/dff6450f-6845-4cdc-adc4-0997a55f007f",
    "events": "/api/analyses/dff6450f-6845-4cdc-adc4-0997a55f007f/events",
    "resume": "/api/analyses/dff6450f-6845-4cdc-adc4-0997a55f007f/resume"
  }
}
```

**Possible errors**

- `400` — invalid UUID
- `401` — invalid or missing API key
- `404` — analysis not found
- `409` — `"Analysis is already running"` or `"Analysis already completed"`
- `429` — per-IP rate limit or concurrency capacity reached

---

### GET /api/evals/latest

Returns `200 OK` with `Cache-Control: no-store` and JSON `null` until the first
[evaluation](../README.md#report-evaluations) is published. After that, the response
contains the latest run across both modes, including runs with failed checks.

| Field | Meaning |
| --- | --- |
| `mode` | `sample` or `live` |
| `finishedAt` | UTC timestamp in ISO 8601 format |
| `passed`, `total` | Counts of passed and attempted checks across all cases |
| `results[]` | One entry per case with `competitors`, `focus`, `durationMs`, `report`, `failed` and `checks` |
| `results[].checks[]` | Check `label` and boolean `passed` |

`failed` indicates an execution error. In that case the report is empty and every check
for that case counts as failed. A completed report can fail individual checks.

Use the backend URL for this endpoint. The Next.js `/evals` page reads it server-side.

## Data models

### `AnalysisRequest`

```ts
interface AnalysisRequest {
  company?: string;
  competitors: string[];
  focus?: string;
}
```

### `Job` / `JobView`

```ts
type JobStatus = "running" | "completed" | "failed";
type JobViewStatus = JobStatus | "interrupted";

interface JobView {
  id: string;
  status: JobViewStatus;
  request: AnalysisRequest;
  report?: string;
  error?: string;
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
}
```

### `CompetitorProfile`

Internal contract returned by each isolated researcher (validated with Zod, enforced via tool calling):

```ts
interface CompetitorProfile {
  competitor: string;
  positioning: string; // max 2 sentences
  targetCustomers: string; // max 1 sentence
  keyFeatures: string[]; // max 6
  pricing: string; // "not public" if unknown
  strengths: string[]; // max 4
  weaknesses: string[]; // max 4
  recentMoves: string; // launches, funding, strategy shifts (last 12 months)
  confidence: "low" | "medium" | "high";
  sources: string[]; // max 5 URLs actually used
}
```

## Frontend proxy routes

The Next.js app (`frontend/`, port `3001`) proxies browser requests so the API key stays server-side:

| Next.js route | Backend route | Method |
| --- | --- | --- |
| `/api/health` | `/health` | `GET` |
| `/api/analyses` | `/api/analyses` | `POST` |
| `/api/analyses/[id]` | `/api/analyses/:id` | `GET` |
| `/api/analyses/[id]/events` | `/api/analyses/:id/events` | `GET` (SSE passthrough) |
| `/api/analyses/[id]/resume` | `/api/analyses/:id/resume` | `POST` |

The proxy reads `BACKEND_URL` (default `http://localhost:3000`) and `BACKEND_API_KEY` (falling back to
`API_KEY`). If the backend is unreachable, proxies return `502` with:

```json
{
  "error": "Backend API is unreachable. Is it running on http://localhost:3000?"
}
```
