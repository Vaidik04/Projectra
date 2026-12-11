from __future__ import annotations


def chunk_markdown(text: str, max_chars: int = 800, overlap: int = 120) -> list[str]:
    """Split Markdown notes/ADRs into bounded overlapping chunks for retrieval indexing."""
    cleaned = text.strip()
    if not cleaned:
        return []
    if len(cleaned) <= max_chars:
        return [cleaned]

    chunks: list[str] = []
    start = 0
    step = max(1, max_chars - overlap)
    while start < len(cleaned):
        end = min(len(cleaned), start + max_chars)
        if end < len(cleaned):
            newline_pos = cleaned.rfind("\n", start, end)
            if newline_pos > start + max_chars // 2:
                end = newline_pos
        chunks.append(cleaned[start:end].strip())
        if end >= len(cleaned):
            break
        start += step
    return [c for c in chunks if c]
