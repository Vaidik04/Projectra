from __future__ import annotations

import json
import secrets
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, BackgroundTasks, Depends, Header, Request
from projectra_api.api.deps import WorkspaceContext, get_workspace_context
from projectra_api.core.config import get_settings
from projectra_api.core.errors import ApiError
from projectra_api.core.responses import ok
from projectra_api.core.security import verify_github_hmac_signature
from projectra_api.db.models import (
    ActivityEvent,
    EncryptedCredential,
    ExternalObject,
    IntegrationConnection,
    Project,
    Repository,
    SyncError,
    SyncJob,
    WebhookDelivery,
)
from projectra_api.db.session import get_db, get_session_factory
from projectra_api.integrations.github import (
    compute_repository_health_signals,
    process_github_webhook_payload,
    suggest_project_mappings,
)
from pydantic import BaseModel
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(tags=["integrations"])


class GitHubSyncRequest(BaseModel):
    history_window_days: int = 30


@router.get("/connections")
async def list_connections(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    rows = (
        await db.scalars(
            select(IntegrationConnection).where(
                IntegrationConnection.workspace_id == ctx.workspace_id,
                IntegrationConnection.disconnected_at.is_(None),
            )
        )
    ).all()
    return ok(
        [
            {
                "id": str(c.id),
                "provider": c.provider,
                "external_account_login": c.external_account_login,
                "installation_id": c.installation_id,
                "status": c.status,
                "health_state": c.health_state,
                "scopes": c.scopes_json,
                "last_sync_at": c.last_sync_at.isoformat() if c.last_sync_at else None,
            }
            for c in rows
        ]
    )


@router.post("/connections/github/install-url")
async def get_github_install_url(
    ctx: WorkspaceContext = Depends(get_workspace_context),
) -> dict:
    settings = get_settings()
    state = secrets.token_urlsafe(24)
    install_url = f"https://github.com/apps/{settings.github_app_slug}/installations/new?state={state}"
    return ok({"install_url": install_url, "state": state})


@router.get("/connections/github/callback")
async def github_install_callback(
    installation_id: str,
    account_login: str = "github-user",
    account_id: str = "0",
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    existing = await db.scalar(
        select(IntegrationConnection).where(
            IntegrationConnection.workspace_id == ctx.workspace_id,
            IntegrationConnection.provider == "github",
            IntegrationConnection.installation_id == installation_id,
        )
    )
    if existing is None:
        existing = IntegrationConnection(
            workspace_id=ctx.workspace_id,
            provider="github",
            external_account_id=account_id,
            external_account_login=account_login,
            installation_id=installation_id,
            status="active",
            scopes_json=["metadata:read", "issues:read", "pull_requests:read", "checks:read"],
            health_state="healthy",
        )
        db.add(existing)
        await db.flush()
    else:
        existing.disconnected_at = None
        existing.status = "active"

    job = SyncJob(
        workspace_id=ctx.workspace_id,
        connection_id=existing.id,
        job_type="initial_import",
        status="queued",
        history_window_days=30,
    )
    db.add(job)
    await db.commit()
    return ok({"connection_id": str(existing.id), "sync_job_id": str(job.id)})


@router.post("/connections/{connection_id}/sync", status_code=202)
async def trigger_sync(
    connection_id: uuid.UUID,
    body: GitHubSyncRequest | None = None,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    conn = await db.scalar(
        select(IntegrationConnection).where(
            IntegrationConnection.id == connection_id,
            IntegrationConnection.workspace_id == ctx.workspace_id,
            IntegrationConnection.disconnected_at.is_(None),
        )
    )
    if conn is None:
        raise ApiError("CONNECTION_NOT_FOUND", "Integration connection not found.", status_code=404)

    job = SyncJob(
        workspace_id=ctx.workspace_id,
        connection_id=conn.id,
        job_type="manual_reconcile",
        status="queued",
        history_window_days=body.history_window_days if body else 30,
    )
    db.add(job)
    await db.commit()
    return ok({"sync_job_id": str(job.id), "status": job.status})


@router.delete("/connections/{connection_id}")
async def disconnect_integration(
    connection_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    conn = await db.scalar(
        select(IntegrationConnection).where(
            IntegrationConnection.id == connection_id,
            IntegrationConnection.workspace_id == ctx.workspace_id,
        )
    )
    if conn is None:
        raise ApiError("CONNECTION_NOT_FOUND", "Connection not found.", status_code=404)

    conn.status = "disconnected"
    conn.disconnected_at = datetime.now(UTC)
    creds = (
        await db.scalars(select(EncryptedCredential).where(EncryptedCredential.connection_id == conn.id))
    ).all()
    for cred in creds:
        await db.delete(cred)
    await db.commit()
    return ok({"disconnected": True, "id": str(connection_id)})


@router.get("/repositories")
async def list_repositories(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    repos = (
        await db.scalars(
            select(Repository)
            .where(Repository.workspace_id == ctx.workspace_id)
            .order_by(desc(Repository.last_pushed_at))
        )
    ).all()
    results = []
    for repo in repos:
        ext_objs = (
            await db.scalars(select(ExternalObject).where(ExternalObject.repository_id == repo.id))
        ).all()
        results.append(
            {
                "id": str(repo.id),
                "full_name": repo.full_name,
                "default_branch": repo.default_branch,
                "visibility": repo.visibility,
                "primary_language": repo.primary_language,
                "description": repo.description,
                "last_pushed_at": repo.last_pushed_at.isoformat() if repo.last_pushed_at else None,
                "health_signals": compute_repository_health_signals(repo, list(ext_objs)),
            }
        )
    return ok(results)


@router.get("/repositories/{repository_id}")
async def get_repository(
    repository_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    repo = await db.scalar(
        select(Repository).where(Repository.id == repository_id, Repository.workspace_id == ctx.workspace_id)
    )
    if repo is None:
        raise ApiError("REPOSITORY_NOT_FOUND", "Repository not found.", status_code=404)
    ext_objs = (
        await db.scalars(select(ExternalObject).where(ExternalObject.repository_id == repo.id))
    ).all()
    return ok(
        {
            "id": str(repo.id),
            "full_name": repo.full_name,
            "default_branch": repo.default_branch,
            "visibility": repo.visibility,
            "primary_language": repo.primary_language,
            "description": repo.description,
            "health_signals": compute_repository_health_signals(repo, list(ext_objs)),
            "external_objects": [
                {
                    "id": str(o.id),
                    "object_type": o.object_type,
                    "state": o.state,
                    "title": o.title,
                    "url": o.url,
                }
                for o in ext_objs
            ],
        }
    )


@router.get("/repositories/{repository_id}/activity")
async def get_repository_activity(
    repository_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    repo = await db.scalar(
        select(Repository).where(Repository.id == repository_id, Repository.workspace_id == ctx.workspace_id)
    )
    if repo is None:
        raise ApiError("REPOSITORY_NOT_FOUND", "Repository not found.", status_code=404)
    events = (
        await db.scalars(
            select(ActivityEvent)
            .where(ActivityEvent.workspace_id == ctx.workspace_id, ActivityEvent.source_id == str(repo.id))
            .order_by(desc(ActivityEvent.occurred_at))
            .limit(50)
        )
    ).all()
    return ok(
        [
            {"id": str(e.id), "event_type": e.event_type, "summary": e.summary, "occurred_at": e.occurred_at.isoformat()}
            for e in events
        ]
    )


@router.get("/sync-jobs")
async def list_sync_jobs(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    jobs = (
        await db.scalars(
            select(SyncJob).where(SyncJob.workspace_id == ctx.workspace_id).order_by(desc(SyncJob.created_at)).limit(30)
        )
    ).all()
    return ok(
        [
            {
                "id": str(j.id),
                "connection_id": str(j.connection_id),
                "job_type": j.job_type,
                "status": j.status,
                "items_processed": j.items_processed,
                "created_at": j.created_at.isoformat(),
            }
            for j in jobs
        ]
    )


@router.get("/sync-errors")
async def list_sync_errors(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    rows = (
        await db.execute(
            select(SyncError)
            .join(IntegrationConnection, IntegrationConnection.id == SyncError.connection_id)
            .where(IntegrationConnection.workspace_id == ctx.workspace_id)
            .order_by(desc(SyncError.created_at))
            .limit(30)
        )
    ).scalars().all()
    return ok(
        [
            {
                "id": str(e.id),
                "sync_job_id": str(e.sync_job_id),
                "error_code": e.error_code,
                "details": e.details_json,
                "retry_count": e.retry_count,
                "created_at": e.created_at.isoformat(),
            }
            for e in rows
        ]
    )


@router.get("/connections/github/suggest-mappings")
async def suggest_github_mappings(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    projects = (
        await db.scalars(
            select(Project).where(Project.workspace_id == ctx.workspace_id, Project.archived_at.is_(None))
        )
    ).all()
    repos = (await db.scalars(select(Repository).where(Repository.workspace_id == ctx.workspace_id))).all()
    return ok(suggest_project_mappings(list(projects), list(repos)))


async def _run_webhook_bg(delivery_id: str, event_type: str, payload: dict) -> None:
    factory = get_session_factory()
    async with factory() as db:
        await process_github_webhook_payload(db, delivery_id, event_type, payload)


@router.post("/webhooks/github", status_code=202)
async def receive_github_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    x_github_event: str = Header(default="ping"),
    x_github_delivery: str | None = Header(default=None),
    x_hub_signature_256: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Verify HMAC signature on raw bytes, deduplicate delivery ID, and ack within <1s."""
    raw_body = await request.body()
    settings = get_settings()

    if not verify_github_hmac_signature(raw_body, x_hub_signature_256, settings.github_webhook_secret):
        raise ApiError("INVALID_WEBHOOK_SIGNATURE", "Webhook HMAC signature verification failed.", status_code=401)

    delivery_id = x_github_delivery or str(uuid.uuid4())
    existing = await db.scalar(select(WebhookDelivery).where(WebhookDelivery.delivery_id == delivery_id))
    if existing is not None:
        return ok({"accepted": True, "deduplicated": True, "delivery_id": delivery_id})

    payload = json.loads(raw_body.decode("utf-8"))
    inst_id = str(payload.get("installation", {}).get("id", ""))
    db.add(
        WebhookDelivery(
            provider="github",
            delivery_id=delivery_id,
            event_type=x_github_event,
            installation_id=inst_id,
            signature_valid=True,
            status="queued",
        )
    )
    await db.commit()

    background_tasks.add_task(_run_webhook_bg, delivery_id, x_github_event, payload)
    return ok({"accepted": True, "deduplicated": False, "delivery_id": delivery_id})
