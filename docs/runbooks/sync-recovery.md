# Sync Recovery & Webhook Operations Runbook

## Webhook Signature Failures
1. Verify `GITHUB_WEBHOOK_SECRET` matches the GitHub App configuration.
2. Confirm the proxy/load-balancer is not mutating raw request bodies before `POST /api/v1/webhooks/github`.
3. Inspect `webhook_deliveries` where `signature_valid = false`.

## Missed Webhooks / Rate Limiting
1. Check `sync_jobs` and `sync_errors` for `403` / `429` GitHub rate-limit responses.
2. Trigger manual reconciliation via `POST /api/v1/connections/{id}/sync` or wait for the Celery Beat periodic reconciliation job.
3. Verify installation token refresh (`encrypted_credentials.expires_at` refreshes automatically before 60-minute expiry).
