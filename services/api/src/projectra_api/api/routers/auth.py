from __future__ import annotations

import re

from fastapi import APIRouter, Depends
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from projectra_api.api.deps import WorkspaceContext, get_workspace_context
from projectra_api.core.errors import ApiError
from projectra_api.core.responses import ok
from projectra_api.core.security import create_access_token, hash_password, verify_password
from projectra_api.db.models import (
    Profile,
    Subscription,
    User,
    UserPreference,
    Workspace,
    WorkspaceMember,
)
from projectra_api.db.session import get_db

router = APIRouter(tags=["identity"])


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    display_name: str = Field(min_length=1, max_length=120)
    role_persona: str = "indie_developer"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class MePatchRequest(BaseModel):
    display_name: str | None = None
    role_persona: str | None = None
    timezone: str | None = None


class WorkspacePatchRequest(BaseModel):
    name: str | None = None
    settings_json: dict | None = None


class PreferencesPatchRequest(BaseModel):
    privacy_json: dict | None = None
    ai_settings_json: dict | None = None
    ui_settings_json: dict | None = None


def _slugify(value: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return cleaned or "workspace"


@router.post("/auth/register", status_code=201)
async def register(body: RegisterRequest, db: AsyncSession = Depends(get_db)) -> dict:
    existing = await db.scalar(select(User).where(User.email == body.email.lower()))
    if existing is not None:
        raise ApiError("EMAIL_EXISTS", "An account with this email already exists.", status_code=409)

    user = User(
        email=body.email.lower(),
        auth_provider="email",
        password_hash=hash_password(body.password),
    )
    db.add(user)
    await db.flush()

    profile = Profile(
        user_id=user.id,
        display_name=body.display_name,
        role_persona=body.role_persona,
    )
    slug = f"{_slugify(body.display_name)}-{str(user.id)[:8]}"
    workspace = Workspace(
        owner_user_id=user.id,
        name=f"{body.display_name}'s Workspace",
        slug=slug,
    )
    db.add_all([profile, workspace])
    await db.flush()

    db.add(WorkspaceMember(workspace_id=workspace.id, user_id=user.id, role="owner"))
    db.add(UserPreference(workspace_id=workspace.id, user_id=user.id))
    db.add(Subscription(workspace_id=workspace.id, plan_tier="free", status="active"))
    await db.commit()

    token = create_access_token(str(user.id), str(workspace.id))
    return ok(
        {
            "access_token": token,
            "token_type": "bearer",
            "user": {"id": str(user.id), "email": user.email, "display_name": profile.display_name},
            "workspace": {"id": str(workspace.id), "name": workspace.name, "slug": workspace.slug},
        }
    )


@router.post("/auth/login")
async def login(body: LoginRequest, db: AsyncSession = Depends(get_db)) -> dict:
    user = await db.scalar(select(User).where(User.email == body.email.lower()))
    if user is None or not user.password_hash or not verify_password(body.password, user.password_hash):
        raise ApiError("INVALID_CREDENTIALS", "Invalid email or password.", status_code=401)

    member = await db.scalar(select(WorkspaceMember).where(WorkspaceMember.user_id == user.id))
    if member is None:
        raise ApiError("WORKSPACE_MISSING", "No workspace found for user.", status_code=404)

    profile = await db.scalar(select(Profile).where(Profile.user_id == user.id))
    token = create_access_token(str(user.id), str(member.workspace_id))
    return ok(
        {
            "access_token": token,
            "token_type": "bearer",
            "user": {
                "id": str(user.id),
                "email": user.email,
                "display_name": profile.display_name if profile else user.email,
            },
            "workspace_id": str(member.workspace_id),
        }
    )


@router.get("/me")
async def get_me(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    user = await db.get(User, ctx.user_id)
    profile = await db.get(Profile, ctx.user_id)
    return ok(
        {
            "id": str(ctx.user_id),
            "email": user.email if user else "",
            "display_name": profile.display_name if profile else "",
            "role_persona": profile.role_persona if profile else "indie_developer",
            "timezone": profile.timezone if profile else "UTC",
            "workspace_id": str(ctx.workspace_id),
        }
    )


@router.patch("/me")
async def patch_me(
    body: MePatchRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    profile = await db.get(Profile, ctx.user_id)
    if profile is None:
        raise ApiError("PROFILE_NOT_FOUND", "Profile not found.", status_code=404)
    if body.display_name is not None:
        profile.display_name = body.display_name
    if body.role_persona is not None:
        profile.role_persona = body.role_persona
    if body.timezone is not None:
        profile.timezone = body.timezone
    await db.commit()
    return ok(
        {
            "id": str(ctx.user_id),
            "display_name": profile.display_name,
            "role_persona": profile.role_persona,
            "timezone": profile.timezone,
        }
    )


@router.get("/workspace")
async def get_workspace(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    ws = await db.get(Workspace, ctx.workspace_id)
    if ws is None:
        raise ApiError("WORKSPACE_NOT_FOUND", "Workspace not found.", status_code=404)
    return ok({"id": str(ws.id), "name": ws.name, "slug": ws.slug, "settings_json": ws.settings_json})


@router.patch("/workspace")
async def patch_workspace(
    body: WorkspacePatchRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    ws = await db.get(Workspace, ctx.workspace_id)
    if ws is None:
        raise ApiError("WORKSPACE_NOT_FOUND", "Workspace not found.", status_code=404)
    if body.name is not None:
        ws.name = body.name
    if body.settings_json is not None:
        ws.settings_json = body.settings_json
    await db.commit()
    return ok({"id": str(ws.id), "name": ws.name, "slug": ws.slug, "settings_json": ws.settings_json})


@router.get("/workspace/preferences")
async def get_preferences(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    pref = await db.scalar(
        select(UserPreference).where(
            UserPreference.workspace_id == ctx.workspace_id,
            UserPreference.user_id == ctx.user_id,
        )
    )
    if pref is None:
        pref = UserPreference(workspace_id=ctx.workspace_id, user_id=ctx.user_id)
        db.add(pref)
        await db.commit()
    return ok(
        {
            "privacy_json": pref.privacy_json,
            "ai_settings_json": pref.ai_settings_json,
            "ui_settings_json": pref.ui_settings_json,
        }
    )


@router.patch("/workspace/preferences")
async def patch_preferences(
    body: PreferencesPatchRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db),
) -> dict:
    pref = await db.scalar(
        select(UserPreference).where(
            UserPreference.workspace_id == ctx.workspace_id,
            UserPreference.user_id == ctx.user_id,
        )
    )
    if pref is None:
        pref = UserPreference(workspace_id=ctx.workspace_id, user_id=ctx.user_id)
        db.add(pref)
    if body.privacy_json is not None:
        pref.privacy_json = {**pref.privacy_json, **body.privacy_json}
    if body.ai_settings_json is not None:
        pref.ai_settings_json = {**pref.ai_settings_json, **body.ai_settings_json}
    if body.ui_settings_json is not None:
        pref.ui_settings_json = {**pref.ui_settings_json, **body.ui_settings_json}
    await db.commit()
    return ok(
        {
            "privacy_json": pref.privacy_json,
            "ai_settings_json": pref.ai_settings_json,
            "ui_settings_json": pref.ui_settings_json,
        }
    )
