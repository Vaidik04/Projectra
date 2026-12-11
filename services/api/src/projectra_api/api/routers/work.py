from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Query
from projectra_api.api.deps import WorkspaceContext, get_workspace_context
from projectra_api.core.errors import ApiError
from projectra_api.core.responses import ok
from projectra_api.db.models import (
    ActivityEvent,
    ExternalObject,
    Milestone,
    Project,
    Task,
    TaskDependency,
    TaskExternalLink,
    WorkGraphEdge,
)
from projectra_api.db.session import get_db
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(tags=["work"])


class TaskCreateRequest(BaseModel):
    project_id: uuid.UUID
    milestone_id: uuid.UUID | None = None
    parent_task_id: uuid.UUID | None = None
    title: str = Field(min_length=1, max_length=240)
    description: str = ""
    task_type: str = "feature"
    status: str = "inbox"
    priority: str = "medium"
    due_at: datetime | None = None
    estimated_minutes: int | None = None


class TaskPatchRequest(BaseModel):
    title: str | None = None
    description: str | None = None
    task_type: str | None = None
    status: str | None = None
    priority: str | None = None
    due_at: datetime | None = None
    estimated_minutes: int | None = None
    completion_evidence: str | None = None
    expected_version: int | None = None


class TaskCompleteRequest(BaseModel):
    completion_evidence: str | None = None


class TaskDependencyRequest(BaseModel):
    depends_on_task_id: uuid.UUID


class TaskExternalLinkRequest(BaseModel):
    external_object_id: uuid.UUID
    link_type: str = "implements"


class MilestoneCreateRequest(BaseModel):
    project_id: uuid.UUID
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    due_at: datetime | None = None


class MilestonePatchRequest(BaseModel):
    title: str | None = None
    status: str | None = None
    due_at: datetime | None = None


def _serialize_task(t: Task) -> dict:
    return {
        "id": str(t.id),
        "project_id": str(t.project_id),
        "milestone_id": str(t.milestone_id) if t.milestone_id else None,
        "parent_task_id": str(t.parent_task_id) if t.parent_task_id else None,
        "title": t.title,
        "description": t.description,
        "task_type": t.task_type,
        "status": t.status,
        "priority": t.priority,
        "due_at": t.due_at.isoformat() if t.due_at else None,
        "estimated_minutes": t.estimated_minutes,
        "completion_evidence": t.completion_evidence,
        "completed_at": t.completed_at.isoformat() if t.completed_at else None,
        "version": t.version,
        "created_at": t.created_at.isoformat(),
        "updated_at": t.updated_at.isoformat(),
    }


@router.get("/tasks")
async def list_tasks(
    project_id: uuid.UUID | None = None,
    status: str | None = None,
    limit: int = Query(default=100, ge=1, le=200),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    stmt = (
        select(Task)
        .where(Task.workspace_id == ctx.workspace_id, Task.archived_at.is_(None))
        .order_by(desc(Task.updated_at))
        .limit(limit)
    )
    if project_id:
        stmt = stmt.where(Task.project_id == project_id)
    if status:
        stmt = stmt.where(Task.status == status)
    rows = (await db.scalars(stmt)).all()
    return ok([_serialize_task(t) for t in rows])


@router.post("/tasks", status_code=201)
async def create_task(
    body: TaskCreateRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    proj = await db.scalar(select(Project).where(Project.id == body.project_id, Project.workspace_id == ctx.workspace_id))
    if proj is None:
        raise ApiError("PROJECT_NOT_FOUND", "Project not found in workspace.", status_code=404)

    task = Task(
        workspace_id=ctx.workspace_id,
        project_id=body.project_id,
        milestone_id=body.milestone_id,
        parent_task_id=body.parent_task_id,
        title=body.title,
        description=body.description,
        task_type=body.task_type,
        status=body.status,
        priority=body.priority,
        due_at=body.due_at,
        estimated_minutes=body.estimated_minutes,
    )
    db.add(task)
    await db.flush()

    db.add(
        WorkGraphEdge(
            workspace_id=ctx.workspace_id,
            source_node_type="project",
            source_node_id=str(body.project_id),
            target_node_type="task",
            target_node_id=str(task.id),
            edge_type="contains",
        )
    )
    await db.commit()
    await db.refresh(task)
    return ok(_serialize_task(task))


@router.get("/tasks/{task_id}")
async def get_task(
    task_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    task = await db.scalar(select(Task).where(Task.id == task_id, Task.workspace_id == ctx.workspace_id))
    if task is None:
        raise ApiError("TASK_NOT_FOUND", "Task not found.", status_code=404)
    if body.expected_version is not None and task.version != body.expected_version:
        raise ApiError(
            "VERSION_CONFLICT",
            f"Task version mismatch: expected {body.expected_version}, actual {task.version}.",
            status_code=409,
        )
    return ok(_serialize_task(task))


@router.patch("/tasks/{task_id}")
async def patch_task(
    task_id: uuid.UUID,
    body: TaskPatchRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    task = await db.scalar(select(Task).where(Task.id == task_id, Task.workspace_id == ctx.workspace_id))
    if task is None:
        raise ApiError("TASK_NOT_FOUND", "Task not found.", status_code=404)
    if body.expected_version is not None and task.version != body.expected_version:
        raise ApiError(
            "VERSION_CONFLICT",
            f"Task version mismatch: expected {body.expected_version}, actual {task.version}.",
            status_code=409,
        )

    for field in ["title", "description", "task_type", "status", "priority", "due_at", "estimated_minutes", "completion_evidence"]:
        val = getattr(body, field)
        if val is not None:
            setattr(task, field, val)
    if body.status == "completed" and task.completed_at is None:
        task.completed_at = datetime.now(UTC)
    task.version += 1
    await db.commit()
    await db.refresh(task)
    return ok(_serialize_task(task))


@router.delete("/tasks/{task_id}")
async def delete_task(
    task_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    task = await db.scalar(select(Task).where(Task.id == task_id, Task.workspace_id == ctx.workspace_id))
    if task is None:
        raise ApiError("TASK_NOT_FOUND", "Task not found.", status_code=404)
    if body.expected_version is not None and task.version != body.expected_version:
        raise ApiError(
            "VERSION_CONFLICT",
            f"Task version mismatch: expected {body.expected_version}, actual {task.version}.",
            status_code=409,
        )
    await db.delete(task)
    await db.commit()
    return ok({"deleted": True, "id": str(task_id)})


@router.post("/tasks/{task_id}/complete")
async def complete_task(
    task_id: uuid.UUID,
    body: TaskCompleteRequest | None = None,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    task = await db.scalar(select(Task).where(Task.id == task_id, Task.workspace_id == ctx.workspace_id))
    if task is None:
        raise ApiError("TASK_NOT_FOUND", "Task not found.", status_code=404)
    if body.expected_version is not None and task.version != body.expected_version:
        raise ApiError(
            "VERSION_CONFLICT",
            f"Task version mismatch: expected {body.expected_version}, actual {task.version}.",
            status_code=409,
        )

    now = datetime.now(UTC)
    task.status = "completed"
    task.completed_at = now
    if body and body.completion_evidence:
        task.completion_evidence = body.completion_evidence
    task.version += 1

    db.add(
        ActivityEvent(
            workspace_id=ctx.workspace_id,
            project_id=task.project_id,
            source="projectra",
            event_type="task.completed",
            source_type="task",
            source_id=str(task.id),
            summary=f"Completed task: {task.title}",
            occurred_at=now,
        )
    )
    await db.commit()
    await db.refresh(task)
    return ok(_serialize_task(task))


@router.post("/tasks/{task_id}/dependencies", status_code=201)
async def add_task_dependency(
    task_id: uuid.UUID,
    body: TaskDependencyRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if task_id == body.depends_on_task_id:
        raise ApiError("SELF_DEPENDENCY", "A task cannot depend on itself.", status_code=422)
    t1 = await db.scalar(select(Task).where(Task.id == task_id, Task.workspace_id == ctx.workspace_id))
    t2 = await db.scalar(select(Task).where(Task.id == body.depends_on_task_id, Task.workspace_id == ctx.workspace_id))
    if t1 is None or t2 is None:
        raise ApiError("TASK_NOT_FOUND", "Task not found in workspace.", status_code=404)

    existing = await db.scalar(
        select(TaskDependency).where(
            TaskDependency.task_id == task_id,
            TaskDependency.depends_on_task_id == body.depends_on_task_id,
        )
    )
    if existing is None:
        db.add(TaskDependency(task_id=task_id, depends_on_task_id=body.depends_on_task_id))
        db.add(
            WorkGraphEdge(
                workspace_id=ctx.workspace_id,
                source_node_type="task",
                source_node_id=str(task_id),
                target_node_type="task",
                target_node_id=str(body.depends_on_task_id),
                edge_type="depends_on",
            )
        )
        await db.commit()
    return ok({"task_id": str(task_id), "depends_on_task_id": str(body.depends_on_task_id)})


@router.post("/tasks/{task_id}/external-links", status_code=201)
async def link_task_external_object(
    task_id: uuid.UUID,
    body: TaskExternalLinkRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    task = await db.scalar(select(Task).where(Task.id == task_id, Task.workspace_id == ctx.workspace_id))
    ext = await db.scalar(
        select(ExternalObject).where(
            ExternalObject.id == body.external_object_id,
            ExternalObject.workspace_id == ctx.workspace_id,
        )
    )
    if task is None or ext is None:
        raise ApiError("RESOURCE_NOT_FOUND", "Task or external object not found.", status_code=404)

    link = await db.scalar(
        select(TaskExternalLink).where(
            TaskExternalLink.task_id == task_id,
            TaskExternalLink.external_object_id == body.external_object_id,
        )
    )
    if link is None:
        link = TaskExternalLink(
            task_id=task_id,
            external_object_id=body.external_object_id,
            link_type=body.link_type,
        )
        db.add(link)
        db.add(
            WorkGraphEdge(
                workspace_id=ctx.workspace_id,
                source_node_type="task",
                source_node_id=str(task_id),
                target_node_type="external_object",
                target_node_id=str(body.external_object_id),
                edge_type=body.link_type,
            )
        )
        await db.commit()
    return ok({"id": str(link.id), "task_id": str(task_id), "external_object_id": str(body.external_object_id)})


@router.get("/milestones")
async def list_milestones(
    project_id: uuid.UUID | None = None,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    stmt = select(Milestone).where(Milestone.workspace_id == ctx.workspace_id)
    if project_id:
        stmt = stmt.where(Milestone.project_id == project_id)
    rows = (await db.scalars(stmt)).all()
    return ok(
        [
            {
                "id": str(m.id),
                "project_id": str(m.project_id),
                "title": m.title,
                "status": m.status,
                "due_at": m.due_at.isoformat() if m.due_at else None,
            }
            for m in rows
        ]
    )


@router.post("/milestones", status_code=201)
async def create_milestone(
    body: MilestoneCreateRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    proj = await db.scalar(select(Project).where(Project.id == body.project_id, Project.workspace_id == ctx.workspace_id))
    if proj is None:
        raise ApiError("PROJECT_NOT_FOUND", "Project not found.", status_code=404)
    m = Milestone(
        workspace_id=ctx.workspace_id,
        project_id=body.project_id,
        title=body.title,
        description=body.description,
        due_at=body.due_at,
    )
    db.add(m)
    await db.commit()
    return ok({"id": str(m.id), "project_id": str(m.project_id), "title": m.title, "status": m.status})


@router.patch("/milestones/{milestone_id}")
async def patch_milestone(
    milestone_id: uuid.UUID,
    body: MilestonePatchRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    m = await db.scalar(select(Milestone).where(Milestone.id == milestone_id, Milestone.workspace_id == ctx.workspace_id))
    if m is None:
        raise ApiError("MILESTONE_NOT_FOUND", "Milestone not found.", status_code=404)
    if body.title is not None:
        m.title = body.title
    if body.status is not None:
        m.status = body.status
        if body.status == "completed":
            m.completed_at = datetime.now(UTC)
    if body.due_at is not None:
        m.due_at = body.due_at
    await db.commit()
    return ok({"id": str(m.id), "title": m.title, "status": m.status})
