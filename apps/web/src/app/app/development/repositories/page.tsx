"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api";

interface RepoItem {
  id: string;
  full_name: string;
  default_branch: string;
  visibility: string;
  primary_language: string | null;
  health_signals: Array<{ code: string; severity: string; message: string }>;
}

export default function DevelopmentRepositoriesPage() {
  const [repos, setRepos] = useState<RepoItem[]>([]);

  useEffect(() => {
    apiClient.request<RepoItem[]>("/repositories").then(setRepos).catch(() => {});
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-white">Development Center</h1>
        <p className="text-xs text-slate-400">
          Connected repositories and discrete health signals (no unexplained vanity scores).
        </p>
      </div>

      <div className="space-y-3">
        {repos.map((r) => (
          <div key={r.id} className="rounded-lg border border-navy-600 bg-navy-800 p-4">
            <div className="flex items-center justify-between">
              <div className="font-mono text-sm font-semibold text-white">{r.full_name}</div>
              <div className="font-mono text-xs text-teal-400">
                {r.primary_language ?? "unknown"} · {r.default_branch} · {r.visibility}
              </div>
            </div>
            {r.health_signals.length > 0 ? (
              <ul className="mt-3 space-y-1">
                {r.health_signals.map((sig) => (
                  <li key={sig.code} className="text-xs text-amber-300">
                    [{sig.code}] {sig.message}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-emerald-400">No active repository health warnings.</p>
            )}
          </div>
        ))}
        {repos.length === 0 && (
          <p className="text-xs text-slate-500">No repositories imported yet. Connect GitHub in Integrations.</p>
        )}
      </div>
    </div>
  );
}
