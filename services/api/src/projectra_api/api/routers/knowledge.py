from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Query
from projectra_ai.chunking import chunk_markdown
from projectra_ai.retrieval import redact_sensitive_tokens
from projectra_api.api.deps import WorkspaceContext, get_workspace_context
from projectra_api.core.errors import ApiError
from projectra_api.core.responses import ok
from projectra_api.db.models import (
    ActivityEvent,
    MemoryChunk,
    Note,
    NoteVersion,
    Project,
    TechnicalDecision,
    WorkGraphEdge,
)
from projectra_api.db.session import get_db
from pydantic import BaseModel, Field
from sqlalchemy import delete, desc, select
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(tags=["knowledge"])


class NoteCreateRequest(BaseModel):
    project_id: uuid.UUID | None = None
    title: str = Field(min_length=1, max_length=240)
    content_md: str = ""
    tags: list[str] = Field(default_factory=list)
    visibility: str = "workspace_cloud"


class NotePatchRequest(BaseModel):
    title: str | None = None
    content_md: str | None = None
    tags: list[str] | None = None
    visibility: str | None = None


class DecisionCreateRequest(BaseModel):
    project_id: uuid.UUID
    title: str = Field(min_length=1, max_length=240)
    context: str = Field(min_length=1)
    decision: str = Field(min_length=1)
    consequences: str = ""
    status: str = "accepted"


class DecisionPatchRequest(BaseModel):
    status: str | None = None
    consequences: str | None = None
    superseded_by_id: uuid.UUID | None = None


def _serialize_note(n: Note) -> dict:
    return {
        "id": str(n.id),
        "project_id": str(n.project_id) if n.project_id else None,
        "title": n.title,
        "content_md": n.content_md,
        "tags": n.tags_json,
        "visibility": n.visibility,
        "version": n.version,
        "created_at": n.created_at.isoformat(),
        "updated_at": n.updated_at.isoformat(),
    }


def _serialize_decision(d: TechnicalDecision) -> dict:
    return {
        "id": str(d.id),
        "project_id": str(d.project_id),
        "title": d.title,
        "context": d.context,
        "decision": d.decision,
        "consequences": d.consequences,
        "status": d.status,
        "decided_at": d.decided_at.isoformat(),
        "superseded_by_id": str(d.superseded_by_id) if d.superseded_by_id else None,
    }


@router.get("/notes")
async def list_notes(
    project_id: uuid.UUID | None = None,
    limit: int = Query(default=50, ge=1, le=100),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    stmt = (
        select(Note)
        .where(Note.workspace_id == ctx.workspace_id, Note.deleted_at.is_(None))
        .order_by(desc(Note.updated_at))
        .limit(limit)
    )
    if project_id:
        stmt = stmt.where(Note.project_id == project_id)
    rows = (await db.scalars(stmt)).all()
    return ok([_serialize_note(n) for n in rows])


@router.post("/notes", status_code=201)
async def create_note(
    body: NoteCreateRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if body.project_id:
        proj = await db.scalar(select(Project).where(Project.id == body.project_id, Project.workspace_id == ctx.workspace_id))
        if proj is None:
            raise ApiError("PROJECT_NOT_FOUND", "Project not found in workspace.", status_code=404)

    note = Note(
        workspace_id=ctx.workspace_id,
        project_id=body.project_id,
        title=body.title,
        content_md=body.content_md,
        tags_json=body.tags,
        visibility=body.visibility,
    )
    db.add(note)
    await db.flush()
    db.add(NoteVersion(note_id=note.id, version=1, content_md=note.content_md))

    if note.visibility == "workspace_cloud":
        for idx, chunk in enumerate(chunk_markdown(redact_sensitive_tokens(f"{note.title}\n\n{note.content_md}"))):
            db.add(
                MemoryChunk(
                    workspace_id=ctx.workspace_id,
                    project_id=note.project_id,
                    note_id=note.id,
                    chunk_index=idx,
                    content=chunk,
                )
            )

    if body.project_id:
        db.add(
            WorkGraphEdge(
                workspace_id=ctx.workspace_id,
                source_node_type="note",
                source_node_id=str(note.id),
                target_node_type="project",
                target_node_id=str(body.project_id),
                edge_type="documents",
            )
        )
    await db.commit()
    await db.refresh(note)
    return ok(_serialize_note(note))


@router.patch("/notes/{note_id}")
async def patch_note(
    note_id: uuid.UUID,
    body: NotePatchRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    note = await db.scalar(
        select(Note).where(Note.id == note_id, Note.workspace_id == ctx.workspace_id, Note.deleted_at.is_(None))
    )
    if note is None:
        raise ApiError("NOTE_NOT_FOUND", "Note not found.", status_code=404)

    if body.title is not None:
        note.title = body.title
    if body.tags is not None:
        note.tags_json = body.tags
    if body.visibility is not None:
        note.visibility = body.visibility
    if body.content_md is not None and body.content_md != note.content_md:
        note.content_md = body.content_md
        note.version += 1
        db.add(NoteVersion(note_id=note.id, version=note.version, content_md=note.content_md))

    await db.execute(delete(MemoryChunk).where(MemoryChunk.note_id == note.id))
    if note.visibility == "workspace_cloud":
        for idx, chunk in enumerate(chunk_markdown(redact_sensitive_tokens(f"{note.title}\n\n{note.content_md}"))):
            db.add(
                MemoryChunk(
                    workspace_id=ctx.workspace_id,
                    project_id=note.project_id,
                    note_id=note.id,
                    chunk_index=idx,
                    content=chunk,
                )
            )

    await db.commit()
    await db.refresh(note)
    return ok(_serialize_note(note))


@router.delete("/notes/{note_id}")
async def delete_note(
    note_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    note = await db.scalar(select(Note).where(Note.id == note_id, Note.workspace_id == ctx.workspace_id))
    if note is None:
        raise ApiError("NOTE_NOT_FOUND", "Note not found.", status_code=404)
    note.deleted_at = datetime.now(UTC)
    await db.execute(delete(MemoryChunk).where(MemoryChunk.note_id == note.id))
    await db.commit()
    return ok({"deleted": True, "id": str(note_id)})


@router.get("/decisions")
async def list_decisions(
    project_id: uuid.UUID | None = None,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    stmt = (
        select(TechnicalDecision)
        .where(TechnicalDecision.workspace_id == ctx.workspace_id)
        .order_by(desc(TechnicalDecision.decided_at))
    )
    if project_id:
        stmt = stmt.where(TechnicalDecision.project_id == project_id)
    rows = (await db.scalars(stmt)).all()
    return ok([_serialize_decision(d) for d in rows])


@router.post("/decisions", status_code=201)
async def create_decision(
    body: DecisionCreateRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    proj = await db.scalar(select(Project).where(Project.id == body.project_id, Project.workspace_id == ctx.workspace_id))
    if proj is None:
        raise ApiError("PROJECT_NOT_FOUND", "Project not found in workspace.", status_code=404)

    now = datetime.now(UTC)
    dec = TechnicalDecision(
        workspace_id=ctx.workspace_id,
        project_id=body.project_id,
        title=body.title,
        context=body.context,
        decision=body.decision,
        consequences=body.consequences,
        status=body.status,
        decided_at=now,
    )
    db.add(dec)
    await db.flush()

    db.add(
        ActivityEvent(
            workspace_id=ctx.workspace_id,
            project_id=body.project_id,
            source="projectra",
            event_type="decision.recorded",
            source_type="decision",
            source_id=str(dec.id),
            summary=f"Recorded ADR: {dec.title}",
            occurred_at=now,
        )
    )
    db.add(
        WorkGraphEdge(
            workspace_id=ctx.workspace_id,
            source_node_type="decision",
            source_node_id=str(dec.id),
            target_node_type="project",
            target_node_id=str(body.project_id),
            edge_type="documents",
        )
    )
    await db.commit()
    await db.refresh(dec)
    return ok(_serialize_decision(dec))


@router.patch("/decisions/{decision_id}")
async def patch_decision(
    decision_id: uuid.UUID,
    body: DecisionPatchRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    dec = await db.scalar(
        select(TechnicalDecision).where(
            TechnicalDecision.id == decision_id,
            TechnicalDecision.workspace_id == ctx.workspace_id,
        )
    )
    if dec is None:
        raise ApiError("DECISION_NOT_FOUND", "Decision not found.", status_code=404)

    if body.status is not None:
        dec.status = body.status
    if body.consequences is not None:
        dec.consequences = body.consequences
    if body.superseded_by_id is not None:
        dec.superseded_by_id = body.superseded_by_id
        dec.status = "superseded"
        db.add(
            WorkGraphEdge(
                workspace_id=ctx.workspace_id,
                source_node_type="decision",
                source_node_id=str(body.superseded_by_id),
                target_node_type="decision",
                target_node_id=str(dec.id),
                edge_type="supersedes",
            )
        )
    await db.commit()
    await db.refresh(dec)
    return ok(_serialize_decision(dec))
