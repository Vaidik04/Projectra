from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from projectra_api.api.deps import WorkspaceContext, get_workspace_context
from projectra_api.core.errors import ApiError
from projectra_api.core.responses import ok
from projectra_api.db.models import (
    Achievement,
    ActivityEvent,
    DataExportJob,
    Note,
    Notification,
    PortfolioEntry,
    Project,
    Subscription,
    Task,
    TechnicalDecision,
    UsageRecord,
    User,
    Workspace,
)
from projectra_api.db.session import get_db

router = APIRouter(tags=["privacy-and-billing"])

PLAN_QUOTAS = {
    "free": {"price_inr": 0, "max_projects": 3, "max_github_connections": 1, "ai_queries_monthly": 50},
    "developer": {"price_inr": 299, "max_projects": 10, "max_github_connections": 2, "ai_queries_monthly": 250},
    "pro": {"price_inr": 599, "max_projects": -1, "max_github_connections": 5, "ai_queries_monthly": 1000},
    "power": {"price_inr": 999, "max_projects": -1, "max_github_connections": 15, "ai_queries_monthly": 5000},
}


class CheckoutRequest(BaseModel):
    plan_tier: str


@router.get("/notifications")
async def list_notifications(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    rows = (
        await db.scalars(
            select(Notification)
            .where(Notification.workspace_id == ctx.workspace_id)
            .order_by(desc(Notification.created_at))
            .limit(50)
        )
    ).all()
    return ok(
        [
            {
                "id": str(n.id),
                "type": n.type,
                "title": n.title,
                "body": n.body,
                "action_url": n.action_url,
                "read_at": n.read_at.isoformat() if n.read_at else None,
                "created_at": n.created_at.isoformat(),
            }
            for n in rows
        ]
    )


@router.post("/notifications/{notification_id}/read")
async def mark_notification_read(
    notification_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    n = await db.scalar(
        select(Notification).where(
            Notification.id == notification_id,
            Notification.workspace_id == ctx.workspace_id,
        )
    )
    if n is None:
        raise ApiError("NOTIFICATION_NOT_FOUND", "Notification not found.", status_code=404)
    n.read_at = datetime.now(UTC)
    await db.commit()
    return ok({"id": str(n.id), "read_at": n.read_at.isoformat()})


@router.post("/data-export", status_code=201)
async def create_data_export(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Export all user-owned workspace records cleanly as structured JSON."""
    projects = (await db.scalars(select(Project).where(Project.workspace_id == ctx.workspace_id))).all()
    tasks = (await db.scalars(select(Task).where(Task.workspace_id == ctx.workspace_id))).all()
    notes = (await db.scalars(select(Note).where(Note.workspace_id == ctx.workspace_id))).all()
    decisions = (await db.scalars(select(TechnicalDecision).where(TechnicalDecision.workspace_id == ctx.workspace_id))).all()
    achievements = (await db.scalars(select(Achievement).where(Achievement.workspace_id == ctx.workspace_id))).all()
    portfolio = (await db.scalars(select(PortfolioEntry).where(PortfolioEntry.workspace_id == ctx.workspace_id))).all()
    activity = (await db.scalars(select(ActivityEvent).where(ActivityEvent.workspace_id == ctx.workspace_id))).all()

    payload = {
        "exported_at": datetime.now(UTC).isoformat(),
        "workspace_id": str(ctx.workspace_id),
        "projects": [{"id": str(p.id), "name": p.name, "status": p.status, "description": p.description} for p in projects],
        "tasks": [{"id": str(t.id), "project_id": str(t.project_id), "title": t.title, "status": t.status} for t in tasks],
        "notes": [{"id": str(n.id), "title": n.title, "content_md": n.content_md, "visibility": n.visibility} for n in notes],
        "technical_decisions": [{"id": str(d.id), "title": d.title, "context": d.context, "decision": d.decision} for d in decisions],
        "achievements": [{"id": str(a.id), "title": a.title, "summary": a.summary, "status": a.status} for a in achievements],
        "portfolio_entries": [{"id": str(e.id), "title": e.title, "summary_md": e.summary_md} for e in portfolio],
        "activity_count": len(activity),
    }

    job = DataExportJob(
        workspace_id=ctx.workspace_id,
        status="completed",
        export_payload_json=payload,
    )
    db.add(job)
    await db.commit()
    return ok({"id": str(job.id), "status": job.status, "payload": payload})


@router.get("/data-export/{job_id}")
async def get_data_export(
    job_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    job = await db.scalar(
        select(DataExportJob).where(DataExportJob.id == job_id, DataExportJob.workspace_id == ctx.workspace_id)
    )
    if job is None:
        raise ApiError("EXPORT_NOT_FOUND", "Export job not found.", status_code=404)
    return ok({"id": str(job.id), "status": job.status, "payload": job.export_payload_json})


@router.post("/account/deletion-request")
async def request_account_deletion(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Cascade-delete workspace and user records cleanly."""
    ws = await db.get(Workspace, ctx.workspace_id)
    user = await db.get(User, ctx.user_id)
    if ws is not None:
        await db.delete(ws)
    if user is not None:
        await db.delete(user)
    await db.commit()
    return ok({"deleted": True, "user_id": str(ctx.user_id)})


@router.get("/billing/status")
async def get_billing_status(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    sub = await db.scalar(select(Subscription).where(Subscription.workspace_id == ctx.workspace_id))
    tier = sub.plan_tier if sub else "free"
    usage = (await db.scalars(select(UsageRecord).where(UsageRecord.workspace_id == ctx.workspace_id))).all()
    project_count = len((await db.scalars(select(Project).where(Project.workspace_id == ctx.workspace_id))).all())
    return ok(
        {
            "plan_tier": tier,
            "status": sub.status if sub else "active",
            "quotas": PLAN_QUOTAS.get(tier, PLAN_QUOTAS["free"]),
            "available_plans": PLAN_QUOTAS,
            "current_usage": {
                "projects": project_count,
                "ai_queries": sum(u.quantity for u in usage if u.metric_name == "ai_query"),
            },
        }
    )


@router.post("/billing/checkout-session")
async def create_checkout_session(
    body: CheckoutRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if body.plan_tier not in PLAN_QUOTAS:
        raise ApiError("INVALID_PLAN", f"Plan must be one of {list(PLAN_QUOTAS)}.", status_code=422)
    sub = await db.scalar(select(Subscription).where(Subscription.workspace_id == ctx.workspace_id))
    if sub is None:
        sub = Subscription(workspace_id=ctx.workspace_id, plan_tier=body.plan_tier, status="active")
        db.add(sub)
    else:
        sub.plan_tier = body.plan_tier
    await db.commit()
    return ok({"plan_tier": sub.plan_tier, "status": sub.status, "quotas": PLAN_QUOTAS[sub.plan_tier]})
