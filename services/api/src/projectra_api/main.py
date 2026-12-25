from __future__ import annotations

import os
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from projectra_api.api.routers import (
    auth,
    integrations,
    knowledge,
    memory_ai,
    privacy_billing,
    professional,
    projects,
    search,
    sessions_devices,
    work,
)
from projectra_api.core.config import get_settings
from projectra_api.core.errors import register_exception_handlers
from projectra_api.db.session import init_db_models


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    if settings.database_url.startswith("sqlite"):
        await init_db_models()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Projectra API",
        version="1.0.0",
        description="Personal Developer Operating System — /api/v1",
        lifespan=lifespan,
    )

    origins = [
        settings.projectra_web_url,
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    for env_host in (os.getenv("VERCEL_URL"), os.getenv("VERCEL_PROJECT_PRODUCTION_URL")):
        if env_host:
            origins.append(f"https://{env_host}")

    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def attach_request_id(request: Request, call_next):
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response

    register_exception_handlers(app)

    @app.get("/health")
    @app.get("/api/health")
    async def health() -> dict:
        return {"status": "ok", "service": "projectra-api"}

    api_prefix = "/api/v1"
    for router in (
        auth.router,
        projects.router,
        work.router,
        sessions_devices.router,
        knowledge.router,
        integrations.router,
        memory_ai.router,
        professional.router,
        search.router,
        privacy_billing.router,
    ):
        app.include_router(router, prefix=api_prefix)

    return app


app = create_app()
