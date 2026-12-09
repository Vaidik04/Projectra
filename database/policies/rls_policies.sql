-- PostgreSQL Row-Level Security (RLS) policies for Projectra.
-- FastAPI sets `app.current_workspace_id` per transaction via SET LOCAL,
-- providing defense-in-depth alongside server-side WorkspaceContext checks.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

DO $$
DECLARE
    tbl text;
    workspace_tables text[] := ARRAY[
        'device_connections',
        'user_preferences',
        'audit_logs',
        'projects',
        'milestones',
        'project_tags',
        'integration_connections',
        'repositories',
        'external_objects',
        'external_events',
        'sync_jobs',
        'tasks',
        'task_labels',
        'sessions',
        'session_events',
        'activity_events',
        'notes',
        'technical_decisions',
        'documents',
        'memory_items',
        'memory_chunks',
        'memory_snapshots',
        'work_graph_edges',
        'achievements',
        'portfolio_entries',
        'content_drafts',
        'assistant_conversations',
        'assistant_actions',
        'skills',
        'notifications',
        'subscriptions',
        'usage_records',
        'data_export_jobs',
        'automation_rules'
    ];
BEGIN
    FOREACH tbl IN ARRAY workspace_tables LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('DROP POLICY IF EXISTS workspace_isolation_policy ON %I;', tbl);
        EXECUTE format(
            'CREATE POLICY workspace_isolation_policy ON %I '
            'USING (workspace_id::text = current_setting(''app.current_workspace_id'', true)) '
            'WITH CHECK (workspace_id::text = current_setting(''app.current_workspace_id'', true));',
            tbl
        );
    END LOOP;
END $$;
