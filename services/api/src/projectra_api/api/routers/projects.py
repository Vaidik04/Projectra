from __future__ import annotations

import re
import uuid
from datetime import date, datetime

from fastapi import APIRouter, Depends, Query
from projectra_api.api.deps import WorkspaceContext, get_workspace_context
from projectra_api.core.errors import ApiError
from projectra_api.core.responses import ok
from projectra_api.db.models import (
    ActivityEvent,
    Milestone,
    Project,
    ProjectGoal,
    ProjectLink,
    ProjectRepository,
    Repository,
    Task,
    TechnicalDecision,
    WorkGraphEdge,
)
from projectra_api.db.session import get_db
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix="/projects", tags=["projects"])

VALID_STATUSES = {"idea", "planning", "building", "testing", "launch", "maintenance", "archived"}


class ProjectCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    description: str = ""
    category: str = "web"
    status: str = "planning"
    priority: str = "medium"
    start_date: date | None = None
    target_date: date | None = None
    technology_stack: list[str] = Field(default_factory=list)
    goals: list[str] = Field(default_factory=list)
    ai_instructions: str | None = None


class ProjectPatchRequest(BaseModel):
    name: str | None = None
    description: str | None = None
    category: str | None = None
    status: str | None = None
    priority: str | None = None
    start_date: date | None = None
    target_date: date | None = None
    technology_stack: list[str] | None = None
    ai_instructions: str | None = None
    expected_version: int | None = None


class LinkRepoRequest(BaseModel):
    repository_id: uuid.UUID
    relationship_type: str = "primary"


class ProjectLinkCreateRequest(BaseModel):
    url: str
    title: str
    link_type: str = "documentation"


class ProjectGoalCreateRequest(BaseModel):
    title: str
    outcome_metric: str | None = None
    target_date: date | None = None


def _serialize_project(p: Project) -> dict:
    return {
        "id": str(p.id),
        "name": p.name,
        "slug": p.slug,
        "description": p.description,
        "category": p.category,
        "status": p.status,
        "priority": p.priority,
        "start_date": p.start_date.isoformat() if p.start_date else None,
        "target_date": p.target_date.isoformat() if p.target_date else None,
        "technology_stack": p.tech_stack_json,
        "ai_instructions": p.ai_instructions,
        "version": p.version,
        "created_at": p.created_at.isoformat(),
        "updated_at": p.updated_at.isoformat(),
    }


def _slugify(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "project"


async def _get_owned_project(db: AsyncSession, workspace_id: uuid.UUID, project_id: uuid.UUID) -> Project:
    proj = await db.scalar(
        select(Project).where(
            Project.id == project_id,
            Project.workspace_id == workspace_id,
            Project.archived_at.is_(None),
        )
    )
    if proj is None:
        raise ApiError("PROJECT_NOT_FOUND", "Project not found in this workspace.", status_code=404)
    return proj


@router.get("")
async def list_projects(
    status: str | None = None,
    category: str | None = None,
    cursor: str | None = None,
    limit: int = Query(default=50, ge=1, le=100),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    stmt = (
        select(Project)
        .where(Project.workspace_id == ctx.workspace_id, Project.archived_at.is_(None))
        .order_by(desc(Project.updated_at), desc(Project.id))
    )
    if status:
        stmt = stmt.where(Project.status == status)
    if category:
        stmt = stmt.where(Project.category == category)
    if cursor:
        try:
            cursor_dt, cursor_id = cursor.split("|", 1)
            dt_val = datetime.fromisoformat(cursor_dt)
            id_val = uuid.UUID(cursor_id)
            stmt = stmt.where(
                (Project.updated_at < dt_val)
                | ((Project.updated_at == dt_val) & (Project.id < id_val))
            )
        except ValueError as exc:
            raise ApiError("INVALID_CURSOR", "Malformed pagination cursor.", status_code=400) from exc

    rows = (await db.scalars(stmt.limit(limit + 1))).all()
    has_more = len(rows) > limit
    page = rows[:limit]
    next_cursor = f"{page[-1].updated_at.isoformat()}|{page[-1].id}" if has_more and page else None
    return ok([_serialize_project(p) for p in page], next_cursor=next_cursor)


@router.post("", status_code=201)
async def create_project(
    body: ProjectCreateRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if body.status not in VALID_STATUSES:
        raise ApiError("INVALID_STATUS", f"Status must be one of {sorted(VALID_STATUSES)}.", status_code=422)

    base_slug = _slugify(body.name)
    slug = base_slug
    existing = await db.scalar(select(Project).where(Project.workspace_id == ctx.workspace_id, Project.slug == slug))
    if existing is not None:
        slug = f"{base_slug}-{str(uuid.uuid4())[:6]}"

    proj = Project(
        workspace_id=ctx.workspace_id,
        name=body.name,
        slug=slug,
        description=body.description,
        category=body.category,
        status=body.status,
        priority=body.priority,
        start_date=body.start_date,
        target_date=body.target_date,
        tech_stack_json=body.technology_stack,
        ai_instructions=body.ai_instructions,
    )
    db.add(proj)
    await db.flush()

    for idx, goal_title in enumerate(body.goals):
        db.add(ProjectGoal(project_id=proj.id, title=goal_title, position=idx))

    db.add(
        WorkGraphEdge(
            workspace_id=ctx.workspace_id,
            source_node_type="developer",
            source_node_id=str(ctx.user_id),
            target_node_type="project",
            target_node_id=str(proj.id),
            edge_type="owns",
        )
    )
    await db.commit()
    await db.refresh(proj)
    return ok(_serialize_project(proj))


@router.get("/{project_id}")
async def get_project(
    project_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    proj = await _get_owned_project(db, ctx.workspace_id, project_id)
    return ok(_serialize_project(proj))


@router.patch("/{project_id}")
async def patch_project(
    project_id: uuid.UUID,
    body: ProjectPatchRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    proj = await _get_owned_project(db, ctx.workspace_id, project_id)
    if body.expected_version is not None and proj.version != body.expected_version:
        raise ApiError(
            "VERSION_CONFLICT",
            f"Project version mismatch: expected {body.expected_version}, actual {proj.version}.",
            status_code=409,
        )
    if body.status is not None and body.status not in VALID_STATUSES:
        raise ApiError("INVALID_STATUS", f"Status must be one of {sorted(VALID_STATUSES)}.", status_code=422)

    for field, attr in [
        ("name", "name"),
        ("description", "description"),
        ("category", "category"),
        ("status", "status"),
        ("priority", "priority"),
        ("start_date", "start_date"),
        ("target_date", "target_date"),
        ("technology_stack", "tech_stack_json"),
        ("ai_instructions", "ai_instructions"),
    ]:
        val = getattr(body, field)
        if val is not None:
            setattr(proj, attr, val)

    proj.version += 1
    await db.commit()
    await db.refresh(proj)
    return ok(_serialize_project(proj))


@router.delete("/{project_id}")
async def delete_project(
    project_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    proj = await _get_owned_project(db, ctx.workspace_id, project_id)
    await db.delete(proj)
    await db.commit()
    return ok({"deleted": True, "id": str(project_id)})


@router.get("/{project_id}/overview")
async def get_project_overview(
    project_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    proj = await _get_owned_project(db, ctx.workspace_id, project_id)
    goals = (await db.scalars(select(ProjectGoal).where(ProjectGoal.project_id == proj.id))).all()
    milestones = (await db.scalars(select(Milestone).where(Milestone.project_id == proj.id))).all()
    tasks = (await db.scalars(select(Task).where(Task.project_id == proj.id, Task.archived_at.is_(None)))).all()
    decisions = (await db.scalars(select(TechnicalDecision).where(TechnicalDecision.project_id == proj.id))).all()
    repo_links = (
        await db.execute(
            select(Repository, ProjectRepository.relationship_type)
            .join(ProjectRepository, ProjectRepository.repository_id == Repository.id)
            .where(ProjectRepository.project_id == proj.id)
        )
    ).all()

    return ok(
        {
            "project": _serialize_project(proj),
            "goals": [{"id": str(g.id), "title": g.title, "status": g.status} for g in goals],
            "milestones": [{"id": str(m.id), "title": m.title, "status": m.status} for m in milestones],
            "task_counts": {
                "total": len(tasks),
                "completed": sum(1 for t in tasks if t.status == "completed"),
                "blocked": sum(1 for t in tasks if t.status == "blocked"),
            },
            "decision_count": len(decisions),
            "repositories": [
                {
                    "id": str(repo.id),
                    "full_name": repo.full_name,
                    "primary_language": repo.primary_language,
                    "relationship_type": rel_type,
                }
                for repo, rel_type in repo_links
            ],
        }
    )


@router.get("/{project_id}/repositories")
async def list_project_repositories(
    project_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    await _get_owned_project(db, ctx.workspace_id, project_id)
    rows = (
        await db.execute(
            select(Repository, ProjectRepository)
            .join(ProjectRepository, ProjectRepository.repository_id == Repository.id)
            .where(ProjectRepository.project_id == project_id)
        )
    ).all()
    return ok(
        [
            {
                "id": str(repo.id),
                "full_name": repo.full_name,
                "default_branch": repo.default_branch,
                "visibility": repo.visibility,
                "primary_language": repo.primary_language,
                "relationship_type": link.relationship_type,
                "confirmed_by_user": link.confirmed_by_user,
            }
            for repo, link in rows
        ]
    )


@router.post("/{project_id}/repositories", status_code=201)
async def link_project_repository(
    project_id: uuid.UUID,
    body: LinkRepoRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    await _get_owned_project(db, ctx.workspace_id, project_id)
    repo = await db.scalar(
        select(Repository).where(Repository.id == body.repository_id, Repository.workspace_id == ctx.workspace_id)
    )
    if repo is None:
        raise ApiError("REPOSITORY_NOT_FOUND", "Repository not found in workspace.", status_code=404)

    existing = await db.scalar(
        select(ProjectRepository).where(
            ProjectRepository.project_id == project_id,
            ProjectRepository.repository_id == body.repository_id,
        )
    )
    if existing is None:
        existing = ProjectRepository(
            project_id=project_id,
            repository_id=body.repository_id,
            relationship_type=body.relationship_type,
            confirmed_by_user=True,
        )
        db.add(existing)
        db.add(
            WorkGraphEdge(
                workspace_id=ctx.workspace_id,
                source_node_type="project",
                source_node_id=str(project_id),
                target_node_type="repository",
                target_node_id=str(body.repository_id),
                edge_type="contains",
            )
        )
        await db.commit()
    return ok({"project_id": str(project_id), "repository_id": str(body.repository_id), "relationship_type": existing.relationship_type})


@router.delete("/{project_id}/repositories/{repository_id}")
async def unlink_project_repository(
    project_id: uuid.UUID,
    repository_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    await _get_owned_project(db, ctx.workspace_id, project_id)
    link = await db.scalar(
        select(ProjectRepository).where(
            ProjectRepository.project_id == project_id,
            ProjectRepository.repository_id == repository_id,
        )
    )
    if link is not None:
        await db.delete(link)
        await db.commit()
    return ok({"unlinked": True})


@router.get("/{project_id}/links")
async def list_project_links(
    project_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    await _get_owned_project(db, ctx.workspace_id, project_id)
    links = (await db.scalars(select(ProjectLink).where(ProjectLink.project_id == project_id))).all()
    return ok([{"id": str(x.id), "url": x.url, "title": x.title, "link_type": x.link_type} for x in links])


@router.post("/{project_id}/links", status_code=201)
async def create_project_link(
    project_id: uuid.UUID,
    body: ProjectLinkCreateRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    await _get_owned_project(db, ctx.workspace_id, project_id)
    link = ProjectLink(project_id=project_id, url=body.url, title=body.title, link_type=body.link_type)
    db.add(link)
    await db.commit()
    return ok({"id": str(link.id), "url": link.url, "title": link.title, "link_type": link.link_type})


@router.get("/{project_id}/goals")
async def list_project_goals(
    project_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    await _get_owned_project(db, ctx.workspace_id, project_id)
    goals = (await db.scalars(select(ProjectGoal).where(ProjectGoal.project_id == project_id))).all()
    return ok([{"id": str(g.id), "title": g.title, "outcome_metric": g.outcome_metric, "status": g.status} for g in goals])


@router.post("/{project_id}/goals", status_code=201)
async def create_project_goal(
    project_id: uuid.UUID,
    body: ProjectGoalCreateRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    await _get_owned_project(db, ctx.workspace_id, project_id)
    goal = ProjectGoal(project_id=project_id, title=body.title, outcome_metric=body.outcome_metric, target_date=body.target_date)
    db.add(goal)
    await db.commit()
    return ok({"id": str(goal.id), "title": goal.title, "status": goal.status})


@router.get("/{project_id}/timeline")
async def get_project_timeline(
    project_id: uuid.UUID,
    limit: int = Query(default=50, ge=1, le=200),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    await _get_owned_project(db, ctx.workspace_id, project_id)
    events = (
        await db.scalars(
            select(ActivityEvent)
            .where(ActivityEvent.workspace_id == ctx.workspace_id, ActivityEvent.project_id == project_id)
            .order_by(desc(ActivityEvent.occurred_at))
            .limit(limit)
        )
    ).all()
    return ok(
        [
            {
                "id": str(e.id),
                "source": e.source,
                "event_type": e.event_type,
                "summary": e.summary,
                "source_type": e.source_type,
                "source_id": e.source_id,
                "source_url": e.source_url,
                "occurred_at": e.occurred_at.isoformat(),
            }
            for e in events
        ]
    )
