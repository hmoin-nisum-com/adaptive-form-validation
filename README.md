# Intelligent Form Validation AI

A local proof of concept for improving form validation rules through evidence and human review.

The workspace validates form submissions using active rules. When similar unusual formats recur, a reviewer can request a suggestion from a local AI model, inspect the checks and approve or reject the proposed change. Validation continues if the AI service is unavailable.

## What you can explore

- **Playground** lets you try seven fields and nine example scenarios, including valid inputs, ordinary errors and unusual formats.
- **Patterns** groups recurring unusual failures using generalized metadata.
- **Recommendations** shows proposed rule changes and safety checks for review.
- **Rules** displays version history and lets a reviewer restore an earlier definition as a new version.
- **System status** reports the local API, database and AI service status.

The POC runs locally. It has no production authentication or authorization and should not be exposed publicly.

## Quick start

### Requirements

- Node.js 24 or a compatible newer version, and npm 11
- A local Ollama installation with the configured model for AI suggestions (optional for normal validation)

### Install and run

From the repository root, run

```sh
npm ci
cp -n .env.example .env
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). The API listens on port 3001 by default. On Windows, copy `.env.example` to `.env` using your shell if the file does not already exist.

To check the optional AI service, run `ollama list` and confirm that `qwen3.5:4b` is available, or set `OLLAMA_MODEL` to an existing local model. Start Ollama if needed. The application does not download models.

## Configuration

The root `.env` is for local settings and is ignored by Git. Commit `.env.example` as the safe template. Existing shell environment variables take precedence.

| Variable | Default | Purpose |
| --- | --- | --- |
| `API_PORT` | `3001` | Loopback API port |
| `VITE_API_URL` | `http://127.0.0.1:3001/api` | API URL used by the browser |
| `DATABASE_URL` | `file:./dev.db` | SQLite file relative to `apps/api/prisma` |
| `OLLAMA_BASE_URL` | `http://127.0.0.1:11434` | Backend-only Ollama endpoint |
| `OLLAMA_MODEL` | `qwen3.5:4b` | Existing local model |
| `AI_TIMEOUT_MS` | `60000` | Maximum wait for AI analysis |
| `PATTERN_THRESHOLD` | `3` | Occurrences needed for analysis, minimum 2 |
| `WEB_ORIGIN` | Unset | Optional additional allowed browser origin |

If you change the API port, update `VITE_API_URL` to match. The development browser runs on port 5173. Set `WEB_ORIGIN` if you intentionally use another local origin. Restart the development servers after changing settings.

## Suggested demo

1. In **Playground**, load **Valid Input** and select **Validate form**. Try **Invalid Email** to see an ordinary failure.
2. Load **Unusual Phone Format** and submit it repeatedly until the threshold is reached. The example uses dots as separators.
3. Open **Patterns**, inspect the sanitized metadata and select **Analyze with AI**.
4. In **Recommendations**, compare the current and suggested rules. Expand the evidence and safety checks. Approve a passing proposal or reject it. Blocked proposals cannot be approved.
5. In **Rules**, inspect the version history. Restoring an earlier definition creates a new version and preserves the history.

Repeated demo submissions count as occurrences, not unique users. Model suggestions can vary or be blocked. A previously invalid example may pass after a rule is approved.

## Project layout

```text
apps/
  web/                    React workspace and reusable form hook
  api/                    Express API, validation services and AI integration
    prisma/               SQLite schema, migrations and seed entry
packages/
  validation-core/        Shared deterministic validation logic
  shared-contracts/       Request schemas and shared field definitions
tests/                    Core, API and React tests
scripts/                  Isolated smoke test
docs/                     Guides, architecture and safety notes
output/pdf/               Management presentation
```

The browser talks to the API. The API checks active rules and calls Ollama only for requested analysis. Prisma and SQLite retain rule versions, review decisions, audit events and aggregate metadata. See [architecture](docs/architecture.md) and [validation lifecycle](docs/validation-lifecycle.md) for details.

## Verification

```sh
npm run lint
npm test
npm run build
npm run smoke
# Optional live local AI check
npm run smoke -- --live-ai
```

Tests use an isolated database and a mock AI provider. The smoke test uses temporary loopback services and a separate SQLite database. Live AI may produce a blocked proposal, which is a supported safety outcome. Loopback binding is required for integration and smoke tests.

## Privacy and limitations

Submitted values are processed for validation. Raw values are excluded from analytics and model prompts. The model receives generalized metadata and fixed synthetic examples. Rule proposals are checked with RE2 and regression cases, and activation requires explicit review.

The POC assumes a trusted local workstation and a single reviewer identity. Production use needs authenticated and authorized reviewers, durable audit identities, monitoring, retention controls and broader regression coverage. Format checks do not establish address deliverability, mailbox reachability or promo redemption.

## Documentation

- [Human-friendly POC guide](docs/Intelligent%20Form%20Validation%20AI%20-%20POC%20Guide.md)
- [Management presentation](output/pdf/Intelligent%20Form%20Validation%20AI%20-%20POC%20Presentation.pdf)
- [Local development](docs/local-development.md)
- [API reference](docs/api.md)
- [AI safety](docs/ai-safety.md)
- [Reusable validation hook](docs/reusable-hook.md)
- [Implementation and verification report](docs/implementation-report.md)
