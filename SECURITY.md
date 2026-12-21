# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 1.x | Yes |
| < 1.0 | No |

## Reporting a vulnerability

Please **do not** report security vulnerabilities through public issues, discussions, or pull requests.

Report privately by emailing **mdjamilkashemporosh@gmail.com** with:

- A description of the vulnerability and its impact
- Steps to reproduce or a proof of concept
- Affected components, versions, or configuration
- Any suggested mitigation

If the repository is hosted on GitHub with private vulnerability reporting enabled, you may also use the
repository's Security tab.

### What to expect

- Acknowledgment within 72 hours (best effort)
- An initial assessment and remediation plan within 7 days
- Updates as the fix progresses and coordinated disclosure once resolved

Please do not access, modify, or exfiltrate data you do not own while testing. Avoid actions that
degrade service availability or incur substantial third-party API costs.

## Security design

DeepAgent handles paid third-party APIs and untrusted web content. The following controls are in place:

- **API authentication**: when `API_KEY` is set on the backend, all `/api/*` requests require an
  `x-api-key` header validated with a timing-safe comparison. `/health` remains unauthenticated.
- **Server-side key handling**: the browser talks only to Next.js route handlers under
  `frontend/app/api/`, which attach `BACKEND_API_KEY` server-side. Backend keys are never exposed to
  client bundles.
- **CORS**: disabled by default (`CORS_ORIGINS` empty). Configure explicit origins only when needed.
- **Rate limiting**: analysis creation and resume endpoints are limited to 10 requests per minute per IP.
- **Concurrency cap**: `MAX_CONCURRENT_ANALYSES` bounds parallel runs to limit cost and resource use.
- **Input validation**: request bodies and IDs are validated with Zod; JSON bodies are capped at 10 kb.
- **HTTP hardening**: `helmet` security headers, disabled `x-powered-by`, and graceful shutdown.
- **Context isolation**: raw web pages stay inside isolated researcher sub-agents; only bounded
  `CompetitorProfile` data crosses back to the orchestrator, reducing prompt-injection surface area.
- **Data retention**: job metadata and LangGraph checkpoints in Redis expire after
  `CHECKPOINT_TTL_MINUTES` (default 24 hours).
- **Secrets**: `.env` files are gitignored; only `.env.example` templates are committed.

## Hardening checklist for deployments

- Set a strong `API_KEY` (at least 16 characters) and matching `BACKEND_API_KEY` on the frontend.
- Use a dedicated Redis instance with authentication and TLS where appropriate; do not expose Redis publicly.
- Terminate TLS in front of the frontend and backend.
- Restrict `CORS_ORIGINS` to trusted origins if exposing the backend directly.
- Keep dependencies updated and review `@langchain/langgraph-checkpoint-redis` versions for security fixes.
- Monitor third-party API usage (DeepSeek and Tavily) and set provider-side spending limits.
- Do not enable unauthenticated public access to analysis creation—each request triggers paid LLM and search calls.
