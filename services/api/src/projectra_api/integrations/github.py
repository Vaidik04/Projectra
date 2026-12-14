from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
import jwt
from projectra_api.core.config import get_settings
from projectra_api.core.security import decrypt_secret, encrypt_secret
from projectra_api.db.models import (
    ActivityEvent,
    EncryptedCredential,
    ExternalEvent,
    ExternalObject,
    IntegrationConnection,
    ProjectRepository,
    Repository,
    WebhookDelivery,
    WorkGraphEdge,
)
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession


class GitHubRateLimitError(RuntimeError):
    def __init__(self, retry_after_seconds: int = 60) -> None:
        self.retry_after_seconds = retry_after_seconds
        super().__init__(f"GitHub rate limit reached; retry after {retry_after_seconds}s")


class GitHubAppClient:
    """Minimal read-only GitHub App client with 1-hour installation token refresh."""

    BASE_URL = "https://api.github.com"

    def build_app_jwt(self) -> str:
        settings = get_settings()
        if not settings.github_app_id or not settings.github_app_private_key_pem:
            raise RuntimeError("GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY_PEM must be configured.")
        now = int(datetime.now(UTC).timestamp())
        payload = {"iat": now - 60, "exp": now + 540, "iss": settings.github_app_id}
        pem = settings.github_app_private_key_pem.replace("\\n", "\n")
        return jwt.encode(payload, pem, algorithm="RS256")

    async def get_installation_token(
        self,
        db: AsyncSession,
        connection: IntegrationConnection,
    ) -> str:
        now = datetime.now(UTC)
        cred = await db.scalar(
            select(EncryptedCredential).where(
                EncryptedCredential.connection_id == connection.id,
                EncryptedCredential.credential_type == "github_installation_token",
            )
        )
        if cred and cred.expires_at and cred.expires_at.replace(tzinfo=UTC) > now + timedelta(minutes=5):
            return decrypt_secret(cred.ciphertext, cred.nonce)

        app_jwt = self.build_app_jwt()
        async with httpx.AsyncClient(base_url=self.BASE_URL, timeout=15.0) as client:
            resp = await client.post(
                f"/app/installations/{connection.installation_id}/access_tokens",
                headers={
                    "Authorization": f"Bearer {app_jwt}",
                    "Accept": "application/vnd.github+json",
                },
            )
            self._check_rate_limit(resp)
            resp.raise_for_status()
            data = resp.json()

        token = data["token"]
        expires_at = datetime.fromisoformat(data["expires_at"].replace("Z", "+00:00"))
        ciphertext, nonce = encrypt_secret(token)

        if cred is None:
            cred = EncryptedCredential(
                connection_id=connection.id,
                credential_type="github_installation_token",
                ciphertext=ciphertext,
                nonce=nonce,
                expires_at=expires_at,
            )
            db.add(cred)
        else:
            cred.ciphertext = ciphertext
            cred.nonce = nonce
            cred.expires_at = expires_at
        await db.flush()
        return token

    async def fetch_installation_repositories(self, token: str) -> list[dict[str, Any]]:
        async with httpx.AsyncClient(base_url=self.BASE_URL, timeout=15.0) as client:
            resp = await client.get(
                "/installation/repositories",
                params={"per_page": 100},
                headers={
                    "Authorization": f"Bearer {token}",
                    "Accept": "application/vnd.github+json",
                },
            )
            self._check_rate_limit(resp)
            resp.raise_for_status()
            return resp.json().get("repositories", [])

    async def fetch_repo_issues_and_prs(
        self,
        token: str,
        full_name: str,
        since_iso: str,
    ) -> list[dict[str, Any]]:
        async with httpx.AsyncClient(base_url=self.BASE_URL, timeout=15.0) as client:
            resp = await client.get(
                f"/repos/{full_name}/issues",
                params={"state": "all", "since": since_iso, "per_page": 50},
                headers={
                    "Authorization": f"Bearer {token}",
                    "Accept": "application/vnd.github+json",
                },
            )
            self._check_rate_limit(resp)
            resp.raise_for_status()
            return resp.json()

    async def fetch_repo_releases(self, token: str, full_name: str) -> list[dict[str, Any]]:
        async with httpx.AsyncClient(base_url=self.BASE_URL, timeout=15.0) as client:
            resp = await client.get(
                f"/repos/{full_name}/releases",
                params={"per_page": 10},
                headers={
                    "Authorization": f"Bearer {token}",
                    "Accept": "application/vnd.github+json",
                },
            )
            self._check_rate_limit(resp)
            resp.raise_for_status()
            return resp.json()

    @staticmethod
    def _check_rate_limit(resp: httpx.Response) -> None:
        if resp.status_code in (403, 429):
            remaining = resp.headers.get("X-RateLimit-Remaining")
            retry_after = resp.headers.get("Retry-After")
            if retry_after or remaining == "0":
                raise GitHubRateLimitError(int(retry_after or 60))


def compute_repository_health_signals(
    repo: Repository,
    external_objects: list[ExternalObject],
) -> list[dict[str, Any]]:
    """Return concrete, explainable health signals rather than an opaque vanity score."""
    now = datetime.now(UTC)
    signals: list[dict[str, Any]] = []

    if not repo.has_readme:
        signals.append(
            {
                "code": "MISSING_README",
                "severity": "warning",
                "message": "Repository is missing a detected README.",
            }
        )

    stale_prs = [
        obj
        for obj in external_objects
        if obj.object_type == "pull_request"
        and obj.state == "open"
        and obj.provider_updated_at is not None
        and (now - obj.provider_updated_at.replace(tzinfo=UTC)).days >= 14
    ]
    if stale_prs:
        signals.append(
            {
                "code": "STALE_OPEN_PRS",
                "severity": "warning",
                "count": len(stale_prs),
                "message": f"{len(stale_prs)} open pull request(s) untouched for 14+ days.",
            }
        )

    failed_checks = [
        obj
        for obj in external_objects
        if obj.object_type == "ci_check" and obj.state in {"failure", "failed"}
    ]
    if failed_checks:
        signals.append(
            {
                "code": "FAILED_CI_CHECKS",
                "severity": "error",
                "count": len(failed_checks),
                "message": f"{len(failed_checks)} failing CI check(s) detected.",
            }
        )

    return signals


async def process_github_webhook_payload(
    db: AsyncSession,
    delivery_id: str,
    event_type: str,
    payload: dict[str, Any],
) -> dict[str, Any]:
    """Normalize a verified GitHub webhook delivery into external objects & timeline events."""
    delivery = await db.scalar(select(WebhookDelivery).where(WebhookDelivery.delivery_id == delivery_id))
    inst_id = str(payload.get("installation", {}).get("id", ""))

    connection = await db.scalar(
        select(IntegrationConnection).where(
            IntegrationConnection.provider == "github",
            IntegrationConnection.installation_id == inst_id,
            IntegrationConnection.disconnected_at.is_(None),
        )
    )
    if connection is None:
        if delivery:
            delivery.status = "ignored_unknown_installation"
            delivery.processed_at = datetime.now(UTC)
            await db.commit()
        return {"status": "ignored", "reason": "unknown_installation"}

    repo_payload = payload.get("repository") or {}
    ext_repo_id = str(repo_payload.get("id", ""))
    repo: Repository | None = None
    if ext_repo_id:
        repo = await db.scalar(
            select(Repository).where(
                Repository.connection_id == connection.id,
                Repository.external_repo_id == ext_repo_id,
            )
        )
        if repo is None and repo_payload.get("full_name"):
            owner, _, name = repo_payload["full_name"].partition("/")
            repo = Repository(
                workspace_id=connection.workspace_id,
                connection_id=connection.id,
                external_repo_id=ext_repo_id,
                owner=owner,
                name=name or repo_payload["full_name"],
                full_name=repo_payload["full_name"],
                default_branch=repo_payload.get("default_branch", "main"),
                visibility="private" if repo_payload.get("private", True) else "public",
                primary_language=repo_payload.get("language"),
                description=repo_payload.get("description") or "",
                last_pushed_at=datetime.now(UTC),
            )
            db.add(repo)
            await db.flush()

    now = datetime.now(UTC)
    linked_projects = []
    if repo is not None:
        linked_projects = (
            await db.scalars(
                select(ProjectRepository.project_id).where(ProjectRepository.repository_id == repo.id)
            )
        ).all()

    summary = f"GitHub {event_type} event"
    obj_id_str = delivery_id
    obj_url = repo_payload.get("html_url", "")

    if event_type in {"issues", "pull_request"} and repo is not None:
        item = payload.get("issue") if event_type == "issues" else payload.get("pull_request")
        if item:
            obj_type = "issue" if event_type == "issues" else "pull_request"
            ext_id = f"{obj_type}-{item['id']}"
            state = "merged" if item.get("merged") else item.get("state", "open")
            existing_obj = await db.scalar(
                select(ExternalObject).where(
                    ExternalObject.provider == "github",
                    ExternalObject.installation_id == inst_id,
                    ExternalObject.external_id == ext_id,
                )
            )
            if existing_obj is None:
                existing_obj = ExternalObject(
                    workspace_id=connection.workspace_id,
                    connection_id=connection.id,
                    repository_id=repo.id,
                    provider="github",
                    installation_id=inst_id,
                    external_id=ext_id,
                    object_type=obj_type,
                    state=state,
                    title=item.get("title", "")[:500],
                    author=item.get("user", {}).get("login", ""),
                    url=item.get("html_url", ""),
                    provider_updated_at=now,
                )
                db.add(existing_obj)
                await db.flush()
            else:
                existing_obj.state = state
                existing_obj.title = item.get("title", existing_obj.title)[:500]
                existing_obj.provider_updated_at = now

            obj_id_str = str(existing_obj.id)
            obj_url = existing_obj.url
            action = payload.get("action", "updated")
            summary = f"{obj_type.replace('_', ' ').title()} {action}: {existing_obj.title}"

    elif event_type == "push" and repo is not None:
        commits = payload.get("commits", [])
        ref = payload.get("ref", "").replace("refs/heads/", "")
        repo.last_pushed_at = now
        summary = f"Pushed {len(commits)} commit(s) to {repo.full_name} ({ref})"

    elif event_type == "release" and repo is not None:
        rel = payload.get("release", {})
        tag = rel.get("tag_name", "")
        summary = f"Published release {tag} on {repo.full_name}"
        obj_url = rel.get("html_url", obj_url)

    db.add(
        ExternalEvent(
            workspace_id=connection.workspace_id,
            connection_id=connection.id,
            repository_id=repo.id if repo else None,
            delivery_id=delivery_id,
            provider="github",
            event_type=event_type,
            source_reference_json={"repository": repo.full_name if repo else None, "url": obj_url},
            occurred_at=now,
            minimal_payload_json={"action": payload.get("action")},
        )
    )

    for project_id in linked_projects:
        db.add(
            ActivityEvent(
                workspace_id=connection.workspace_id,
                project_id=project_id,
                source="github",
                event_type=f"github.{event_type}",
                source_type="external_object" if event_type in {"issues", "pull_request"} else "repository",
                source_id=obj_id_str,
                source_url=obj_url,
                summary=summary,
                occurred_at=now,
            )
        )
        db.add(
            WorkGraphEdge(
                workspace_id=connection.workspace_id,
                source_node_type="project",
                source_node_id=str(project_id),
                target_node_type="external_object" if event_type in {"issues", "pull_request"} else "repository",
                target_node_id=obj_id_str,
                edge_type="related_to",
            )
        )

    connection.last_sync_at = now
    if delivery:
        delivery.status = "processed"
        delivery.processed_at = now
    await db.commit()
    return {"status": "processed", "delivery_id": delivery_id, "linked_projects": len(linked_projects)}


async def sync_connection_repositories(
    db: AsyncSession,
    connection: IntegrationConnection,
    client: GitHubAppClient,
    history_window_days: int = 30,
) -> int:
    """Bounded backfill of repositories, issues, PRs, and releases for a GitHub App installation."""
    token = await client.get_installation_token(db, connection)
    gh_repos = await client.fetch_installation_repositories(token)
    since_iso = (datetime.now(UTC) - timedelta(days=history_window_days)).isoformat()
    processed = 0

    for item in gh_repos:
        ext_repo_id = str(item["id"])
        repo = await db.scalar(
            select(Repository).where(
                Repository.connection_id == connection.id,
                Repository.external_repo_id == ext_repo_id,
            )
        )
        owner, _, name = item["full_name"].partition("/")
        if repo is None:
            repo = Repository(
                workspace_id=connection.workspace_id,
                connection_id=connection.id,
                external_repo_id=ext_repo_id,
                owner=owner,
                name=name or item["full_name"],
                full_name=item["full_name"],
                default_branch=item.get("default_branch", "main"),
                visibility="private" if item.get("private", True) else "public",
                primary_language=item.get("language"),
                topics_json=item.get("topics", []),
                description=item.get("description") or "",
                last_pushed_at=datetime.now(UTC),
            )
            db.add(repo)
            await db.flush()
        processed += 1

        for issue in await client.fetch_repo_issues_and_prs(token, item["full_name"], since_iso):
            obj_type = "pull_request" if "pull_request" in issue else "issue"
            ext_id = f"{obj_type}-{issue['id']}"
            existing = await db.scalar(
                select(ExternalObject).where(
                    ExternalObject.provider == "github",
                    ExternalObject.installation_id == connection.installation_id,
                    ExternalObject.external_id == ext_id,
                )
            )
            if existing is None:
                db.add(
                    ExternalObject(
                        workspace_id=connection.workspace_id,
                        connection_id=connection.id,
                        repository_id=repo.id,
                        provider="github",
                        installation_id=connection.installation_id,
                        external_id=ext_id,
                        object_type=obj_type,
                        state=issue.get("state", "open"),
                        title=issue.get("title", "")[:500],
                        author=issue.get("user", {}).get("login", ""),
                        url=issue.get("html_url", ""),
                        provider_updated_at=datetime.now(UTC),
                    )
                )
                processed += 1

        for rel in await client.fetch_repo_releases(token, item["full_name"]):
            ext_id = f"release-{rel['id']}"
            existing_rel = await db.scalar(
                select(ExternalObject).where(
                    ExternalObject.provider == "github",
                    ExternalObject.installation_id == connection.installation_id,
                    ExternalObject.external_id == ext_id,
                )
            )
            if existing_rel is None:
                db.add(
                    ExternalObject(
                        workspace_id=connection.workspace_id,
                        connection_id=connection.id,
                        repository_id=repo.id,
                        provider="github",
                        installation_id=connection.installation_id,
                        external_id=ext_id,
                        object_type="release",
                        state="published",
                        title=rel.get("name") or rel.get("tag_name", "release"),
                        author=rel.get("author", {}).get("login", ""),
                        url=rel.get("html_url", ""),
                        provider_updated_at=datetime.now(UTC),
                    )
                )
                processed += 1

    await db.commit()
    return processed


def suggest_project_mappings(projects: list[Any], repos: list[Repository]) -> list[dict[str, Any]]:
    """Suggest likely Project <-> Repository pairings using name/slug and stack heuristics."""
    suggestions: list[dict[str, Any]] = []
    for repo in repos:
        repo_tokens = set(repo.name.lower().replace("_", "-").split("-"))
        for proj in projects:
            proj_tokens = set(proj.slug.lower().split("-"))
            overlap = repo_tokens & proj_tokens
            score = 0.0
            reason = ""
            if proj.slug.lower() == repo.name.lower():
                score = 0.95
                reason = "Exact slug match"
            elif overlap:
                score = min(0.85, 0.45 + 0.2 * len(overlap))
                reason = f"Shared token(s): {', '.join(sorted(overlap))}"
            elif repo.primary_language and repo.primary_language.lower() in [
                t.lower() for t in (proj.tech_stack_json or [])
            ]:
                score = 0.35
                reason = f"Shared primary language: {repo.primary_language}"
            if score > 0.0:
                suggestions.append(
                    {
                        "project_id": str(proj.id),
                        "project_name": proj.name,
                        "repository_id": str(repo.id),
                        "repository_full_name": repo.full_name,
                        "confidence": round(score, 2),
                        "reason": reason,
                    }
                )
    suggestions.sort(key=lambda s: s["confidence"], reverse=True)
    return suggestions
