from __future__ import annotations

import uuid
from datetime import UTC, datetime

from projectra_api.db.models import (
    ActivityEvent,
    ExternalObject,
    MemorySnapshot,
    MemorySource,
    Project,
    ProjectRepository,
    Session,
    Task,
    TechnicalDecision,
)
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession


async def build_project_snapshot(
    db: AsyncSession,
    workspace_id: uuid.UUID,
    project_id: uuid.UUID,
) -> MemorySnapshot:
    """Deterministically reconstruct and persist the latest verified project state."""
    now = datetime.now(UTC)
    latest_existing = await db.scalar(
        select(MemorySnapshot)
        .where(MemorySnapshot.project_id == project_id, MemorySnapshot.is_latest.is_(True))
    )
    next_version = (latest_existing.version + 1) if latest_existing else 1
    if latest_existing:
        latest_existing.is_latest = False

    sessions = (
        await db.scalars(
            select(Session)
            .where(Session.workspace_id == workspace_id, Session.project_id == project_id)
            .order_by(desc(Session.started_at))
            .limit(5)
        )
    ).all()

    open_tasks = (
        await db.scalars(
            select(Task)
            .where(
                Task.workspace_id == workspace_id,
                Task.project_id == project_id,
                Task.status != "completed",
                Task.archived_at.is_(None),
            )
            .order_by(desc(Task.updated_at))
            .limit(10)
        )
    ).all()

    decisions = (
        await db.scalars(
            select(TechnicalDecision)
            .where(
                TechnicalDecision.workspace_id == workspace_id,
                TechnicalDecision.project_id == project_id,
                TechnicalDecision.status != "superseded",
            )
            .order_by(desc(TechnicalDecision.decided_at))
            .limit(5)
        )
    ).all()

    repo_ids = (
        await db.scalars(select(ProjectRepository.repository_id).where(ProjectRepository.project_id == project_id))
    ).all()

    ext_changes = []
    if repo_ids:
        ext_objs = (
            await db.scalars(
                select(ExternalObject)
                .where(ExternalObject.workspace_id == workspace_id, ExternalObject.repository_id.in_(repo_ids))
                .order_by(desc(ExternalObject.updated_at))
                .limit(10)
            )
        ).all()
        ext_changes = [
            {
                "id": str(o.id),
                "type": o.object_type,
                "title": o.title,
                "state": o.state,
                "url": o.url,
                "updated_at": o.updated_at.isoformat(),
            }
            for o in ext_objs
        ]

    latest_activity = await db.scalar(
        select(ActivityEvent)
        .where(ActivityEvent.workspace_id == workspace_id, ActivityEvent.project_id == project_id)
        .order_by(desc(ActivityEvent.occurred_at))
        .limit(1)
    )

    last_verified_at = latest_activity.occurred_at if latest_activity else None
    snapshot_payload = {
        "last_session": (
            {
                "id": str(sessions[0].id),
                "branch_name": sessions[0].branch_name,
                "summary_text": sessions[0].summary_text,
                "started_at": sessions[0].started_at.isoformat(),
                "ended_at": sessions[0].ended_at.isoformat() if sessions[0].ended_at else None,
            }
            if sessions
            else None
        ),
        "open_tasks": [
            {"id": str(t.id), "title": t.title, "priority": t.priority, "status": t.status}
            for t in open_tasks
        ],
        "key_decisions": [
            {
                "id": str(d.id),
                "title": d.title,
                "decision": d.decision,
                "decided_at": d.decided_at.isoformat(),
            }
            for d in decisions
        ],
        "external_changes": ext_changes,
    }

    snap = MemorySnapshot(
        workspace_id=workspace_id,
        project_id=project_id,
        version=next_version,
        snapshot_json=snapshot_payload,
        last_verified_activity_at=last_verified_at,
        generated_at=now,
        is_latest=True,
    )
    db.add(snap)
    await db.flush()

    for s in sessions[:2]:
        db.add(
            MemorySource(
                snapshot_id=snap.id,
                source_type="session",
                source_id=str(s.id),
                source_occurred_at=s.started_at,
            )
        )
    for d in decisions:
        db.add(
            MemorySource(
                snapshot_id=snap.id,
                source_type="decision",
                source_id=str(d.id),
                source_occurred_at=d.decided_at,
            )
        )
    await db.commit()
    await db.refresh(snap)
    return snap


async def build_resume_project_payload(
    db: AsyncSession,
    workspace_id: uuid.UUID,
    project: Project,
) -> dict:
    """Flagship Resume Project response answering the 5 continuity questions with citations."""
    snap = await build_project_snapshot(db, workspace_id, project.id)
    data = snap.snapshot_json
    now = datetime.now(UTC)

    last_verified = snap.last_verified_activity_at
    if last_verified is not None:
        lv = last_verified.replace(tzinfo=UTC) if last_verified.tzinfo is None else last_verified
        days_stale = max(0, (now - lv).days)
        freshness_status = "fresh" if days_stale <= 3 else f"stale_{days_stale}d"
    else:
        days_stale = None
        freshness_status = "no_recorded_activity"

    last_session = data.get("last_session")
    open_tasks = data.get("open_tasks", [])
    key_decisions = data.get("key_decisions", [])
    ext_changes = data.get("external_changes", [])

    if last_session and last_session.get("summary_text"):
        doing_summary = last_session["summary_text"]
        doing_evidence = [
            {
                "type": "session",
                "id": last_session["id"],
                "occurred_at": last_session.get("ended_at") or last_session["started_at"],
            }
        ]
        doing_status = "verified"
    elif open_tasks:
        doing_summary = f"Active work centers on open task: {open_tasks[0]['title']}"
        doing_evidence = [{"type": "task", "id": open_tasks[0]["id"]}]
        doing_status = "inferred"
    else:
        doing_summary = f"No prior session summary recorded for {project.name} yet."
        doing_evidence = []
        doing_status = "inferred"

    suggested_actions = []
    if open_tasks:
        top = open_tasks[0]
        suggested_actions.append(
            {
                "title": f"Resume task: {top['title']}",
                "verification_status": "verified",
                "evidence": [{"type": "task", "id": top["id"]}],
            }
        )
    for ext in ext_changes[:2]:
        if ext["state"] == "open":
            suggested_actions.append(
                {
                    "title": f"Review open {ext['type'].replace('_', ' ')}: {ext['title']}",
                    "verification_status": "verified",
                    "evidence": [{"type": "external_object", "id": ext["id"], "url": ext.get("url")}],
                }
            )

    warnings = []
    if days_stale is not None and days_stale >= 14:
        warnings.append(f"Last verified activity was {days_stale} days ago; trigger GitHub sync to confirm remote state.")
    if not key_decisions:
        warnings.append("No architectural decisions (ADRs) recorded yet — capture key trade-offs to improve recall.")
    has_linked_repo = await db.scalar(
        select(ProjectRepository.id).where(ProjectRepository.project_id == project.id).limit(1)
    )
    if not has_linked_repo:
        warnings.append("No GitHub repository linked yet — link a repo to include remote PRs and issues.")

    return {
        "project_id": str(project.id),
        "generated_at": now.isoformat(),
        "last_verified_activity": last_verified.isoformat() if last_verified else None,
        "freshness_status": freshness_status,
        "what_you_were_doing": {
            "summary": doing_summary,
            "verification_status": doing_status,
            "evidence": doing_evidence,
        },
        "changes_since_last_session": ext_changes,
        "open_tasks": open_tasks,
        "key_decisions": key_decisions,
        "suggested_next_actions": suggested_actions,
        "warnings": warnings,
    }
