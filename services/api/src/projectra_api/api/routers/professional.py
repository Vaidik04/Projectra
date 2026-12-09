from __future__ import annotations

import re
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from projectra_api.api.deps import WorkspaceContext, get_workspace_context
from projectra_api.core.errors import ApiError
from projectra_api.core.responses import ok
from projectra_api.db.models import (
    Achievement,
    AchievementEvidence,
    ActivityEvent,
    ContentDraft,
    PortfolioEntry,
    Project,
    Session,
    Task,
    TechnicalDecision,
    WorkGraphEdge,
)
from projectra_api.db.session import get_db

router = APIRouter(tags=["professional-identity"])


class AchievementCreateRequest(BaseModel):
    project_id: uuid.UUID | None = None
    title: str = Field(min_length=1, max_length=240)
    summary: str = Field(min_length=1)
    impact_metrics: dict = Field(default_factory=dict)
    status: str = "draft"


class AchievementPatchRequest(BaseModel):
    title: str | None = None
    summary: str | None = None
    status: str | None = None


class EvidenceCreateRequest(BaseModel):
    evidence_type: str
    source_type: str
    source_id: str
    external_url: str = ""
    excerpt: str = ""


class PortfolioEntryCreateRequest(BaseModel):
    project_id: uuid.UUID | None = None
    title: str = Field(min_length=1, max_length=240)
    summary_md: str = ""
    architecture_md: str = ""
    technology_stack: list[str] = Field(default_factory=list)
    links: dict = Field(default_factory=dict)


class ContentDraftCreateRequest(BaseModel):
    project_id: uuid.UUID | None = None
    achievement_id: uuid.UUID | None = None
    channel: str = "linkedin"
    title: str = Field(min_length=1, max_length=240)
    body_md: str = Field(min_length=1)
    evidence_refs: list[dict] = Field(default_factory=list)


class ContentDraftPatchRequest(BaseModel):
    title: str | None = None
    body_md: str | None = None


@router.get("/achievements")
async def list_achievements(
    project_id: uuid.UUID | None = None,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    stmt = (
        select(Achievement)
        .where(Achievement.workspace_id == ctx.workspace_id)
        .order_by(desc(Achievement.achieved_at))
    )
    if project_id:
        stmt = stmt.where(Achievement.project_id == project_id)
    rows = (await db.scalars(stmt)).all()

    results = []
    for a in rows:
        ev = (
            await db.scalars(select(AchievementEvidence).where(AchievementEvidence.achievement_id == a.id))
        ).all()
        results.append(
            {
                "id": str(a.id),
                "project_id": str(a.project_id) if a.project_id else None,
                "title": a.title,
                "summary": a.summary,
                "impact_metrics": a.impact_metrics_json,
                "status": a.status,
                "achieved_at": a.achieved_at.isoformat(),
                "evidence": [
                    {
                        "id": str(e.id),
                        "evidence_type": e.evidence_type,
                        "source_type": e.source_type,
                        "source_id": e.source_id,
                        "external_url": e.external_url,
                        "excerpt": e.excerpt,
                    }
                    for e in ev
                ],
            }
        )
    return ok(results)


@router.post("/achievements", status_code=201)
async def create_achievement(
    body: AchievementCreateRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    ach = Achievement(
        workspace_id=ctx.workspace_id,
        project_id=body.project_id,
        title=body.title,
        summary=body.summary,
        impact_metrics_json=body.impact_metrics,
        status=body.status,
    )
    db.add(ach)
    await db.commit()
    return ok({"id": str(ach.id), "title": ach.title, "status": ach.status})


@router.patch("/achievements/{achievement_id}")
async def patch_achievement(
    achievement_id: uuid.UUID,
    body: AchievementPatchRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    ach = await db.scalar(
        select(Achievement).where(Achievement.id == achievement_id, Achievement.workspace_id == ctx.workspace_id)
    )
    if ach is None:
        raise ApiError("ACHIEVEMENT_NOT_FOUND", "Achievement not found.", status_code=404)
    if body.title is not None:
        ach.title = body.title
    if body.summary is not None:
        ach.summary = body.summary
    if body.status is not None:
        ach.status = body.status
    await db.commit()
    return ok({"id": str(ach.id), "title": ach.title, "status": ach.status})


@router.post("/achievements/{achievement_id}/evidence", status_code=201)
async def attach_achievement_evidence(
    achievement_id: uuid.UUID,
    body: EvidenceCreateRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    ach = await db.scalar(
        select(Achievement).where(Achievement.id == achievement_id, Achievement.workspace_id == ctx.workspace_id)
    )
    if ach is None:
        raise ApiError("ACHIEVEMENT_NOT_FOUND", "Achievement not found.", status_code=404)

    ev = AchievementEvidence(
        achievement_id=ach.id,
        evidence_type=body.evidence_type,
        source_type=body.source_type,
        source_id=body.source_id,
        external_url=body.external_url,
        excerpt=body.excerpt,
    )
    db.add(ev)
    db.add(
        WorkGraphEdge(
            workspace_id=ctx.workspace_id,
            source_node_type="achievement",
            source_node_id=str(ach.id),
            target_node_type=body.source_type,
            target_node_id=body.source_id,
            edge_type="verified_by",
        )
    )
    ach.status = "verified"
    await db.commit()
    return ok({"id": str(ev.id), "achievement_id": str(ach.id), "status": ach.status})


@router.get("/portfolio")
async def list_portfolio_entries(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    rows = (
        await db.scalars(
            select(PortfolioEntry)
            .where(PortfolioEntry.workspace_id == ctx.workspace_id)
            .order_by(desc(PortfolioEntry.updated_at))
        )
    ).all()
    return ok(
        [
            {
                "id": str(e.id),
                "project_id": str(e.project_id) if e.project_id else None,
                "title": e.title,
                "slug": e.slug,
                "summary_md": e.summary_md,
                "architecture_md": e.architecture_md,
                "technology_stack": e.tech_stack_json,
                "publication_status": e.publication_status,
            }
            for e in rows
        ]
    )


@router.post("/portfolio/entries", status_code=201)
async def create_portfolio_entry(
    body: PortfolioEntryCreateRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    slug = re.sub(r"[^a-z0-9]+", "-", body.title.lower()).strip("-") or str(uuid.uuid4())[:8]
    entry = PortfolioEntry(
        workspace_id=ctx.workspace_id,
        project_id=body.project_id,
        title=body.title,
        slug=slug,
        summary_md=body.summary_md,
        architecture_md=body.architecture_md,
        tech_stack_json=body.technology_stack,
        links_json=body.links,
    )
    db.add(entry)
    await db.commit()
    return ok({"id": str(entry.id), "title": entry.title, "slug": entry.slug, "publication_status": entry.publication_status})


@router.get("/content/drafts")
async def list_content_drafts(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    rows = (
        await db.scalars(
            select(ContentDraft)
            .where(ContentDraft.workspace_id == ctx.workspace_id)
            .order_by(desc(ContentDraft.updated_at))
        )
    ).all()
    return ok(
        [
            {
                "id": str(d.id),
                "channel": d.channel,
                "title": d.title,
                "body_md": d.body_md,
                "evidence_refs": d.evidence_refs_json,
                "status": d.status,
                "approved_at": d.approved_at.isoformat() if d.approved_at else None,
            }
            for d in rows
        ]
    )


@router.post("/content/drafts", status_code=201)
async def create_content_draft(
    body: ContentDraftCreateRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    draft = ContentDraft(
        workspace_id=ctx.workspace_id,
        project_id=body.project_id,
        achievement_id=body.achievement_id,
        channel=body.channel,
        title=body.title,
        body_md=body.body_md,
        evidence_refs_json=body.evidence_refs,
        status="draft",
    )
    db.add(draft)
    await db.commit()
    return ok({"id": str(draft.id), "title": draft.title, "status": draft.status})


@router.patch("/content/drafts/{draft_id}")
async def patch_content_draft(
    draft_id: uuid.UUID,
    body: ContentDraftPatchRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    draft = await db.scalar(
        select(ContentDraft).where(ContentDraft.id == draft_id, ContentDraft.workspace_id == ctx.workspace_id)
    )
    if draft is None:
        raise ApiError("DRAFT_NOT_FOUND", "Content draft not found.", status_code=404)
    if body.title is not None:
        draft.title = body.title
    if body.body_md is not None:
        draft.body_md = body.body_md
    await db.commit()
    return ok({"id": str(draft.id), "title": draft.title, "status": draft.status})


@router.post("/content/drafts/{draft_id}/approve")
async def approve_content_draft(
    draft_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    draft = await db.scalar(
        select(ContentDraft).where(ContentDraft.id == draft_id, ContentDraft.workspace_id == ctx.workspace_id)
    )
    if draft is None:
        raise ApiError("DRAFT_NOT_FOUND", "Content draft not found.", status_code=404)
    draft.status = "approved"
    draft.approved_at = datetime.now(UTC)
    await db.commit()
    return ok({"id": str(draft.id), "status": draft.status, "approved_at": draft.approved_at.isoformat()})


@router.get("/reports/weekly")
async def get_weekly_review(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Non-judgmental weekly review of verified progress, open blockers, and candidate achievements."""
    since = datetime.now(UTC) - timedelta(days=7)

    events = (
        await db.scalars(
            select(ActivityEvent).where(
                ActivityEvent.workspace_id == ctx.workspace_id,
                ActivityEvent.occurred_at >= since,
            )
        )
    ).all()
    completed_tasks = (
        await db.scalars(
            select(Task).where(
                Task.workspace_id == ctx.workspace_id,
                Task.completed_at >= since,
            )
        )
    ).all()
    blocked_tasks = (
        await db.scalars(
            select(Task).where(Task.workspace_id == ctx.workspace_id, Task.status == "blocked")
        )
    ).all()
    decisions = (
        await db.scalars(
            select(TechnicalDecision).where(
                TechnicalDecision.workspace_id == ctx.workspace_id,
                TechnicalDecision.decided_at >= since,
            )
        )
    ).all()
    sessions = (
        await db.scalars(
            select(Session).where(Session.workspace_id == ctx.workspace_id, Session.started_at >= since)
        )
    ).all()
    projects = (
        await db.scalars(select(Project).where(Project.workspace_id == ctx.workspace_id, Project.archived_at.is_(None)))
    ).all()

    active_project_ids = {str(e.project_id) for e in events if e.project_id}
    return ok(
        {
            "window_days": 7,
            "weekly_active_projects_with_verified_progress": len(active_project_ids),
            "total_projects": len(projects),
            "tasks_completed": [{"id": str(t.id), "title": t.title} for t in completed_tasks],
            "blocked_tasks": [{"id": str(t.id), "title": t.title} for t in blocked_tasks],
            "decisions_recorded": [{"id": str(d.id), "title": d.title} for d in decisions],
            "sessions_recorded": len(sessions),
        }
    )
