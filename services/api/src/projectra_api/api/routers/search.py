from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from projectra_api.api.deps import WorkspaceContext, get_workspace_context
from projectra_api.core.responses import ok
from projectra_api.db.models import (
    Achievement,
    Note,
    Project,
    Repository,
    Task,
    TechnicalDecision,
)
from projectra_api.db.session import get_db
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(tags=["search"])


@router.get("/search")
async def global_search(
    q: str = Query(min_length=1, max_length=200),
    limit: int = Query(default=20, ge=1, le=50),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Fast workspace-scoped search across projects, tasks, notes, ADRs, repos, and achievements."""
    pattern = f"%{q.strip()}%"
    results: list[dict] = []

    projects = (
        await db.scalars(
            select(Project)
            .where(
                Project.workspace_id == ctx.workspace_id,
                Project.archived_at.is_(None),
                or_(Project.name.ilike(pattern), Project.description.ilike(pattern)),
            )
            .limit(limit)
        )
    ).all()
    for p in projects:
        results.append(
            {
                "type": "project",
                "id": str(p.id),
                "title": p.name,
                "subtitle": f"{p.category} · {p.status}",
                "href": f"/app/projects/{p.id}",
            }
        )

    tasks = (
        await db.scalars(
            select(Task)
            .where(
                Task.workspace_id == ctx.workspace_id,
                Task.archived_at.is_(None),
                or_(Task.title.ilike(pattern), Task.description.ilike(pattern)),
            )
            .limit(limit)
        )
    ).all()
    for t in tasks:
        results.append(
            {
                "type": "task",
                "id": str(t.id),
                "title": t.title,
                "subtitle": f"{t.status} · {t.priority}",
                "href": f"/app/projects/{t.project_id}",
            }
        )

    notes = (
        await db.scalars(
            select(Note)
            .where(
                Note.workspace_id == ctx.workspace_id,
                Note.deleted_at.is_(None),
                or_(Note.title.ilike(pattern), Note.content_md.ilike(pattern)),
            )
            .limit(limit)
        )
    ).all()
    for n in notes:
        results.append(
            {
                "type": "note",
                "id": str(n.id),
                "title": n.title,
                "subtitle": n.visibility,
                "href": "/app/knowledge",
            }
        )

    decisions = (
        await db.scalars(
            select(TechnicalDecision)
            .where(
                TechnicalDecision.workspace_id == ctx.workspace_id,
                or_(
                    TechnicalDecision.title.ilike(pattern),
                    TechnicalDecision.decision.ilike(pattern),
                ),
            )
            .limit(limit)
        )
    ).all()
    for d in decisions:
        results.append(
            {
                "type": "decision",
                "id": str(d.id),
                "title": d.title,
                "subtitle": f"ADR · {d.status}",
                "href": f"/app/projects/{d.project_id}",
            }
        )

    repos = (
        await db.scalars(
            select(Repository)
            .where(
                Repository.workspace_id == ctx.workspace_id,
                or_(Repository.full_name.ilike(pattern), Repository.description.ilike(pattern)),
            )
            .limit(limit)
        )
    ).all()
    for r in repos:
        results.append(
            {
                "type": "repository",
                "id": str(r.id),
                "title": r.full_name,
                "subtitle": r.primary_language or "repo",
                "href": "/app/development/repositories",
            }
        )

    achievements = (
        await db.scalars(
            select(Achievement)
            .where(
                Achievement.workspace_id == ctx.workspace_id,
                or_(Achievement.title.ilike(pattern), Achievement.summary.ilike(pattern)),
            )
            .limit(limit)
        )
    ).all()
    for a in achievements:
        results.append(
            {
                "type": "achievement",
                "id": str(a.id),
                "title": a.title,
                "subtitle": a.status,
                "href": "/app/professional/achievements",
            }
        )

    return ok(results[:limit])
