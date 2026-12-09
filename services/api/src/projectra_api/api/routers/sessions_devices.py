from __future__ import annotations

import secrets
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from projectra_api.api.deps import WorkspaceContext, get_workspace_context
from projectra_api.core.config import get_settings
from projectra_api.core.errors import ApiError
from projectra_api.core.responses import ok
from projectra_api.core.security import create_access_token, hash_token
from projectra_api.db.models import (
    ActivityEvent,
    AuditLog,
    DeviceConnection,
    DevicePairingCode,
    Project,
    Session,
    SessionEvent,
    WorkGraphEdge,
)
from projectra_api.db.session import get_db

router = APIRouter(tags=["sessions-and-devices"])


class PairInitRequest(BaseModel):
    device_name: str = Field(min_length=1, max_length=120)
    ide_kind: str = "vscode"


class PairApproveRequest(BaseModel):
    code: str = Field(min_length=4, max_length=32)


class PairExchangeRequest(BaseModel):
    code: str
    client_version: str = "0.1.0"


class SessionStartRequest(BaseModel):
    project_id: uuid.UUID
    repository_id: uuid.UUID | None = None
    branch_name: str = "main"


class SessionEventIn(BaseModel):
    client_event_id: str = Field(min_length=1, max_length=128)
    event_type: str = Field(min_length=1, max_length=64)
    metadata_json: dict = Field(default_factory=dict)
    occurred_at: datetime


class SessionEventsBatchRequest(BaseModel):
    events: list[SessionEventIn] = Field(min_length=1, max_length=200)


class SessionEndRequest(BaseModel):
    summary_text: str = ""
    approve_summary: bool = False


@router.post("/devices/pair/init", status_code=201)
async def pair_init(body: PairInitRequest, db: AsyncSession = Depends(get_db)) -> dict:
    raw_code = secrets.token_hex(4).upper()
    row = DevicePairingCode(
        code_hash=hash_token(raw_code),
        device_name=body.device_name,
        ide_kind=body.ide_kind,
        status="pending",
        expires_at=datetime.now(UTC) + timedelta(minutes=10),
    )
    db.add(row)
    await db.commit()
    return ok({"code": raw_code, "expires_at": row.expires_at.isoformat()})


@router.post("/devices/pair/approve")
async def pair_approve(
    body: PairApproveRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    row = await db.scalar(select(DevicePairingCode).where(DevicePairingCode.code_hash == hash_token(body.code.strip().upper())))
    if row is None or row.expires_at.replace(tzinfo=UTC) < datetime.now(UTC):
        raise ApiError("PAIRING_CODE_INVALID", "Pairing code is invalid or expired.", status_code=400)
    if row.status != "pending":
        raise ApiError("PAIRING_CODE_USED", "Pairing code has already been processed.", status_code=409)

    row.status = "approved"
    row.user_id = ctx.user_id
    row.workspace_id = ctx.workspace_id
    await db.commit()
    return ok({"approved": True, "device_name": row.device_name})


@router.post("/devices/pair/exchange")
async def pair_exchange(body: PairExchangeRequest, db: AsyncSession = Depends(get_db)) -> dict:
    row = await db.scalar(select(DevicePairingCode).where(DevicePairingCode.code_hash == hash_token(body.code.strip().upper())))
    if row is None or row.expires_at.replace(tzinfo=UTC) < datetime.now(UTC):
        raise ApiError("PAIRING_CODE_INVALID", "Pairing code is invalid or expired.", status_code=400)
    if row.status != "approved" or row.user_id is None or row.workspace_id is None:
        raise ApiError("PAIRING_NOT_APPROVED", "Pairing code has not been approved yet.", status_code=409)

    raw_refresh = secrets.token_urlsafe(32)
    device = DeviceConnection(
        workspace_id=row.workspace_id,
        user_id=row.user_id,
        device_name=row.device_name,
        ide_kind=row.ide_kind,
        client_version=body.client_version,
        token_hash=hash_token(raw_refresh),
        refresh_token_hash=hash_token(raw_refresh),
        last_seen_at=datetime.now(UTC),
    )
    db.add(device)
    await db.flush()

    row.status = "consumed"
    row.consumed_at = datetime.now(UTC)
    row.issued_device_id = device.id

    db.add(
        AuditLog(
            workspace_id=row.workspace_id,
            actor_type="user",
            actor_id=str(row.user_id),
            action="device.paired",
            resource_type="device_connection",
            resource_id=str(device.id),
            metadata_json={"device_name": device.device_name, "ide_kind": device.ide_kind},
        )
    )
    await db.commit()

    settings = get_settings()
    access_token = create_access_token(
        subject=str(row.user_id),
        workspace_id=str(row.workspace_id),
        actor_type="device",
        device_id=str(device.id),
        ttl_minutes=settings.device_token_ttl_minutes,
    )
    return ok(
        {
            "device_id": str(device.id),
            "workspace_id": str(row.workspace_id),
            "access_token": access_token,
            "refresh_token": raw_refresh,
        }
    )


@router.get("/devices")
async def list_devices(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    rows = (
        await db.scalars(
            select(DeviceConnection).where(DeviceConnection.workspace_id == ctx.workspace_id)
        )
    ).all()
    return ok(
        [
            {
                "id": str(d.id),
                "device_name": d.device_name,
                "ide_kind": d.ide_kind,
                "client_version": d.client_version,
                "last_seen_at": d.last_seen_at.isoformat() if d.last_seen_at else None,
                "revoked_at": d.revoked_at.isoformat() if d.revoked_at else None,
            }
            for d in rows
        ]
    )


@router.delete("/devices/{device_id}")
async def revoke_device(
    device_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    device = await db.scalar(
        select(DeviceConnection).where(
            DeviceConnection.id == device_id,
            DeviceConnection.workspace_id == ctx.workspace_id,
        )
    )
    if device is None:
        raise ApiError("DEVICE_NOT_FOUND", "Device not found.", status_code=404)
    device.revoked_at = datetime.now(UTC)
    await db.commit()
    return ok({"revoked": True, "id": str(device_id)})


@router.get("/sessions")
async def list_sessions(
    project_id: uuid.UUID | None = None,
    limit: int = Query(default=50, ge=1, le=100),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    stmt = (
        select(Session)
        .where(Session.workspace_id == ctx.workspace_id)
        .order_by(desc(Session.started_at))
        .limit(limit)
    )
    if project_id:
        stmt = stmt.where(Session.project_id == project_id)
    rows = (await db.scalars(stmt)).all()
    return ok(
        [
            {
                "id": str(s.id),
                "project_id": str(s.project_id),
                "branch_name": s.branch_name,
                "status": s.status,
                "started_at": s.started_at.isoformat(),
                "ended_at": s.ended_at.isoformat() if s.ended_at else None,
                "summary_status": s.summary_status,
                "summary_text": s.summary_text,
            }
            for s in rows
        ]
    )


@router.post("/sessions", status_code=201)
async def start_session(
    body: SessionStartRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    proj = await db.scalar(select(Project).where(Project.id == body.project_id, Project.workspace_id == ctx.workspace_id))
    if proj is None:
        raise ApiError("PROJECT_NOT_FOUND", "Project not found in workspace.", status_code=404)

    now = datetime.now(UTC)
    sess = Session(
        workspace_id=ctx.workspace_id,
        project_id=body.project_id,
        device_id=ctx.device_id,
        repository_id=body.repository_id,
        branch_name=body.branch_name,
        status="active",
        started_at=now,
    )
    db.add(sess)
    await db.flush()

    db.add(
        ActivityEvent(
            workspace_id=ctx.workspace_id,
            project_id=body.project_id,
            source="vscode" if ctx.device_id else "web",
            event_type="session.started",
            source_type="session",
            source_id=str(sess.id),
            summary=f"Started development session on branch {body.branch_name}",
            occurred_at=now,
        )
    )
    db.add(
        WorkGraphEdge(
            workspace_id=ctx.workspace_id,
            source_node_type="project",
            source_node_id=str(body.project_id),
            target_node_type="session",
            target_node_id=str(sess.id),
            edge_type="contains",
        )
    )
    await db.commit()
    return ok({"id": str(sess.id), "project_id": str(sess.project_id), "branch_name": sess.branch_name, "status": sess.status})


@router.post("/sessions/{session_id}/events", status_code=201)
async def ingest_session_events(
    session_id: uuid.UUID,
    body: SessionEventsBatchRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Idempotent outbox ingestion: duplicate client_event_id entries are skipped cleanly."""
    sess = await db.scalar(select(Session).where(Session.id == session_id, Session.workspace_id == ctx.workspace_id))
    if sess is None:
        raise ApiError("SESSION_NOT_FOUND", "Session not found.", status_code=404)

    accepted = 0
    deduplicated = 0
    for ev in body.events:
        exists = await db.scalar(select(SessionEvent).where(SessionEvent.client_event_id == ev.client_event_id))
        if exists is not None:
            deduplicated += 1
            continue
        db.add(
            SessionEvent(
                workspace_id=ctx.workspace_id,
                session_id=session_id,
                client_event_id=ev.client_event_id,
                event_type=ev.event_type,
                metadata_json=ev.metadata_json,
                occurred_at=ev.occurred_at,
            )
        )
        accepted += 1
    await db.commit()
    return ok({"accepted": accepted, "deduplicated": deduplicated})


@router.post("/sessions/{session_id}/end")
async def end_session(
    session_id: uuid.UUID,
    body: SessionEndRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    sess = await db.scalar(select(Session).where(Session.id == session_id, Session.workspace_id == ctx.workspace_id))
    if sess is None:
        raise ApiError("SESSION_NOT_FOUND", "Session not found.", status_code=404)

    now = datetime.now(UTC)
    sess.status = "ended"
    sess.ended_at = now
    if body.summary_text:
        sess.summary_text = body.summary_text
        sess.summary_status = "approved" if body.approve_summary else "candidate"

    db.add(
        ActivityEvent(
            workspace_id=ctx.workspace_id,
            project_id=sess.project_id,
            source="vscode" if ctx.device_id else "web",
            event_type="session.ended",
            source_type="session",
            source_id=str(sess.id),
            summary=body.summary_text or f"Ended session on branch {sess.branch_name}",
            occurred_at=now,
        )
    )
    await db.commit()
    return ok(
        {
            "id": str(sess.id),
            "status": sess.status,
            "ended_at": sess.ended_at.isoformat(),
            "summary_status": sess.summary_status,
        }
    )
