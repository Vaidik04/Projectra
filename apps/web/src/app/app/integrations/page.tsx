"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api";

interface ConnectionDTO {
  id: string;
  provider: string;
  external_account_login: string;
  installation_id: string;
  status: string;
  health_state: string;
  last_sync_at: string | null;
}

export default function IntegrationsPage() {
  const [connections, setConnections] = useState<ConnectionDTO[]>([]);

  async function refresh() {
    const res = await apiClient.request<ConnectionDTO[]>("/connections");
    setConnections(res);
  }

  useEffect(() => {
    refresh().catch(() => {});
  }, []);

  async function connectGitHub() {
    const res = await apiClient.request<{ install_url: string }>("/connections/github/install-url", {
      method: "POST",
    });
    window.open(res.install_url, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-white">Integrations</h1>
          <p className="text-xs text-slate-400">Read-only GitHub App connections with scoped repository access.</p>
        </div>
        <button
          type="button"
          onClick={connectGitHub}
          className="rounded bg-teal-500 px-3.5 py-2 text-xs font-medium text-navy-950 hover:bg-teal-400"
        >
          Connect GitHub App
        </button>
      </div>

      <div className="space-y-3">
        {connections.map((c) => (
          <div key={c.id} className="flex items-center justify-between rounded-lg border border-navy-600 bg-navy-800 p-4">
            <div>
              <div className="font-mono text-sm font-semibold text-white">
                {c.provider.toUpperCase()} · {c.external_account_login}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                installation {c.installation_id} · health {c.health_state}
              </div>
            </div>
            <button
              type="button"
              onClick={() => apiClient.request(`/connections/${c.id}/sync`, { method: "POST" })}
              className="rounded border border-teal-500/40 px-3 py-1 text-xs text-teal-400 hover:bg-teal-500/10"
            >
              Sync Now
            </button>
          </div>
        ))}
        {connections.length === 0 && <p className="text-xs text-slate-500">No integrations connected yet.</p>}
      </div>
    </div>
  );
}
