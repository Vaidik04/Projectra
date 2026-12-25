"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, GitBranch, Link2, Plug, RefreshCw, Unplug } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { RelativeTime } from "@/components/ui/RelativeTime";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { apiClient } from "@/lib/api";

interface ConnectionDTO {
  id: string;
  provider: string;
  external_account_login: string;
  installation_id: string;
  status: string;
  health_state: string;
  scopes: string[];
  last_sync_at: string | null;
}

interface SyncJobDTO {
  id: string;
  job_type: string;
  status: string;
  items_processed: number;
  created_at: string;
}

interface SyncErrorDTO {
  id: string;
  error_code: string;
  retry_count: number;
  created_at: string;
}

interface SuggestionDTO {
  project_id: string;
  project_name: string;
  repository_id: string;
  repository_full_name: string;
  confidence: number;
  reason: string;
}

export default function IntegrationsPage() {
  const { pushToast } = useWorkspace();
  const [connections, setConnections] = useState<ConnectionDTO[]>([]);
  const [jobs, setJobs] = useState<SyncJobDTO[]>([]);
  const [errors, setErrors] = useState<SyncErrorDTO[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestionDTO[]>([]);

  async function refresh() {
    const [c, j, e, s] = await Promise.all([
      apiClient.request<ConnectionDTO[]>("/connections"),
      apiClient.request<SyncJobDTO[]>("/sync-jobs"),
      apiClient.request<SyncErrorDTO[]>("/sync-errors"),
      apiClient.request<SuggestionDTO[]>("/connections/github/suggest-mappings"),
    ]);
    setConnections(c);
    setJobs(j);
    setErrors(e);
    setSuggestions(s);
  }

  useEffect(() => {
    refresh().catch(() => {});
  }, []);

  async function connectGitHub() {
    try {
      const res = await apiClient.request<{ install_url: string }>(
        "/connections/github/install-url",
        { method: "POST" },
      );
      window.open(res.install_url, "_blank", "noopener,noreferrer");
      pushToast("Opened GitHub App installation flow", "info");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Could not start GitHub setup", "error");
    }
  }

  async function triggerSync(id: string) {
    await apiClient.request(`/connections/${id}/sync`, { method: "POST" });
    pushToast("Sync job queued", "success");
    await refresh();
  }

  async function disconnect(id: string) {
    await apiClient.request(`/connections/${id}`, { method: "DELETE" });
    pushToast("Integration disconnected & credentials wiped", "info");
    await refresh();
  }

  async function acceptSuggestion(s: SuggestionDTO) {
    await apiClient.request(`/projects/${s.project_id}/repositories`, {
      method: "POST",
      body: JSON.stringify({ repository_id: s.repository_id, relationship_type: "primary" }),
    });
    pushToast(`Linked ${s.repository_full_name} → ${s.project_name}`, "success");
    await refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Integrations</h1>
          <p className="text-xs text-slate-400">
            Read-only GitHub App connections, mapping suggestions, and sync diagnostics.
          </p>
        </div>
        <button type="button" onClick={connectGitHub} className="ui-btn-primary">
          <GitBranch className="h-3.5 w-3.5" />
          Connect GitHub App
        </button>
      </div>

      {connections.length === 0 ? (
        <EmptyState
          icon={Plug}
          title="No integrations connected yet"
          description="Install the read-only Projectra GitHub App to import repositories, issues, PRs, and releases automatically."
          actionLabel="Connect GitHub App"
          onAction={connectGitHub}
        />
      ) : (
        <div className="space-y-3">
          {connections.map((c) => (
            <div key={c.id} className="ui-card flex flex-wrap items-center justify-between gap-4 p-4">
              <div>
                <div className="flex items-center gap-2 font-mono text-sm font-semibold text-white">
                  <span>
                    {c.provider.toUpperCase()} · {c.external_account_login}
                  </span>
                  <StatusBadge status={c.health_state} />
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-400">
                  installation {c.installation_id} · last sync <RelativeTime iso={c.last_sync_at} />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => triggerSync(c.id)}
                  className="ui-btn-secondary border-teal-500/40 text-teal-400"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Sync Now
                </button>
                <button
                  type="button"
                  onClick={() => disconnect(c.id)}
                  className="ui-btn-secondary text-rose-400 hover:border-rose-500/40"
                >
                  <Unplug className="h-3.5 w-3.5" />
                  Disconnect
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {suggestions.length > 0 && (
        <section className="ui-card space-y-3 p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-teal-400">
            Suggested Repository Mappings
          </h2>
          <div className="space-y-2">
            {suggestions.slice(0, 6).map((s) => (
              <div
                key={`${s.project_id}:${s.repository_id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-navy-600/70 bg-navy-900/70 px-3.5 py-2.5"
              >
                <div>
                  <div className="font-mono text-xs text-white">
                    {s.repository_full_name} → {s.project_name}
                  </div>
                  <div className="text-[11px] text-slate-400">{s.reason}</div>
                </div>
                <button
                  type="button"
                  onClick={() => acceptSuggestion(s)}
                  className="ui-btn-secondary border-teal-500/40 text-teal-400"
                >
                  <Link2 className="h-3 w-3" />
                  Link
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <section className="ui-card p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Recent Sync Jobs ({jobs.length})
          </h2>
          <div className="mt-3 space-y-2">
            {jobs.slice(0, 6).map((j) => (
              <div
                key={j.id}
                className="flex items-center justify-between rounded-md bg-navy-900/70 px-3 py-2 text-xs"
              >
                <span className="font-mono text-slate-200">{j.job_type}</span>
                <div className="flex items-center gap-2">
                  <StatusBadge status={j.status} />
                  <span className="font-mono text-[10px] text-slate-400">
                    <RelativeTime iso={j.created_at} />
                  </span>
                </div>
              </div>
            ))}
            {jobs.length === 0 && <p className="text-xs text-slate-500">No sync jobs yet.</p>}
          </div>
        </section>

        <section className="ui-card p-5">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
            Sync Diagnostics ({errors.length})
          </div>
          <div className="mt-3 space-y-2">
            {errors.slice(0, 6).map((err) => (
              <div
                key={err.id}
                className="flex items-center justify-between rounded-md border border-rose-500/20 bg-rose-500/5 px-3 py-2 text-xs"
              >
                <span className="font-mono text-rose-300">{err.error_code}</span>
                <span className="font-mono text-[10px] text-slate-400">
                  retries: {err.retry_count} · <RelativeTime iso={err.created_at} />
                </span>
              </div>
            ))}
            {errors.length === 0 && (
              <p className="text-xs text-emerald-400">All sync pipelines healthy — zero errors.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
