# Projectra Architecture & Engineering Notes

## 1. System Overview

Projectra uses a **modular monolith** (`services/api`) paired with asynchronous workers (`services/worker`) and a dedicated memory/retrieval package (`services/ai`).

Why a modular monolith?
- Cross-module queries (e.g., linking a GitHub PR to a native task, an ADR, and a verified achievement) happen in a single ACID PostgreSQL transaction without distributed sagas.
- Heavy or bursty workloads (webhook bursts, repository backfill, embedding generation, ZIP data exports) are offloaded to Celery workers backed by Redis.

## 2. Source-of-Truth Boundaries

| Domain | Authoritative System | Projectra's Role |
| :--- | :--- | :--- |
| Source code, branches, commits | Git provider (GitHub) | Read-only metadata & activity references |
| GitHub Issues & PRs | GitHub | Normalized `external_objects` + explicit `task_external_links` |
| Personal project records & lifecycle | Projectra | Canonical store |
| Native tasks & dependencies | Projectra | Canonical store |
| Technical decisions (ADRs) & notes | Projectra (or local-only ref) | Versioned store with provenance |
| Professional achievements & evidence | Projectra | Canonical store linked to verified source IDs |

## 3. 4-Layer Memory Model

1. **Event Journal (`activity_events`, `external_events`, `session_events`)**: Immutable record of what happened and when.
2. **Structured Project Memory (`technical_decisions`, `memory_items`, `memory_snapshots`)**: Derived current state, open blockers, and verified facts.
3. **Semantic Knowledge (`memory_chunks`)**: Hybrid `pgvector` + PostgreSQL `tsvector` chunks for approved content.
4. **Local Memory (VS Code Outbox)**: Pending session events and private notes kept on the developer's machine until synced.

## 4. Relational Work Graph

Instead of introducing a separate graph database in v1.0, relationships between the 14 core node types (`developer`, `project`, `repository`, `commit`, `issue`, `pull_request`, `task`, `release`, `document`, `decision`, `session`, `skill`, `achievement`, `publication`) live in `work_graph_edges` inside PostgreSQL. Bounded 1–2 hop traversals power both `Resume Project` context expansion and the interactive Work Graph UI.
