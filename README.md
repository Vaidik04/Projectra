# Projectra

Your work, connected. Your progress, remembered. Your achievements, evidenced.

Projectra is a personal developer operating system. If you juggle multiple side projects, client repos, research prototypes, and open-source packages across GitHub, VS Code, and scattered markdown notes, you already know the tax of context switching: you come back to a repo after three weeks and spend an hour reconstructing what you were doing, why you picked a library, and what still needs to ship.

Projectra isn't another Jira clone or a generic note-taking app. It sits as a thin, provenance-aware layer across the tools you already use so you can:

1. **Manage** multi-repo projects and native tasks alongside linked GitHub issues/PRs (without duplicating them).
2. **Remember** where you stopped via **Resume Project**—reconstructing your last verified state, open blockers, and past architecture decisions with clickable links back to the original commits, sessions, or notes.
3. **Connect** everything in a relational **Personal Work Graph** stored directly in PostgreSQL.
4. **Demonstrate** your actual shipped work as verified achievements, portfolio case studies, and approval-gated content drafts.

---

## How the repo is laid out

```text
projectra/
├── apps/
│   ├── web/                 # Next.js (App Router), Tailwind, shadcn-style UI, Work Graph
│   └── vscode-extension/    # Desktop VS Code companion (esbuild, SecretStorage, offline outbox)
├── services/
│   ├── api/                 # FastAPI modular monolith (/api/v1) + OpenAPI generator
│   ├── worker/              # Celery background jobs (webhooks, sync recovery, snapshots, exports)
│   └── ai/                  # 4-layer memory engine, hybrid retrieval, PROJECTRA-MEMORY benchmark
├── packages/
│   ├── contracts/           # Generated OpenAPI JSON & TypeScript types
│   ├── sdk/                 # Typed fetch client shared by web and VS Code
│   ├── design-system/       # Deep navy & teal tokens, typography, status semantics
│   ├── ui/                  # Shared React UI primitives
│   └── config/              # Shared TypeScript & ESLint configs
├── database/
│   ├── migrations/          # SQL migrations (Wave 1 core + Wave 2 extensions)
│   ├── policies/            # PostgreSQL Row-Level Security (RLS) policies
│   └── seeds/               # Local development seed data
├── infrastructure/
│   └── docker/              # Postgres (pgvector), Redis, MinIO compose stack
├── docs/                    # Architecture notes, threat model, and runbooks
└── scripts/                 # OpenAPI export, local checks, and evaluation helpers
```

---

## Core engineering principles

- **Source-of-truth boundaries**: GitHub owns issues, PRs, and code. Projectra owns your personal project metadata, native tasks, decisions, and career evidence. Linking a task to a GitHub issue keeps an explicit reference rather than silently copying it.
- **Verified vs. inferred**: An AI summary is never treated as an authoritative event. Every memory item and `Resume Project` suggestion distinguishes `verified` facts (backed by a commit, session, task, or note) from `inferred` suggestions.
- **Deterministic first, LLM second**: Routine GitHub webhooks and IDE session heartbeats update PostgreSQL state deterministically. LLMs only run when synthesis is genuinely needed (e.g., `Resume Project`, Q&A, or generating a portfolio draft).
- **Conservative local privacy**: The VS Code extension tracks workspace/repo identity, branch, and session timing by default. It never reads file contents, terminal output, keystrokes, or screenshots.

---

## Running it locally

### Prerequisites

- **Node.js 20+** (tested on Node 24) and `npm`
- **Python 3.9+**
- Optional for full infrastructure: **Docker** (PostgreSQL + `pgvector`, Redis, MinIO). For quick local dev and tests, the API also runs cleanly against SQLite with Celery eager mode enabled.

### 1. Start backing services (optional with Docker)

```bash
docker compose -f infrastructure/docker/docker-compose.yml up -d
```

### 2. Backend API & AI tests

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -e "services/api[dev]" -e "services/ai" -e "services/worker"

uvicorn app.main:app --app-dir services/api --reload --port 8000
```

Run the backend test suite and the `PROJECTRA-MEMORY` retrieval benchmark:

```bash
pytest services/api/tests services/ai/tests
python services/ai/evaluation/benchmark.py
```

### 3. Web App & VS Code Extension

```bash
npm install
npm run dev --workspace=apps/web
```

To bundle the VS Code extension:

```bash
npm run build --workspace=apps/vscode-extension
```

---

## Documentation

- [Architecture & ADRs](docs/architecture.md)
- [Security & Privacy Model](SECURITY.md)
- [API & Contract Pipeline](scripts/export_openapi.py)
