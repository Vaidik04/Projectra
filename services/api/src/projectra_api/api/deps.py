from __future__ import annotations

import uuid
from dataclasses import dataclass

from fastapi import Depends, Header
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from projectra_api.core.errors import ApiError
from projectra_api.core.security import decode_access_token
from projectra_api.db.models import DeviceConnection, WorkspaceMember
from projectra_api.db.session import get_db


@dataclass(slots=True)
class WorkspaceContext:
    user_id: uuid.UUID
    workspace_id: uuid.UUID
    actor_type: str
    device_id: uuid.UUID | None = None


async def get_workspace_context(
    authorization: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
) -> WorkspaceContext:
    """Resolve authenticated actor and workspace strictly from server-verified credentials."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise ApiError("AUTH_REQUIRED", "Missing bearer token.", status_code=401)

    token = authorization.split(" ", 1)[1].strip()
    try:
        claims = decode_access_token(token)
        user_id = uuid.UUID(str(claims["sub"]))
        workspace_id = uuid.UUID(str(claims["workspace_id"]))
        actor_type = str(claims.get("actor_type", "user"))
        raw_device_id = claims.get("device_id")
        device_id = uuid.UUID(str(raw_device_id)) if raw_device_id else None
    except Exception as exc:
        raise ApiError("INVALID_TOKEN", "Access token is invalid or expired.", status_code=401) from exc

    member = await db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == user_id,
        )
    )
    if member is None:
        raise ApiError("WORKSPACE_FORBIDDEN", "Actor does not belong to this workspace.", status_code=403)

    if device_id is not None:
        device = await db.scalar(
            select(DeviceConnection).where(
                DeviceConnection.id == device_id,
                DeviceConnection.workspace_id == workspace_id,
            )
        )
        if device is None or device.revoked_at is not None:
            raise ApiError("DEVICE_REVOKED", "This device credential has been revoked.", status_code=401)

    # Set PostgreSQL session variable when running against Postgres for defense-in-depth RLS.
    if db.bind and db.bind.dialect.name == "postgresql":
        await db.execute(
            text("SELECT set_config('app.current_workspace_id', :ws, true)"),
            {"ws": str(workspace_id)},
        )

    return WorkspaceContext(
        user_id=user_id,
        workspace_id=workspace_id,
        actor_type=actor_type,
        device_id=device_id,
    )
