from __future__ import annotations

import os

from celery import Celery

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")

celery_app = Celery(
    "projectra_worker",
    broker=REDIS_URL,
    backend=REDIS_URL,
    include=["projectra_worker.tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_routes={
        "projectra_worker.tasks.process_github_webhook": {"queue": "webhooks"},
        "projectra_worker.tasks.reconcile_github_connection": {"queue": "sync"},
        "projectra_worker.tasks.rebuild_project_snapshot": {"queue": "ai_memory"},
    },
    beat_schedule={
        "reconcile-stale-connections-every-15m": {
            "task": "projectra_worker.tasks.reconcile_all_active_connections",
            "schedule": 900.0,
        },
    },
)
