# Architecture Decision Records (ADRs)

## ADR-01: Authentication & Workspace Isolation
- Web sessions use Supabase Auth with PKCE and `HttpOnly`, `SameSite=Lax`, `Secure` cookies (RFC 10017 BFF pattern) or verified short-lived JWTs.
- VS Code desktop companion uses a pairing code exchange (`POST /api/v1/devices/pair/init` -> `approve` -> `exchange`) and stores short-lived device credentials in `ExtensionContext.secrets`.
- `workspace_id` is always resolved server-side from the authenticated actor (`user_id` or `device_id`). Client-supplied tenant IDs are never trusted for authorization.

## ADR-02: Contract-First OpenAPI Pipeline
- FastAPI Pydantic v2 schemas are the canonical source of truth for `/api/v1`.
- `scripts/export_openapi.py` emits `packages/contracts/openapi.json` without needing live DB/Redis connections.
- `packages/contracts` and `packages/sdk` expose shared TypeScript types and a typed client used by both `apps/web` and `apps/vscode-extension`.

## ADR-03: Relational Work Graph in PostgreSQL
- Projectra 1.0 stores the Personal Work Graph in `work_graph_edges` inside PostgreSQL rather than operating a separate graph database.
- Bounded recursive/hop queries and incremental `memory_snapshots` keep `Resume Project` latency predictable.

## ADR-04: Deterministic-First 4-Layer Memory
- Layer 1 (Immutable Event Journal) -> Layer 2 (Structured State & Snapshots) -> Layer 3 (Semantic Knowledge via `pgvector` + FTS) -> Layer 4 (Local VS Code Outbox).
- Routine commits and webhook updates are processed deterministically. LLMs are never invoked per commit.
- Every memory item carries `verification_status` (`verified` vs `inferred`), `source_type`, `source_id`, and `last_verified_at`.

## ADR-05: Source-of-Truth & Conflict Resolution
- External GitHub issues/PRs live in `external_objects` and link explicitly via `task_external_links` rather than duplicating into native tasks.
- Commits and events are immutable; GitHub status wins for external objects; native tasks and notes use version checks; snapshots are rebuildable.
