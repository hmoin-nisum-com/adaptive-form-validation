# Local development

## Setup

Use Node 24 or a compatible newer release and npm 11. The project was checked with Node 26.15.1 and npm 11.21.3 on Apple Silicon macOS. Ollama 0.40.26 and the existing `qwen3.5:4b` model were verified locally. Ollama is optional for validation.

```sh
npm install
cp -n .env.example .env
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

Open http://127.0.0.1:5173. Run the API and web workspaces separately with `npm run dev -w @ifv/api` and `npm run dev -w @ifv/web`. The API starts with `npm run start -w @ifv/api` outside watch mode.

If the configured npm registry is unreachable, a per-command override such as `npm install --registry=https://registry.npmjs.org` can be used where network policy permits. No global npm settings need to change. Prisma generation and migration require its platform engine. The project wrapper uses installed Apple Silicon engines when present and creates an empty SQLite file only if needed before migration.

## Environment

The root `.env` is loaded by the API and Vite. Existing environment variables take precedence.

| Variable | Default | Purpose |
| --- | --- | --- |
| API_PORT | 3001 | Loopback API port |
| VITE_API_URL | http://127.0.0.1:3001/api | Browser API base URL |
| DATABASE_URL | file:./dev.db | SQLite path relative to Prisma schema |
| OLLAMA_BASE_URL | http://127.0.0.1:11434 | Backend-only Ollama address |
| OLLAMA_MODEL | qwen3.5:4b | Existing local model |
| AI_TIMEOUT_MS | 60000 | Inference timeout |
| PATTERN_THRESHOLD | 3 | Minimum unusual occurrences |
| WEB_ORIGIN | unset | Additional allowed browser origin |

When changing the API port, also update `VITE_API_URL`. Do not commit `.env` or SQLite data files. No secrets or paid API keys are needed.

## Verification

```sh
npm run lint
npm test
npm run build
npm run smoke
npm run smoke -- --live-ai
```

The test suite creates an isolated temporary SQLite database and uses a mock AI provider. Supertest and smoke tests need loopback binding permission. The smoke script starts both services against a separate temporary database, tests validation and aggregation, and optionally invokes the installed local model. A blocked live proposal is a valid safety outcome. The script removes only its own temporary database after stopping its child processes.

Check the existing model with `ollama list` or `curl http://127.0.0.1:11434/api/tags`. The app never pulls models. For an unavailable AI service, use Playground normally and inspect System status.

## Demonstration

Load Valid Input and Invalid Email in Playground. Filter the scenario picker by Valid or Invalid, or expand the list. Load Unusual Phone Format, submit repeatedly, then open Patterns and analyze the eligible group. Review a passing recommendation, approve or reject it, and inspect the Rules history. Restore a previous version to verify rollback. If Qwen proposes an invalid pattern or fails regression checks, the proposal remains blocked and can be rejected.
