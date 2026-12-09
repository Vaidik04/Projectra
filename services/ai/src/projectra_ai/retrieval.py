from __future__ import annotations

import math
import re
from collections import Counter
from dataclasses import dataclass
from datetime import UTC, datetime

SECRET_PATTERNS = [
    re.compile(r"gh[pousr]_[A-Za-z0-9_]{20,}"),
    re.compile(r"sk-[A-Za-z0-9]{20,}"),
    re.compile(r"AKIA[0-9A-Z]{16}"),
    re.compile(r"(?i)(bearer\s+)[A-Za-z0-9\-._~+/]+=*"),
]


def redact_sensitive_tokens(text: str) -> str:
    """Strip common API tokens/secrets before indexing or passing to an LLM."""
    cleaned = text
    for pat in SECRET_PATTERNS:
        cleaned = pat.sub("[REDACTED_SECRET]", cleaned)
    return cleaned


def wrap_untrusted_data(source_label: str, raw_text: str) -> str:
    """Isolate external repository/issue text so prompts cannot hijack tool permissions."""
    safe_text = redact_sensitive_tokens(raw_text).replace("</untrusted_data>", "&lt;/untrusted_data&gt;")
    return f'<untrusted_data source="{source_label}">\n{safe_text}\n</untrusted_data>'


def _tokenize(text: str) -> list[str]:
    return re.findall(r"[a-z0-9_]+", text.lower())


def cosine_bow_similarity(query: str, document: str) -> float:
    q_tokens = Counter(_tokenize(query))
    d_tokens = Counter(_tokenize(document))
    if not q_tokens or not d_tokens:
        return 0.0
    shared = set(q_tokens) & set(d_tokens)
    dot = sum(q_tokens[t] * d_tokens[t] for t in shared)
    norm_q = math.sqrt(sum(v * v for v in q_tokens.values()))
    norm_d = math.sqrt(sum(v * v for v in d_tokens.values()))
    if norm_q == 0.0 or norm_d == 0.0:
        return 0.0
    return dot / (norm_q * norm_d)


def keyword_overlap_score(query: str, document: str) -> float:
    q_set = set(_tokenize(query))
    d_set = set(_tokenize(document))
    if not q_set:
        return 0.0
    return len(q_set & d_set) / len(q_set)


def freshness_score(observed_at: datetime, now: datetime | None = None) -> float:
    ref = now or datetime.now(UTC)
    obs = observed_at.replace(tzinfo=UTC) if observed_at.tzinfo is None else observed_at
    age_days = max(0.0, (ref - obs).total_seconds() / 86400.0)
    return math.exp(-age_days / 60.0)


def provenance_score(verification_status: str) -> float:
    return {
        "verified": 1.0,
        "needs_review": 0.65,
        "inferred": 0.45,
        "disputed": 0.1,
    }.get(verification_status, 0.5)


@dataclass(slots=True)
class RetrievalWeights:
    semantic: float = 0.35
    keyword: float = 0.25
    relationship: float = 0.20
    freshness: float = 0.10
    provenance: float = 0.10


def compute_hybrid_score(
    s_semantic: float,
    s_keyword: float,
    s_relationship: float,
    s_freshness: float,
    s_provenance: float,
    weights: RetrievalWeights | None = None,
) -> float:
    w = weights or RetrievalWeights()
    return (
        w.semantic * s_semantic
        + w.keyword * s_keyword
        + w.relationship * s_relationship
        + w.freshness * s_freshness
        + w.provenance * s_provenance
    )
