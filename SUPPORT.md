# Support

Thanks for using DeepAgent! Here is where to look for help.

## Documentation

- [README](README.md) — overview, quick start, configuration, and troubleshooting
- [Architecture](docs/ARCHITECTURE.md) — system diagrams, components, design decisions, scaling notes
- [API Reference](docs/API.md) — REST endpoints, SSE events, data models, error formats
- [Contributing](CONTRIBUTING.md) — local setup, conventions, validation, pull request process
- [Security Policy](SECURITY.md) — how to report vulnerabilities privately
- [Changelog](CHANGELOG.md) — release history

## Troubleshooting first

Most issues fall into one of these categories:

1. **Redis version/features** — the LangGraph checkpointer needs Redis 8+ (RedisJSON + RediSearch).
   Run `npm run redis:up` or point `REDIS_URL` at a compatible instance.
2. **Authentication** — if backend `API_KEY` is set, the frontend must use the same value in
   `BACKEND_API_KEY`; otherwise `/api/*` requests return `401`.
3. **Missing API keys** — `DEEPSEEK_API_KEY` and `TAVILY_API_KEY` are required for live runs.
4. **Port conflicts** — backend defaults to `3000`; frontend defaults to `3001`.

See the [Troubleshooting](README.md#troubleshooting) table for more.

## Getting help

- **Questions and ideas** — open an issue using the feature request template.
- **Bugs** — open an issue using the bug report template and include:
  - Node.js version, OS, browser (if UI related)
  - Redis setup/version
  - Steps to reproduce and relevant logs (redact API keys and private data)
- **Security vulnerabilities** — do **not** open a public issue. Follow [SECURITY.md](SECURITY.md).

## Contributing

Pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and follow the
[Code of Conduct](CODE_OF_CONDUCT.md).
