from __future__ import annotations

import hashlib
import hmac
import json
import os
import tempfile
from datetime import UTC, datetime

import pytest
from httpx import ASGITransport, AsyncClient

# Point tests to an isolated temporary SQLite DB before importing app.
_TMP_DB = os.path.join(tempfile.gettempdir(), "projectra_test_suite.db")
if os.path.exists(_TMP_DB):
    os.remove(_TMP_DB)
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_TMP_DB}"
os.environ["GITHUB_WEBHOOK_SECRET"] = "test-webhook-secret"

from projectra_api.db.session import get_engine, get_session_factory, init_db_models  # noqa: E402
from projectra_api.main import create_app  # noqa: E402


@pytest.fixture
async def client():
    get_engine.cache_clear()
    get_session_factory.cache_clear()
    await init_db_models()
    app = create_app()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


async def _register(ac: AsyncClient, email: str, name: str) -> str:
    resp = await ac.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "strong-password-123", "display_name": name},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["data"]["access_token"]


@pytest.mark.asyncio
async def test_tenant_isolation_and_continuity_flow(client: AsyncClient) -> None:
    token_a = await _register(client, "alice@projectra.dev", "Alice")
    token_b = await _register(client, "bob@projectra.dev", "Bob")

    # Alice creates a project, ADR, task, and session
    proj_resp = await client.post(
        "/api/v1/projects",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"name": "JewelBill", "category": "mobile", "status": "building", "technology_stack": ["Kotlin", "Room"]},
    )
    assert proj_resp.status_code == 201
    proj_id = proj_resp.json()["data"]["id"]

    # Bob must NOT be able to access Alice's project
    forbidden_resp = await client.get(
        f"/api/v1/projects/{proj_id}",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert forbidden_resp.status_code == 404

    # Alice records an ADR & Task & Session
    adr_resp = await client.post(
        "/api/v1/decisions",
        headers={"Authorization": f"Bearer {token_a}"},
        json={
            "project_id": proj_id,
            "title": "Use Room over PostgreSQL",
            "context": "Offline jewelers",
            "decision": "Use Room + SQLCipher locally",
        },
    )
    assert adr_resp.status_code == 201

    task_resp = await client.post(
        "/api/v1/tasks",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"project_id": proj_id, "title": "Finish backup worker", "priority": "high"},
    )
    assert task_resp.status_code == 201

    sess_resp = await client.post(
        "/api/v1/sessions",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"project_id": proj_id, "branch_name": "feat/backup"},
    )
    assert sess_resp.status_code == 201
    sess_id = sess_resp.json()["data"]["id"]

    await client.post(
        f"/api/v1/sessions/{sess_id}/end",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"summary_text": "Implemented Room backup scheduler; retry test pending.", "approve_summary": True},
    )

    # Flagship Resume Project
    resume_resp = await client.get(
        f"/api/v1/projects/{proj_id}/resume",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert resume_resp.status_code == 200
    resume = resume_resp.json()["data"]
    assert resume["what_you_were_doing"]["verification_status"] == "verified"
    assert "Room backup scheduler" in resume["what_you_were_doing"]["summary"]
    assert len(resume["key_decisions"]) == 1
    assert len(resume["open_tasks"]) == 1


@pytest.mark.asyncio
async def test_device_pairing_revocation_and_idempotent_outbox(client: AsyncClient) -> None:
    token = await _register(client, "dev@projectra.dev", "Dev")

    proj_resp = await client.post(
        "/api/v1/projects",
        headers={"Authorization": f"Bearer {token}"},
        json={"name": "LocalSync"},
    )
    proj_id = proj_resp.json()["data"]["id"]

    init = await client.post("/api/v1/devices/pair/init", json={"device_name": "Workstation"})
    assert init.status_code == 201
    code = init.json()["data"]["code"]

    approve = await client.post(
        "/api/v1/devices/pair/approve",
        headers={"Authorization": f"Bearer {token}"},
        json={"code": code},
    )
    assert approve.status_code == 200

    exchange = await client.post("/api/v1/devices/pair/exchange", json={"code": code})
    assert exchange.status_code == 200
    device_id = exchange.json()["data"]["device_id"]
    device_token = exchange.json()["data"]["access_token"]

    sess = await client.post(
        "/api/v1/sessions",
        headers={"Authorization": f"Bearer {device_token}"},
        json={"project_id": proj_id, "branch_name": "main"},
    )
    assert sess.status_code == 201
    sess_id = sess.json()["data"]["id"]

    # Send same client_event_id twice -> second is deduplicated
    batch = {
        "events": [
            {
                "client_event_id": "evt-001",
                "event_type": "ide.note_saved",
                "metadata_json": {},
                "occurred_at": datetime.now(UTC).isoformat(),
            }
        ]
    }
    r1 = await client.post(f"/api/v1/sessions/{sess_id}/events", headers={"Authorization": f"Bearer {device_token}"}, json=batch)
    r2 = await client.post(f"/api/v1/sessions/{sess_id}/events", headers={"Authorization": f"Bearer {device_token}"}, json=batch)
    assert r1.json()["data"]["accepted"] == 1
    assert r2.json()["data"]["deduplicated"] == 1

    # Revoke device -> device token immediately rejected
    rev = await client.delete(f"/api/v1/devices/{device_id}", headers={"Authorization": f"Bearer {token}"})
    assert rev.status_code == 200
    rejected = await client.get("/api/v1/projects", headers={"Authorization": f"Bearer {device_token}"})
    assert rejected.status_code == 401


@pytest.mark.asyncio
async def test_github_webhook_hmac_and_deduplication(client: AsyncClient) -> None:
    payload = {"installation": {"id": 999}, "action": "opened"}
    raw = json.dumps(payload).encode("utf-8")

    # Invalid signature must fail
    bad = await client.post(
        "/api/v1/webhooks/github",
        content=raw,
        headers={"X-GitHub-Event": "issues", "X-GitHub-Delivery": "deliv-1", "X-Hub-Signature-256": "sha256=bad"},
    )
    assert bad.status_code == 401

    sig = "sha256=" + hmac.new(b"test-webhook-secret", raw, hashlib.sha256).hexdigest()
    good1 = await client.post(
        "/api/v1/webhooks/github",
        content=raw,
        headers={"X-GitHub-Event": "issues", "X-GitHub-Delivery": "deliv-1", "X-Hub-Signature-256": sig},
    )
    assert good1.status_code == 202
    assert good1.json()["data"]["deduplicated"] is False

    good2 = await client.post(
        "/api/v1/webhooks/github",
        content=raw,
        headers={"X-GitHub-Event": "issues", "X-GitHub-Delivery": "deliv-1", "X-Hub-Signature-256": sig},
    )
    assert good2.status_code == 202
    assert good2.json()["data"]["deduplicated"] is True


@pytest.mark.asyncio
async def test_assistant_approval_and_professional_export(client: AsyncClient) -> None:
    token = await _register(client, "pro@projectra.dev", "Pro Builder")
    proj = (
        await client.post(
            "/api/v1/projects",
            headers={"Authorization": f"Bearer {token}"},
            json={"name": "Projectra"},
        )
    ).json()["data"]

    # Disallowed tool rejected
    bad_tool = await client.post(
        "/api/v1/assistant/actions",
        headers={"Authorization": f"Bearer {token}"},
        json={"project_id": proj["id"], "action_type": "run_shell", "parameters": {"cmd": "rm -rf /"}},
    )
    assert bad_tool.status_code == 403

    # Allowed tool requires explicit approval before creating task
    prop = await client.post(
        "/api/v1/assistant/actions",
        headers={"Authorization": f"Bearer {token}"},
        json={"project_id": proj["id"], "action_type": "create_task", "parameters": {"title": "Verify backup"}},
    )
    assert prop.status_code == 201
    action_id = prop.json()["data"]["id"]

    app_resp = await client.post(
        f"/api/v1/assistant/actions/{action_id}/approve",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert app_resp.status_code == 200
    assert app_resp.json()["data"]["status"] == "executed"

    # Full workspace export
    exp = await client.post("/api/v1/data-export", headers={"Authorization": f"Bearer {token}"})
    assert exp.status_code == 201
    assert len(exp.json()["data"]["payload"]["projects"]) == 1


@pytest.mark.asyncio
async def test_global_search_pagination_and_optimistic_concurrency(client: AsyncClient) -> None:
    token_a = await _register(client, "search_a@projectra.dev", "Search A")
    token_b = await _register(client, "search_b@projectra.dev", "Search B")

    p1 = (
        await client.post(
            "/api/v1/projects",
            headers={"Authorization": f"Bearer {token_a}"},
            json={"name": "AlphaGraph", "description": "Work graph engine"},
        )
    ).json()["data"]
    await client.post(
        "/api/v1/projects",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"name": "BetaSync", "description": "Sync engine"},
    )

    # Cursor pagination: limit=1 returns next_cursor and page 2
    page1 = await client.get("/api/v1/projects?limit=1", headers={"Authorization": f"Bearer {token_a}"})
    assert page1.status_code == 200
    assert len(page1.json()["data"]) == 1
    cursor = page1.json()["meta"]["next_cursor"]
    assert cursor is not None

    page2 = await client.get(f"/api/v1/projects?limit=1&cursor={cursor}", headers={"Authorization": f"Bearer {token_a}"})
    assert page2.status_code == 200
    assert len(page2.json()["data"]) == 1
    assert page2.json()["data"][0]["id"] != page1.json()["data"][0]["id"]

    # Global search scoped to workspace
    s_a = await client.get("/api/v1/search?q=AlphaGraph", headers={"Authorization": f"Bearer {token_a}"})
    s_b = await client.get("/api/v1/search?q=AlphaGraph", headers={"Authorization": f"Bearer {token_b}"})
    assert len(s_a.json()["data"]) == 1
    assert len(s_b.json()["data"]) == 0

    # Optimistic concurrency on task PATCH
    t = (
        await client.post(
            "/api/v1/tasks",
            headers={"Authorization": f"Bearer {token_a}"},
            json={"project_id": p1["id"], "title": "Initial task"},
        )
    ).json()["data"]
    assert t["version"] == 1

    ok_patch = await client.patch(
        f"/api/v1/tasks/{t['id']}",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"title": "Updated task", "expected_version": 1},
    )
    assert ok_patch.status_code == 200
    assert ok_patch.json()["data"]["version"] == 2

    stale_patch = await client.patch(
        f"/api/v1/tasks/{t['id']}",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"title": "Stale overwrite", "expected_version": 1},
    )
    assert stale_patch.status_code == 409


@pytest.mark.asyncio
async def test_local_only_notes_and_adr_superseding(client: AsyncClient) -> None:
    token = await _register(client, "privacy@projectra.dev", "Privacy User")
    proj = (
        await client.post(
            "/api/v1/projects",
            headers={"Authorization": f"Bearer {token}"},
            json={"name": "VaultApp"},
        )
    ).json()["data"]

    # Local-only note must NOT appear in cloud memory search
    await client.post(
        "/api/v1/notes",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "project_id": proj["id"],
            "title": "Private local key",
            "content_md": "ultra_secret_local_phrase_991",
            "visibility": "local_only_ref",
        },
    )
    mem = await client.post(
        "/api/v1/memory/search",
        headers={"Authorization": f"Bearer {token}"},
        json={"query": "ultra_secret_local_phrase_991"},
    )
    assert len(mem.json()["data"]["results"]) == 0

    # ADR superseding updates status and Work Graph
    d1 = (
        await client.post(
            "/api/v1/decisions",
            headers={"Authorization": f"Bearer {token}"},
            json={"project_id": proj["id"], "title": "ADR 1", "context": "v1", "decision": "Use SQLite"},
        )
    ).json()["data"]
    d2 = (
        await client.post(
            "/api/v1/decisions",
            headers={"Authorization": f"Bearer {token}"},
            json={"project_id": proj["id"], "title": "ADR 2", "context": "v2", "decision": "Use Postgres"},
        )
    ).json()["data"]

    sup = await client.patch(
        f"/api/v1/decisions/{d1['id']}",
        headers={"Authorization": f"Bearer {token}"},
        json={"superseded_by_id": d2["id"]},
    )
    assert sup.status_code == 200
    assert sup.json()["data"]["status"] == "superseded"

    weekly = await client.get("/api/v1/reports/weekly", headers={"Authorization": f"Bearer {token}"})
    assert weekly.status_code == 200
    assert weekly.json()["data"]["weekly_active_projects_with_verified_progress"] >= 1


@pytest.mark.asyncio
async def test_github_mapping_suggestions_and_sync_errors(client: AsyncClient) -> None:
    token = await _register(client, "ghmap@projectra.dev", "GH Mapper")
    await client.post(
        "/api/v1/projects",
        headers={"Authorization": f"Bearer {token}"},
        json={"name": "Projectra", "technology_stack": ["TypeScript", "FastAPI"]},
    )

    # Empty suggestions & sync errors succeed cleanly
    sugg = await client.get("/api/v1/connections/github/suggest-mappings", headers={"Authorization": f"Bearer {token}"})
    assert sugg.status_code == 200
    assert sugg.json()["data"] == []

    errs = await client.get("/api/v1/sync-errors", headers={"Authorization": f"Bearer {token}"})
    assert errs.status_code == 200
    assert errs.json()["data"] == []

    # Cloud note indexes and answers grounded query via deterministic fallback
    await client.post(
        "/api/v1/notes",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "PostgreSQL Work Graph Decision",
            "content_md": "We store work_graph_edges in PostgreSQL rather than deploying Neo4j.",
            "visibility": "workspace_cloud",
        },
    )
    ans = await client.post(
        "/api/v1/assistant/query",
        headers={"Authorization": f"Bearer {token}"},
        json={"question": "Where are work_graph_edges stored?", "include_sources": True},
    )
    assert ans.status_code == 200
    data = ans.json()["data"]
    assert len(data["sources"]) == 1
    assert "PostgreSQL" in data["answer"]
