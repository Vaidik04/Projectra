-- Row-Level Security (RLS) defense-in-depth for all workspace-owned tables.
-- FastAPI sets `app.current_workspace_id` per transaction via SET LOCAL.

DO $$
DECLARE
    tbl TEXT;
    workspace_tables TEXT[] := ARRAY[
        'device_connections', 'user_preferences', 'audit_logs',
        'projects', 'project_goals', 'milestones', 'project_links',
        'integration_connections', 'repositories', 'project_repositories',
        'external_objects', 'external_events', 'sync_jobs', 'sync_errors',
        'tasks', 'task_external_links', 'sessions', 'session_events',
        'activity_events', 'notes', 'technical_decisions', 'memory_items',
        'memory_chunks', 'memory_snapshots', 'work_graph_edges',
        'achievements', 'achievement_evidence', 'portfolio_entries',
        'content_drafts', 'assistant_actions', 'notifications',
        'subscriptions', 'usage_records', 'data_export_jobs'
    ];
BEGIN
    FOREACH tbl IN ARRAY workspace_tables LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('DROP POLICY IF EXISTS workspace_isolation ON %I;', tbl);
        EXECUTE format(
            'CREATE POLICY workspace_isolation ON %I USING (workspace_id = NULLIF(current_setting(''app.current_workspace_id'', true), '''')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting(''app.current_workspace_id'', true), '''')::uuid);',
            tbl
        );
    END LOOP;
END $$;
