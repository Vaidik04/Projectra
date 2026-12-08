# Security Policy & Threat Model

Projectra handles private repository metadata, architecture decisions, personal notes, and career records. Security and user control are foundational invariants, not launch-week add-ons.

## Reporting a Vulnerability

Please do **not** open a public GitHub issue for security vulnerabilities. Email `security@projectra.dev` (or contact the repository maintainer directly) with reproduction steps and affected endpoints.

## Core Security Controls

1. **Tenant & Workspace Isolation**
   - The backend never trusts a `workspace_id` supplied in a client request body as an authority check.
   - `WorkspaceContext` is resolved server-side from the authenticated Supabase JWT or scoped VS Code device token.
   - PostgreSQL Row-Level Security (`database/policies/rls_policies.sql`) enforces workspace isolation at the database layer as defense-in-depth.

2. **GitHub App & Webhook Verification**
   - Projectra uses a fine-grained GitHub App (read-only `metadata`, `issues`, `pull_requests`, `checks`, selective `contents`), never broad Personal Access Tokens.
   - Installation tokens expire every 60 minutes and are refreshed server-side.
   - Incoming webhooks verify `X-Hub-Signature-256` against the raw request body using constant-time `hmac.compare_digest` and deduplicate via `X-GitHub-Delivery`.

3. **VS Code Extension Safety**
   - Device tokens are stored exclusively in `ExtensionContext.secrets`.
   - Workspace Trust (`vscode.workspace.isTrusted`) is respected; Restricted Mode disables automated repository metadata probing.
   - File contents, terminal output, screenshots, and keystrokes are never collected by default.

4. **Prompt Injection & AI Guardrails**
   - External repository text (commits, PRs, issues, READMEs) is tagged as untrusted input and never allowed to invoke state-changing tools.
   - Any AI write action (`create_task`, `create_note`, `create_achievement_draft`) requires explicit user approval via `POST /api/v1/assistant/actions/{id}/approve`.
   - Every factual claim in `Resume Project` or AI Q&A is checked against workspace-owned source records.
