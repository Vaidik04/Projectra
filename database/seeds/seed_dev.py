"""Seed a realistic multi-project developer workspace for local exploration."""
from __future__ import annotations

import asyncio
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "services" / "api" / "src"))

from projectra_api.core.security import hash_password  # noqa: E402
from projectra_api.db.models import (  # noqa: E402
    Achievement,
    AchievementEvidence,
    ActivityEvent,
    ExternalObject,
    IntegrationConnection,
    Milestone,
    Note,
    Profile,
    Project,
    ProjectGoal,
    ProjectRepository,
    Repository,
    Session,
    Task,
    TaskExternalLink,
    TechnicalDecision,
    User,
    UserPreference,
    WorkGraphEdge,
    Workspace,
    WorkspaceMember,
)
from projectra_api.db.session import get_session_factory, init_db_models  # noqa: E402


async def seed() -> None:
    await init_db_models()
    factory = get_session_factory()
    now = datetime.now(UTC)

    async with factory() as db:
        user = User(
            email="vaidik@projectra.dev",
            auth_provider="email",
            password_hash=hash_password("projectra-dev-123"),
        )
        db.add(user)
        await db.flush()

        db.add(Profile(user_id=user.id, display_name="Vaidik", role_persona="multi_project_builder", timezone="Asia/Kolkata"))
        ws = Workspace(owner_user_id=user.id, name="Vaidik's Workspace", slug="vaidik-personal")
        db.add(ws)
        await db.flush()
        db.add(WorkspaceMember(workspace_id=ws.id, user_id=user.id, role="owner"))
        db.add(UserPreference(workspace_id=ws.id, user_id=user.id))

        # Project 1: JewelBill (Android app, untouched for 32 days -> flagship Resume Project test)
        p1 = Project(
            workspace_id=ws.id,
            name="JewelBill",
            slug="jewelbill",
            description="Offline-first billing and PDF invoicing Android app for local jewelers.",
            category="mobile",
            status="building",
            priority="high",
            tech_stack_json=["Kotlin", "Jetpack Compose", "Room", "WorkManager"],
        )
        # Project 2: Projectra (SaaS)
        p2 = Project(
            workspace_id=ws.id,
            name="Projectra",
            slug="projectra",
            description="Personal Developer Operating System and Project Continuity Engine.",
            category="web",
            status="building",
            priority="high",
            tech_stack_json=["Next.js", "TypeScript", "FastAPI", "PostgreSQL", "pgvector"],
        )
        db.add_all([p1, p2])
        await db.flush()

        db.add(ProjectGoal(project_id=p1.id, title="Ship reliable offline PDF export & backup", status="active"))
        db.add(Milestone(workspace_id=ws.id, project_id=p1.id, title="v1.4 Offline Backup Release", due_at=now + timedelta(days=10)))

        conn = IntegrationConnection(
            workspace_id=ws.id,
            provider="github",
            external_account_id="9001",
            external_account_login="Vaidik04",
            installation_id="inst-demo-01",
            status="active",
            scopes_json=["metadata:read", "issues:read", "pull_requests:read"],
            last_sync_at=now - timedelta(hours=2),
        )
        db.add(conn)
        await db.flush()

        repo1 = Repository(
            workspace_id=ws.id,
            connection_id=conn.id,
            external_repo_id="gh-repo-101",
            owner="Vaidik04",
            name="jewelbill-android",
            full_name="Vaidik04/jewelbill-android",
            primary_language="Kotlin",
            has_readme=True,
            last_pushed_at=now - timedelta(days=32),
        )
        repo2 = Repository(
            workspace_id=ws.id,
            connection_id=conn.id,
            external_repo_id="gh-repo-102",
            owner="Vaidik04",
            name="Projectra",
            full_name="Vaidik04/Projectra",
            primary_language="TypeScript",
            has_readme=True,
            last_pushed_at=now - timedelta(hours=1),
        )
        db.add_all([repo1, repo2])
        await db.flush()

        db.add(ProjectRepository(project_id=p1.id, repository_id=repo1.id, relationship_type="primary"))
        db.add(ProjectRepository(project_id=p2.id, repository_id=repo2.id, relationship_type="primary"))

        ext_pr = ExternalObject(
            workspace_id=ws.id,
            connection_id=conn.id,
            repository_id=repo1.id,
            provider="github",
            installation_id="inst-demo-01",
            external_id="pr-42",
            object_type="pull_request",
            state="open",
            title="fix: stream large invoice PDFs instead of buffering in memory",
            author="Vaidik04",
            url="https://github.com/Vaidik04/jewelbill-android/pull/42",
            provider_updated_at=now - timedelta(days=28),
        )
        db.add(ext_pr)
        await db.flush()

        t1 = Task(
            workspace_id=ws.id,
            project_id=p1.id,
            title="Finish encrypted Room database backup worker",
            description="Validate WorkManager retry backoff on low-storage devices.",
            task_type="feature",
            status="in_progress",
            priority="high",
            due_at=now + timedelta(days=3),
        )
        t2 = Task(
            workspace_id=ws.id,
            project_id=p2.id,
            title="Wire GitHub webhook replay tests in CI",
            task_type="bug",
            status="my_day",
            priority="high",
        )
        db.add_all([t1, t2])
        await db.flush()

        db.add(TaskExternalLink(task_id=t1.id, external_object_id=ext_pr.id, link_type="related_to"))

        adr = TechnicalDecision(
            workspace_id=ws.id,
            project_id=p1.id,
            title="Use Room + SQLCipher over remote PostgreSQL for primary billing state",
            context="Jewelers frequently operate in areas with unreliable connectivity.",
            decision="Store all invoice and inventory state locally in Room with encrypted snapshots.",
            consequences="Requires conflict-free backup export instead of live multi-device sync.",
            status="accepted",
            decided_at=now - timedelta(days=45),
        )
        note = Note(
            workspace_id=ws.id,
            project_id=p1.id,
            title="PDF memory spike notes",
            content_md="Bitmap rendering spiked to 180MB on 12-page invoices. Switching to streamed PdfDocument pages.",
            tags_json=["android", "pdf", "performance"],
        )
        db.add_all([adr, note])
        await db.flush()

        sess = Session(
            workspace_id=ws.id,
            project_id=p1.id,
            repository_id=repo1.id,
            branch_name="feat/streamed-pdf-export",
            status="ended",
            started_at=now - timedelta(days=32, hours=2),
            ended_at=now - timedelta(days=32),
            summary_status="approved",
            summary_text="Refactored PdfExporter to write page-by-page; left WorkManager backup retry test pending.",
        )
        db.add(sess)
        await db.flush()

        db.add(
            ActivityEvent(
                workspace_id=ws.id,
                project_id=p1.id,
                source="vscode",
                event_type="session.ended",
                source_type="session",
                source_id=str(sess.id),
                summary="Ended coding session on feat/streamed-pdf-export: Refactored PdfExporter.",
                occurred_at=now - timedelta(days=32),
            )
        )

        ach = Achievement(
            workspace_id=ws.id,
            project_id=p1.id,
            title="Reduced invoice PDF memory footprint by 70%",
            summary="Streamed multi-page PDF generation for low-RAM Android devices.",
            impact_metrics_json={"memory_reduction_pct": 70},
            status="verified",
            achieved_at=now - timedelta(days=28),
        )
        db.add(ach)
        await db.flush()
        db.add(
            AchievementEvidence(
                achievement_id=ach.id,
                evidence_type="pull_request",
                source_type="external_object",
                source_id=str(ext_pr.id),
                external_url=ext_pr.url,
                excerpt=ext_pr.title,
            )
        )
        db.add(
            WorkGraphEdge(
                workspace_id=ws.id,
                source_node_type="achievement",
                source_node_id=str(ach.id),
                target_node_type="external_object",
                target_node_id=str(ext_pr.id),
                edge_type="verified_by",
            )
        )

        await db.commit()
    print("Seeded Projectra dev database successfully.")


if __name__ == "__main__":
    asyncio.run(seed())
