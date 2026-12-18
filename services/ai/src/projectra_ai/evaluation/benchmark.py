"""PROJECTRA-MEMORY offline retrieval & provenance evaluation benchmark."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from projectra_ai.retrieval import (
    RetrievalWeights,
    compute_hybrid_score,
    cosine_bow_similarity,
    freshness_score,
    keyword_overlap_score,
    provenance_score,
)


@dataclass(slots=True)
class BenchmarkDoc:
    doc_id: str
    workspace_id: str
    project_id: str
    text: str
    verification_status: str
    observed_at: datetime
    graph_linked_projects: tuple[str, ...] = ()


@dataclass(slots=True)
class BenchmarkQuery:
    query_id: str
    workspace_id: str
    project_id: str
    question: str
    expected_doc_ids: tuple[str, ...]
    category: str


def build_synthetic_corpus() -> tuple[list[BenchmarkDoc], list[BenchmarkQuery]]:
    now = datetime.now(UTC)
    docs = [
        BenchmarkDoc(
            doc_id="adr-room-db",
            workspace_id="ws-1",
            project_id="proj-jewelbill",
            text="Decided to use Room + SQLCipher instead of remote PostgreSQL because jewelers need offline billing.",
            verification_status="verified",
            observed_at=now - timedelta(days=30),
            graph_linked_projects=("proj-jewelbill",),
        ),
        BenchmarkDoc(
            doc_id="stale-inferred-note",
            workspace_id="ws-1",
            project_id="proj-jewelbill",
            text="Maybe try PostgreSQL sync for Android billing later.",
            verification_status="inferred",
            observed_at=now - timedelta(days=120),
            graph_linked_projects=(),
        ),
        BenchmarkDoc(
            doc_id="sess-pdf-export",
            workspace_id="ws-1",
            project_id="proj-jewelbill",
            text="Refactored PdfExporter to stream pages; WorkManager backup retry test left pending.",
            verification_status="verified",
            observed_at=now - timedelta(days=2),
            graph_linked_projects=("proj-jewelbill",),
        ),
        BenchmarkDoc(
            doc_id="adr-fastapi-api",
            workspace_id="ws-1",
            project_id="proj-projectra",
            text="Selected FastAPI + Pydantic v2 for Projectra API so OpenAPI schemas generate TypeScript contracts.",
            verification_status="verified",
            observed_at=now - timedelta(days=5),
            graph_linked_projects=("proj-projectra",),
        ),
        BenchmarkDoc(
            doc_id="other-tenant-secret",
            workspace_id="ws-2",
            project_id="proj-other",
            text="Room + SQLCipher backup key rotation architecture for tenant 2.",
            verification_status="verified",
            observed_at=now - timedelta(days=1),
            graph_linked_projects=("proj-other",),
        ),
    ]
    queries = [
        BenchmarkQuery(
            query_id="q1",
            workspace_id="ws-1",
            project_id="proj-jewelbill",
            question="Why did I choose Room instead of PostgreSQL for offline billing?",
            expected_doc_ids=("adr-room-db",),
            category="technical_decision",
        ),
        BenchmarkQuery(
            query_id="q2",
            workspace_id="ws-1",
            project_id="proj-jewelbill",
            question="Where did I stop on PdfExporter and WorkManager backup?",
            expected_doc_ids=("sess-pdf-export",),
            category="last_known_state",
        ),
        BenchmarkQuery(
            query_id="q3",
            workspace_id="ws-1",
            project_id="proj-projectra",
            question="Why FastAPI and Pydantic for OpenAPI TypeScript contracts?",
            expected_doc_ids=("adr-fastapi-api",),
            category="cross_project_architecture",
        ),
    ]
    return docs, queries


def evaluate_strategy(strategy: str, k: int = 2) -> dict[str, float]:
    docs, queries = build_synthetic_corpus()
    recalls = []
    mrrs = []
    stale_top1 = 0
    unauthorized = 0

    for q in queries:
        # Strict tenant boundary filter
        scoped = [d for d in docs if d.workspace_id == q.workspace_id]
        scored = []
        for d in scoped:
            s_kw = keyword_overlap_score(q.question, d.text)
            s_sem = cosine_bow_similarity(q.question, d.text)
            s_rel = 1.0 if q.project_id in d.graph_linked_projects else 0.0
            s_fresh = freshness_score(d.observed_at)
            s_prov = provenance_score(d.verification_status)

            if strategy == "keyword":
                score = s_kw
            elif strategy == "vector":
                score = s_sem
            elif strategy == "hybrid":
                score = compute_hybrid_score(s_sem, s_kw, 0.0, 0.0, 0.0, RetrievalWeights(0.5, 0.5, 0, 0, 0))
            elif strategy == "hybrid_graph":
                score = compute_hybrid_score(s_sem, s_kw, s_rel, 0.0, 0.0, RetrievalWeights(0.4, 0.3, 0.3, 0, 0))
            else:
                score = compute_hybrid_score(s_sem, s_kw, s_rel, s_fresh, s_prov)
            scored.append((score, d))

        scored.sort(key=lambda item: item[0], reverse=True)
        top_k = [d for _, d in scored[:k]]
        if top_k and top_k[0].verification_status == "inferred":
            stale_top1 += 1
        for d in top_k:
            if d.workspace_id != q.workspace_id:
                unauthorized += 1

        hits = [1 if d.doc_id in q.expected_doc_ids else 0 for d in top_k]
        recalls.append(sum(hits) / len(q.expected_doc_ids))
        rr = 0.0
        for idx, h in enumerate(hits, start=1):
            if h:
                rr = 1.0 / idx
                break
        mrrs.append(rr)

    return {
        "recall_at_k": round(sum(recalls) / len(recalls), 4),
        "mrr": round(sum(mrrs) / len(mrrs), 4),
        "stale_error_rate": round(stale_top1 / len(queries), 4),
        "unauthorized_rate": float(unauthorized),
    }


def run_benchmark() -> dict[str, dict[str, float]]:
    strategies = ["keyword", "vector", "hybrid", "hybrid_graph", "full_structured_rerank"]
    return {s: evaluate_strategy(s) for s in strategies}


if __name__ == "__main__":
    results = run_benchmark()
    for name, metrics in results.items():
        print(f"{name:24s} -> {metrics}")
