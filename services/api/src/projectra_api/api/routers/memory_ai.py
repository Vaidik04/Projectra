from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends
from projectra_ai.continuity import build_project_snapshot, build_resume_project_payload
from projectra_ai.llm import synthesize_grounded_answer
from projectra_ai.retrieval import (
    bm25_term_score,
    compute_hybrid_score,
    cosine_bow_similarity,
    freshness_score,
    keyword_overlap_score,
    provenance_score,
    redact_sensitive_tokens,
)
from projectra_api.api.deps import WorkspaceContext, get_workspace_context
from projectra_api.core.errors import ApiError
from projectra_api.core.responses import ok
from projectra_api.db.models import (
    Achievement,
    AssistantAction,
    AssistantConversation,
    AssistantMessage,
    MemoryItem,
    MemorySnapshot,
    Note,
    Project,
    Task,
    TechnicalDecision,
    UsageRecord,
    WorkGraphEdge,
)
from projectra_api.db.session import get_db
from pydantic import BaseModel, Field
from sqlalchemy import desc, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(tags=["memory-and-ai"])

ALLOWED_MUTATING_TOOLS = {"create_task", "create_note", "create_achievement_draft"}


class MemorySearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=500)
    project_id: uuid.UUID | None = None
    limit: int = Field(default=10, ge=1, le=50)


class AssistantQueryRequest(BaseModel):
    project_id: uuid.UUID | None = None
    question: str = Field(min_length=1, max_length=1000)
    mode: str = "project"
    include_sources: bool = True


class AssistantActionProposeRequest(BaseModel):
    project_id: uuid.UUID | None = None
    conversation_id: uuid.UUID | None = None
    action_type: str
    parameters: dict = Field(default_factory=dict)


@router.get("/projects/{project_id}/resume")
async def resume_project(
    project_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    proj = await db.scalar(
        select(Project).where(Project.id == project_id, Project.workspace_id == ctx.workspace_id)
    )
    if proj is None:
        raise ApiError("PROJECT_NOT_FOUND", "Project not found in workspace.", status_code=404)
    payload = await build_resume_project_payload(db, ctx.workspace_id, proj)
    return ok(payload)


@router.get("/projects/{project_id}/memory")
async def get_project_memory(
    project_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    proj = await db.scalar(
        select(Project).where(Project.id == project_id, Project.workspace_id == ctx.workspace_id)
    )
    if proj is None:
        raise ApiError("PROJECT_NOT_FOUND", "Project not found.", status_code=404)
    items = (
        await db.scalars(
            select(MemoryItem)
            .where(MemoryItem.workspace_id == ctx.workspace_id, MemoryItem.project_id == project_id)
            .order_by(desc(MemoryItem.last_verified_at))
        )
    ).all()
    latest_snap = await db.scalar(
        select(MemorySnapshot).where(
            MemorySnapshot.workspace_id == ctx.workspace_id,
            MemorySnapshot.project_id == project_id,
            MemorySnapshot.is_latest.is_(True),
        )
    )
    return ok(
        {
            "snapshot": latest_snap.snapshot_json if latest_snap else None,
            "items": [
                {
                    "id": str(i.id),
                    "memory_type": i.memory_type,
                    "title": i.title,
                    "content": i.content,
                    "verification_status": i.verification_status,
                    "source_type": i.source_type,
                    "source_id": i.source_id,
                    "last_verified_at": i.last_verified_at.isoformat(),
                }
                for i in items
            ],
        }
    )


@router.get("/projects/{project_id}/graph")
async def get_project_work_graph(
    project_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    proj = await db.scalar(
        select(Project).where(Project.id == project_id, Project.workspace_id == ctx.workspace_id)
    )
    if proj is None:
        raise ApiError("PROJECT_NOT_FOUND", "Project not found.", status_code=404)

    edges = (
        await db.scalars(
            select(WorkGraphEdge).where(
                WorkGraphEdge.workspace_id == ctx.workspace_id,
                WorkGraphEdge.superseded_at.is_(None),
                or_(
                    WorkGraphEdge.source_node_id == str(project_id),
                    WorkGraphEdge.target_node_id == str(project_id),
                ),
            )
        )
    ).all()

    nodes: dict[str, dict] = {
        f"project:{project_id}": {"id": str(project_id), "type": "project", "label": proj.name}
    }
    serialized_edges = []
    for e in edges:
        src_key = f"{e.source_node_type}:{e.source_node_id}"
        tgt_key = f"{e.target_node_type}:{e.target_node_id}"
        nodes.setdefault(src_key, {"id": e.source_node_id, "type": e.source_node_type, "label": e.source_node_type})
        nodes.setdefault(tgt_key, {"id": e.target_node_id, "type": e.target_node_type, "label": e.target_node_type})
        serialized_edges.append(
            {
                "id": str(e.id),
                "source": e.source_node_id,
                "target": e.target_node_id,
                "edge_type": e.edge_type,
                "verification_status": e.verification_status,
            }
        )
    return ok({"nodes": list(nodes.values()), "edges": serialized_edges})


@router.post("/memory/projects/{project_id}/refresh")
async def refresh_project_memory(
    project_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    proj = await db.scalar(
        select(Project).where(Project.id == project_id, Project.workspace_id == ctx.workspace_id)
    )
    if proj is None:
        raise ApiError("PROJECT_NOT_FOUND", "Project not found.", status_code=404)
    snap = await build_project_snapshot(db, ctx.workspace_id, project_id)
    return ok({"snapshot_id": str(snap.id), "version": snap.version, "generated_at": snap.generated_at.isoformat()})


@router.get("/memory/snapshots/{snapshot_id}")
async def get_snapshot(
    snapshot_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    snap = await db.scalar(
        select(MemorySnapshot).where(
            MemorySnapshot.id == snapshot_id,
            MemorySnapshot.workspace_id == ctx.workspace_id,
        )
    )
    if snap is None:
        raise ApiError("SNAPSHOT_NOT_FOUND", "Snapshot not found.", status_code=404)
    return ok({"id": str(snap.id), "version": snap.version, "snapshot_json": snap.snapshot_json})


@router.post("/memory/items/{item_id}/verify")
async def verify_memory_item(
    item_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    item = await db.scalar(
        select(MemoryItem).where(MemoryItem.id == item_id, MemoryItem.workspace_id == ctx.workspace_id)
    )
    if item is None:
        raise ApiError("MEMORY_ITEM_NOT_FOUND", "Memory item not found.", status_code=404)
    item.verification_status = "verified"
    item.last_verified_at = datetime.now(UTC)
    await db.commit()
    return ok({"id": str(item.id), "verification_status": item.verification_status})


async def _retrieve_workspace_evidence(
    db: AsyncSession,
    workspace_id: uuid.UUID,
    query: str,
    project_id: uuid.UUID | None,
    limit: int = 8,
) -> list[dict]:
    """Retrieve and rank verified notes, ADRs, tasks, and memory items inside workspace bounds."""
    candidates: list[dict] = []

    note_stmt = select(Note).where(
        Note.workspace_id == workspace_id,
        Note.deleted_at.is_(None),
        Note.visibility == "workspace_cloud",
    )
    if project_id:
        note_stmt = note_stmt.where(Note.project_id == project_id)
    for n in (await db.scalars(note_stmt)).all():
        text = f"{n.title}\n{n.content_md}"
        candidates.append(
            {
                "source_type": "note",
                "source_id": str(n.id),
                "title": n.title,
                "excerpt": redact_sensitive_tokens(n.content_md[:280]),
                "verification_status": "verified",
                "observed_at": n.updated_at,
                "project_match": 1.0 if (project_id and n.project_id == project_id) else 0.3,
                "raw_text": text,
            }
        )

    dec_stmt = select(TechnicalDecision).where(TechnicalDecision.workspace_id == workspace_id)
    if project_id:
        dec_stmt = dec_stmt.where(TechnicalDecision.project_id == project_id)
    for d in (await db.scalars(dec_stmt)).all():
        text = f"{d.title}\n{d.context}\n{d.decision}"
        candidates.append(
            {
                "source_type": "decision",
                "source_id": str(d.id),
                "title": d.title,
                "excerpt": redact_sensitive_tokens(d.decision[:280]),
                "verification_status": "verified" if d.status == "accepted" else "needs_review",
                "observed_at": d.decided_at,
                "project_match": 1.0 if (project_id and d.project_id == project_id) else 0.4,
                "raw_text": text,
            }
        )

    task_stmt = select(Task).where(Task.workspace_id == workspace_id, Task.archived_at.is_(None))
    if project_id:
        task_stmt = task_stmt.where(Task.project_id == project_id)
    for t in (await db.scalars(task_stmt)).all():
        text = f"{t.title}\n{t.description}"
        candidates.append(
            {
                "source_type": "task",
                "source_id": str(t.id),
                "title": t.title,
                "excerpt": redact_sensitive_tokens(t.description[:280] or t.title),
                "verification_status": "verified",
                "observed_at": t.updated_at,
                "project_match": 1.0 if (project_id and t.project_id == project_id) else 0.3,
                "raw_text": text,
            }
        )

    ranked = []
    for c in candidates:
        s_sem = cosine_bow_similarity(query, c["raw_text"])
        s_kw = 0.5 * bm25_term_score(query, c["raw_text"]) + 0.5 * keyword_overlap_score(query, c["raw_text"])
        score = compute_hybrid_score(
            s_semantic=s_sem,
            s_keyword=s_kw,
            s_relationship=c["project_match"],
            s_freshness=freshness_score(c["observed_at"]),
            s_provenance=provenance_score(c["verification_status"]),
        )
        ranked.append((score, c))

    ranked.sort(key=lambda item: item[0], reverse=True)
    return [
        {
            "source_type": c["source_type"],
            "source_id": c["source_id"],
            "title": c["title"],
            "excerpt": c["excerpt"],
            "verification_status": c["verification_status"],
            "score": round(score, 4),
            "observed_at": c["observed_at"].isoformat(),
        }
        for score, c in ranked[:limit]
        if score > 0.05
    ]


@router.post("/memory/search")
async def search_memory(
    body: MemorySearchRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    hits = await _retrieve_workspace_evidence(db, ctx.workspace_id, body.query, body.project_id, body.limit)
    return ok({"query": body.query, "results": hits})


async def _verify_workspace_citations(
    db: AsyncSession,
    workspace_id: uuid.UUID,
    hits: list[dict],
) -> list[dict]:
    """Ensure every cited source exists and belongs to the caller's workspace."""
    verified: list[dict] = []
    for h in hits:
        try:
            src_id = uuid.UUID(h["source_id"])
        except ValueError:
            continue
        src_type = h["source_type"]
        exists = None
        if src_type == "note":
            exists = await db.scalar(
                select(Note.id).where(
                    Note.id == src_id,
                    Note.workspace_id == workspace_id,
                    Note.deleted_at.is_(None),
                )
            )
        elif src_type == "decision":
            exists = await db.scalar(
                select(TechnicalDecision.id).where(
                    TechnicalDecision.id == src_id,
                    TechnicalDecision.workspace_id == workspace_id,
                )
            )
        elif src_type == "task":
            exists = await db.scalar(
                select(Task.id).where(Task.id == src_id, Task.workspace_id == workspace_id)
            )
        if exists is not None:
            verified.append(h)
    return verified


@router.post("/assistant/query")
async def query_assistant(
    body: AssistantQueryRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Grounded workspace Q&A that never fabricates unbacked citations or confidence percentages."""
    raw_hits = await _retrieve_workspace_evidence(db, ctx.workspace_id, body.question, body.project_id, limit=5)
    hits = await _verify_workspace_citations(db, ctx.workspace_id, raw_hits)

    if hits:
        answer = await synthesize_grounded_answer(body.question, hits)
        confidence = {
            "level": "high" if len(hits) >= 2 and hits[0]["score"] >= 0.3 else "medium",
            "reason": f"Grounded in {len(hits)} verified workspace source(s).",
        }
    else:
        answer = "No verified records in your workspace directly answer this question yet."
        confidence = {
            "level": "low",
            "reason": "No matching notes, technical decisions, or tasks were found.",
        }

    conv = AssistantConversation(
        workspace_id=ctx.workspace_id,
        project_id=body.project_id,
        mode=body.mode,
        title=body.question[:120],
    )
    db.add(conv)
    await db.flush()
    db.add(AssistantMessage(conversation_id=conv.id, role="user", content=body.question))
    db.add(
        AssistantMessage(
            conversation_id=conv.id,
            role="assistant",
            content=answer,
            citations_json=hits if body.include_sources else [],
            confidence_json=confidence,
        )
    )
    now = datetime.now(UTC)
    db.add(
        UsageRecord(
            workspace_id=ctx.workspace_id,
            metric_name="ai_query",
            quantity=1,
            period_start=now.replace(day=1, hour=0, minute=0, second=0, microsecond=0),
            period_end=now,
        )
    )
    await db.commit()

    return ok(
        {
            "conversation_id": str(conv.id),
            "answer": answer,
            "confidence": confidence,
            "sources": [
                {"type": h["source_type"], "id": h["source_id"], "title": h["title"]}
                for h in hits
            ]
            if body.include_sources
            else [],
        }
    )


@router.get("/assistant/conversations")
async def list_conversations(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    rows = (
        await db.scalars(
            select(AssistantConversation)
            .where(AssistantConversation.workspace_id == ctx.workspace_id)
            .order_by(desc(AssistantConversation.created_at))
            .limit(30)
        )
    ).all()
    return ok(
        [{"id": str(c.id), "mode": c.mode, "title": c.title, "created_at": c.created_at.isoformat()} for c in rows]
    )


@router.post("/assistant/actions", status_code=201)
async def propose_assistant_action(
    body: AssistantActionProposeRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if body.action_type not in ALLOWED_MUTATING_TOOLS:
        raise ApiError(
            "TOOL_NOT_ALLOWED",
            f"Action '{body.action_type}' is not an allowed assistant tool.",
            status_code=403,
        )
    action = AssistantAction(
        workspace_id=ctx.workspace_id,
        project_id=body.project_id,
        conversation_id=body.conversation_id,
        action_type=body.action_type,
        parameters_json=body.parameters,
        status="pending",
    )
    db.add(action)
    await db.commit()
    return ok(
        {
            "id": str(action.id),
            "action_type": action.action_type,
            "parameters": action.parameters_json,
            "status": action.status,
            "requires_approval": True,
        }
    )


@router.post("/assistant/actions/{action_id}/approve")
async def approve_assistant_action(
    action_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    action = await db.scalar(
        select(AssistantAction).where(
            AssistantAction.id == action_id,
            AssistantAction.workspace_id == ctx.workspace_id,
        )
    )
    if action is None:
        raise ApiError("ACTION_NOT_FOUND", "Assistant action not found.", status_code=404)
    if action.status != "pending":
        raise ApiError("ACTION_ALREADY_PROCESSED", "Action has already been executed or rejected.", status_code=409)

    params = action.parameters_json
    created_id: str | None = None

    if action.action_type == "create_task":
        if not action.project_id:
            raise ApiError("PROJECT_REQUIRED", "project_id is required to create a task.", status_code=422)
        t = Task(
            workspace_id=ctx.workspace_id,
            project_id=action.project_id,
            title=str(params.get("title", "Untitled Task"))[:240],
            description=str(params.get("description", "")),
            priority=str(params.get("priority", "medium")),
        )
        db.add(t)
        await db.flush()
        created_id = str(t.id)
    elif action.action_type == "create_note":
        n = Note(
            workspace_id=ctx.workspace_id,
            project_id=action.project_id,
            title=str(params.get("title", "Assistant Note"))[:240],
            content_md=str(params.get("content_md", "")),
        )
        db.add(n)
        await db.flush()
        created_id = str(n.id)
    elif action.action_type == "create_achievement_draft":
        a = Achievement(
            workspace_id=ctx.workspace_id,
            project_id=action.project_id,
            title=str(params.get("title", "Draft Achievement"))[:240],
            summary=str(params.get("summary", "")),
            status="draft",
        )
        db.add(a)
        await db.flush()
        created_id = str(a.id)

    action.status = "executed"
    action.approved_by = ctx.user_id
    action.executed_at = datetime.now(UTC)
    await db.commit()
    return ok({"id": str(action.id), "status": action.status, "created_resource_id": created_id})
