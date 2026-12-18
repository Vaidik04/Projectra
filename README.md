# Projectra

Every developer knows the feeling: you pause a side project for a month to focus on something else, and when you finally come back to it, you spend the first two hours piecing together old branches, half-finished tasks, and why you chose one library over another.

**Projectra** is a personal developer operating system built to solve that exact problem. It connects your GitHub repositories, VS Code sessions, tasks, notes, and architectural decisions into one personal work graph—so you can pick up any project in seconds and turn real shipped work into verifiable career evidence.

It doesn't try to replace GitHub, VS Code, or your editor. It runs quietly underneath them as your personal memory layer.

---

## Why I Built It This Way

Most productivity tools fail developers for two reasons: they demand constant manual upkeep, or they mistake raw activity (like commit counts) for actual progress. Projectra follows three rules instead:

1. **Deterministic first**: Routine commits and webhook events never burn LLM tokens. Project timelines and continuity snapshots are built deterministically from real events; AI only runs when you ask a question or request a draft.
2. **Source-of-truth boundaries**: GitHub owns issues and PR states. Projectra owns your personal tasks, technical decisions, and evidence links. AI-inferred notes are explicitly tagged `inferred` until you verify them.
3. **Zero creepy telemetry**: The VS Code companion tracks workspace identity, branch names, and session timestamps. It never collects file contents, terminal output, screenshots, or keystrokes, and `local_only_ref` notes never leave your workspace index.

---

## What's Inside

```text
apps/
  web/                Next.js App Router + Tailwind + React Flow (5-zone developer shell)
  vscode-extension/   Desktop Node.js companion (SecretStorage, Workspace Trust, offline outbox)
services/
  api/                FastAPI (/api/v1) modular monolith + Pydantic v2 + OpenAPI generator
  worker/             Celery + Redis workers (webhooks, GitHub backfill, snapshots, exports)
  ai/                 BM25 + semantic hybrid retriever, citation verifier, PROJECTRA-MEMORY eval
packages/
  contracts/          Generated OpenAPI JSON & TypeScript types
  sdk/                Typed fetch client shared by web & VS Code extension
database/
  migrations/         Alembic SQL migrations (PostgreSQL 16 + pgvector)
  policies/           Row-Level Security (RLS) policies
```

---

## Running Locally

### Quickstart (No Docker, SQLite)
If you want to explore the app right away on your machine:

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate | macOS/Linux: source .venv/bin/activate
pip install -e "services/api[dev]" -e "services/ai"
pip install --no-deps -e "services/worker"

python database/seeds/seed_dev.py
pnpm install && pnpm build
```

Start the API and web app in two terminals:

```bash
# Terminal 1 — FastAPI (:8000)
uvicorn projectra_api.main:app --reload --host 127.0.0.1 --port 8000

# Terminal 2 — Next.js (:3000)
# PowerShell: $env:NEXT_PUBLIC_API_URL="http://127.0.0.1:8000"
# bash/zsh:   export NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
pnpm --filter @projectra/web dev
```

Open `http://localhost:3000` and sign in with the seeded demo account (`vaidik@projectra.dev` / `projectra-dev-123`), or create your own workspace at `/signup`.

### Full Stack (Docker: PostgreSQL 16 + `pgvector` + Redis + MinIO)

```bash
cp .env.example .env
docker compose -f infrastructure/docker/docker-compose.yml up -d
alembic -c database/alembic.ini upgrade head
psql "$DATABASE_SYNC_URL" -f database/policies/rls_policies.sql
celery -A projectra_worker.celery_app worker --loglevel=info
```

---

## Deploying to Vercel

Projectra includes a multi-service [vercel.json](vercel.json) (`web` on Next.js + `api` on FastAPI):

1. Provision a PostgreSQL 16 database with `pgvector` (e.g., Supabase or Neon) and run `alembic upgrade head` + `database/policies/rls_policies.sql`.
2. Import the repo at [vercel.com/new](https://vercel.com/new) and set your environment variables (`DATABASE_URL`, `DATABASE_SYNC_URL`, `JWT_SECRET`, `ENCRYPTION_MASTER_KEY`, plus optional `GEMINI_API_KEY` or `OPENAI_API_KEY`).
3. To test the Vercel multi-service routing locally on one port, run `npx vercel dev`.

*(If you prefer hosting FastAPI + Celery separately on Render, Railway, or Fly.io, set Vercel's Root Directory to `apps/web` and add `NEXT_PUBLIC_API_URL` pointing to your backend URL.)*

---

## GitHub App & VS Code Companion

- **GitHub App**: Register a read-only GitHub App (`Metadata`, `Issues`, `Pull requests`, `Checks`, `Contents`) with callback `/api/v1/connections/github/callback` and webhook `/api/v1/webhooks/github`, then set `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_PRIVATE_KEY_PEM`, and `GITHUB_WEBHOOK_SECRET`.
- **VS Code Companion**: Open `apps/vscode-extension` in VS Code and press `F5`, run **`PROJECTRA: Connect Account`**, and approve the pairing code in **Settings → Privacy & Devices**.

---

## Tests & Memory Evaluation

```bash
ruff check services/ tests/
pytest -v
python -m projectra_ai.evaluation.benchmark
pnpm typecheck && pnpm test && pnpm build
```

See [SECURITY.md](SECURITY.md) for the threat model, token encryption details, webhook HMAC verification, and workspace export/deletion guarantees.
