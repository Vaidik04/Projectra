# Projectra

Projectra is a personal developer operating system built around one practical problem: **if you step away from a project for a month, you shouldn't have to spend half a day figuring out where you left off.**

Most of us juggle four or five active things at once—a mobile app, a backend service, an open-source package, a half-written research prototype. The context ends up scattered across GitHub PRs, local branches, half-baked notes, and decisions you only remember making at 1 AM. Projectra pulls those threads into one personal work graph so you can manage your work, reconstruct your last verified state in seconds, and turn real shipped progress into credible portfolio evidence.

It does **not** try to replace GitHub, VS Code, or your note-taking habits. It sits quietly underneath them as a single source-backed memory layer.

---

## What Projectra 1.0 Actually Does

- **Project Continuity (`Resume Project`)**: Reconstructs what you were last working on, what changed in GitHub since your last session, open tasks, and relevant architectural decisions—each backed by links to the underlying commit, issue, PR, or session.
- **Project Universe**: Multi-repository mapping (one project can span frontend, backend, and mobile repos; shared libraries can link to multiple projects) with a non-linear 7-stage lifecycle (`idea` → `planning` → `building` → `testing` → `launch` → `maintenance` → `archived`).
- **Universal Work Manager**: Native tasks with dependencies and subtasks, plus explicit `task_external_links` to GitHub issues and PRs—so imported issues stay tied to GitHub rather than turning into stale duplicates.
- **GitHub App Integration**: Read-only GitHub App connector with 1-hour installation token refresh, constant-time HMAC webhook verification, `X-GitHub-Delivery` deduplication, rate-limit backoff, and discrete repository health signals (no made-up `93/100` vanity scores).
- **VS Code Desktop Companion**: Lightweight sidebar + 10 command-palette actions, device pairing via `SecretStorage`, Workspace Trust awareness, and an append-only offline outbox that never collects file contents, terminal output, or keystrokes.
- **4-Layer Memory & Scoped AI**: Immutable event journal → structured project snapshots → `pgvector` + FTS hybrid search → local workspace outbox. AI answers are citation-checked, and write actions require explicit user approval.
- **Professional Identity**: Verified achievements linked to PRs, releases, and sessions, plus structured portfolio/resume drafts and manual-approval content drafts.

---

## Architecture at a Glance

```text
apps/
  web/                Next.js App Router, Tailwind CSS, React Flow (5-zone developer shell)
  vscode-extension/   Desktop Node.js companion bundled with esbuild
services/
  api/                FastAPI (/api/v1) modular monolith + Pydantic v2 + OpenAPI generator
  worker/             Celery + Redis workers (webhooks, GitHub sync, snapshots, exports)
  ai/                 Hybrid retriever, citation guard, prompt-injection isolation, eval suite
packages/
  contracts/          Generated OpenAPI JSON & TypeScript types
  sdk/                Typed fetch client shared by web & VS Code extension
  design-system/      Shared navy/teal design tokens
database/
  migrations/         Alembic SQL migrations (PostgreSQL 16 + pgvector)
  policies/           Row-Level Security (RLS) policies
```

### Core Engineering Principles
1. **Deterministic first**: Routine commits and webhook events never trigger LLM calls. Snapshots and timeline updates are built deterministically; AI runs only when asked.
2. **Strict source-of-truth boundaries**: GitHub owns issues and PR states; Projectra owns personal tasks, decisions, and evidence links. AI-inferred notes are explicitly marked `inferred` until verified.
3. **Tenant isolation in depth**: Every workspace-owned table enforces PostgreSQL Row-Level Security *and* server-side `WorkspaceContext` checks—never trusting client-supplied tenant IDs.

---

## Local Development

### Prerequisites
- **Node.js 22+** and **pnpm 9+**
- **Python 3.12+**
- **Docker** (for PostgreSQL 16 with `pgvector`, Redis, and MinIO/S3)

### 1. Quickstart without Docker (SQLite)
If you just want to explore the app locally right away:
```bash
python -m venv .venv
# Windows: .venv\Scripts\activate | macOS/Linux: source .venv/bin/activate
pip install -e "services/api[dev]" -e "services/ai"
pip install --no-deps -e "services/worker"
python database/seeds/seed_dev.py
pnpm install && pnpm build
```
Then start the API (`uvicorn projectra_api.main:app --port 8000`) and web app (`pnpm --filter @projectra/web start`) and sign in with `vaidik@projectra.dev` / `projectra-dev-123`.

### 2. Full Stack with Docker (PostgreSQL 16 + `pgvector` + Redis + MinIO)
```bash
cp .env.example .env
docker compose -f infrastructure/docker/docker-compose.yml up -d
alembic -c database/alembic.ini upgrade head
```

### 3. Connect GitHub App & VS Code Companion
- **GitHub App**: Create a read-only GitHub App (`Metadata`, `Issues`, `Pull requests`, `Checks`, `Contents`) with callback `http://localhost:8000/api/v1/connections/github/callback` and webhook `/api/v1/webhooks/github`, then set `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_PRIVATE_KEY_PEM`, and `GITHUB_WEBHOOK_SECRET` in `.env`.
- **VS Code Companion**: Open `apps/vscode-extension` in VS Code and press `F5`, then run **`PROJECTRA: Connect Account`** and approve the pairing code in **Settings → Privacy & Devices**.

### 5. Run tests & evaluations
```bash
# Backend + AI + RLS + Webhook replay suite
pytest

# PROJECTRA-MEMORY offline retrieval benchmark
python -m projectra_ai.evaluation.benchmark

# Frontend & Extension typecheck + build
pnpm typecheck && pnpm build
```

---

## Project Status & Roadmap

- **1.0 (Current)**: Core workspace, multi-repo projects, GitHub App + sync recovery, VS Code desktop companion, 4-layer memory & `Resume Project`, scoped AI + approvals, evidence-backed achievements, privacy export/deletion.
- **1.5**: Interactive React Flow Work Graph canvas, Calendar & Focus views, Skills & Learning tracking.
- **2.0**: Hosted public portfolio pages, authorized LinkedIn/Dev.to draft publishing, P2 connectors (WakaTime, Vercel, Notion, Figma).
- **3.0**: `vscode.dev` web extension bundle, additional IDE companions, and MCP server interoperability.

---

## Security & Privacy

Projectra handles private repository metadata, technical decisions, and local session activity. See [SECURITY.md](SECURITY.md) for our threat model, token encryption architecture, GitHub webhook HMAC verification, and data deletion guarantees.
