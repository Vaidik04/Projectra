from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime

from projectra_api.db.models import IntegrationConnection, SyncError, SyncJob
from projectra_api.db.session import get_session_factory
from projectra_api.integrations.github import (
    GitHubAppClient,
    GitHubRateLimitError,
    process_github_webhook_payload,
)
from projectra_worker.celery_app import celery_app
from sqlalchemy import select


def _run(coro):
    return asyncio.run(coro)


@celery_app.task(bind=True, max_retries=5, default_retry_delay=30)
def process_github_webhook(self, delivery_id: str, event_type: str, payload: dict) -> dict:
    async def _impl():
        factory = get_session_factory()
        async with factory() as db:
            return await process_github_webhook_payload(db, delivery_id, event_type, payload)

    try:
        return _run(_impl())
    except GitHubRateLimitError as exc:
        raise self.retry(exc=exc, countdown=exc.retry_after_seconds) from exc


@celery_app.task(bind=True, max_retries=3, default_retry_delay=60)
def reconcile_github_connection(self, connection_id: str, sync_job_id: str) -> dict:
    async def _impl():
        factory = get_session_factory()
        async with factory() as db:
            conn = await db.get(IntegrationConnection, uuid.UUID(connection_id))
            job = await db.get(SyncJob, uuid.UUID(sync_job_id))
            if conn is None or job is None or conn.disconnected_at is not None:
                return {"status": "skipped"}

            job.status = "running"
            job.started_at = datetime.now(UTC)
            await db.commit()

            try:
                client = GitHubAppClient()
                token = await client.get_installation_token(db, conn)
                repos = await client.fetch_installation_repositories(token)
                job.items_processed = len(repos)
                job.status = "completed"
                job.completed_at = datetime.now(UTC)
                conn.last_sync_at = datetime.now(UTC)
                conn.health_state = "healthy"
                await db.commit()
                return {"status": "completed", "repositories": len(repos)}
            except Exception as exc:
                job.status = "failed"
                db.add(
                    SyncError(
                        sync_job_id=job.id,
                        connection_id=conn.id,
                        error_code=type(exc).__name__,
                        details_json={"message": str(exc)},
                    )
                )
                conn.last_error_at = datetime.now(UTC)
                conn.health_state = "degraded"
                await db.commit()
                raise

    return _run(_impl())


@celery_app.task
def reconcile_all_active_connections() -> dict:
    async def _impl():
        factory = get_session_factory()
        async with factory() as db:
            conns = (
                await db.scalars(
                    select(IntegrationConnection).where(
                        IntegrationConnection.status == "active",
                        IntegrationConnection.disconnected_at.is_(None),
                    )
                )
            ).all()
            return {"active_connections": len(conns)}

    return _run(_impl())
