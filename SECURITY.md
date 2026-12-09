# Security & Privacy Architecture

Projectra is built on the assumption that individual developers will only connect real work if their private repositories, notes, and local sessions remain strictly under their control.

## Threat Model & Protections

| Risk | Mitigation in Projectra |
| :--- | :--- |
| Cross-tenant data access | PostgreSQL Row-Level Security (RLS) on every workspace-owned table + mandatory server-side `WorkspaceContext` resolution (client `workspace_id` values are ignored for authorization). |
| Credential exposure | Provider tokens in `encrypted_credentials` are encrypted at rest with AES-256-GCM envelope encryption. GitHub App private keys live strictly server-side. VS Code tokens use `ExtensionContext.secrets`. |
| Forged GitHub webhooks | `POST /api/v1/webhooks/github` verifies `X-Hub-Signature-256` against raw request bytes using constant-time `hmac.compare_digest` before enqueuing. |
| Duplicate webhook delivery | `X-GitHub-Delivery` UUIDs are persisted in `webhook_deliveries` with a unique constraint for idempotent processing. |
| Prompt injection via untrusted repo data | Commit messages, PR titles, and issue bodies are wrapped as untrusted data blocks in AI prompts. Mutating tools (`create_task`, `create_note`, `create_achievement_draft`) require explicit user approval via `POST /api/v1/assistant/actions/{id}/approve`. |
| Excess IDE telemetry | The VS Code extension collects workspace identity, git remote/branch, and session timestamps. File contents, terminal output, screenshots, and keystrokes are **never** collected. Restricted Mode disables automated git subprocess inspection. |

## User Privacy Controls

Every user can, without contacting support:
- Inspect connected integrations and active VS Code devices (`GET /api/v1/devices`).
- Revoke any device or disconnect any integration immediately (`DELETE /api/v1/devices/{id}`, `DELETE /api/v1/connections/{id}`).
- Keep notes marked `local_only_ref` out of cloud semantic indexing.
- Export their entire workspace as structured JSON/Markdown (`POST /api/v1/data-export`).
- Request full account & workspace deletion (`POST /api/v1/account/deletion-request`).

## Reporting Vulnerabilities

Please report security issues privately to `security@projectra.dev` rather than opening a public issue.
