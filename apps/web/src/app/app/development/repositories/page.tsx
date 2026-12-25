"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, GitBranch, Search } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { RelativeTime } from "@/components/ui/RelativeTime";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { apiClient } from "@/lib/api";

interface RepoItem {
  id: string;
  full_name: string;
  default_branch: string;
  visibility: string;
  primary_language: string | null;
  description: string;
  last_pushed_at: string | null;
  health_signals: Array<{ code: string; severity: string; message: string }>;
}

interface RepoDetail extends RepoItem {
  external_objects: Array<{
    id: string;
    object_type: string;
    state: string;
    title: string;
    url: string;
  }>;
}

export default function DevelopmentRepositoriesPage() {
  const router = useRouter();
  const [repos, setRepos] = useState<RepoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [onlyWarnings, setOnlyWarnings] = useState(false);
  const [detail, setDetail] = useState<RepoDetail | null>(null);

  useEffect(() => {
    apiClient
      .request<RepoItem[]>("/repositories")
      .then(setRepos)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function inspectRepo(id: string) {
    const data = await apiClient.request<RepoDetail>(`/repositories/${id}`);
    setDetail(data);
  }

  const visible = repos.filter((r) => {
    const matchesText =
      r.full_name.toLowerCase().includes(filter.toLowerCase()) ||
      (r.primary_language ?? "").toLowerCase().includes(filter.toLowerCase());
    const matchesHealth = !onlyWarnings || r.health_signals.length > 0;
    return matchesText && matchesHealth;
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-white">Development Center</h1>
        <p className="text-xs text-slate-400">
          Connected repositories with concrete, explainable health signals — never opaque scores.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg border border-navy-600/80 bg-navy-800/80 p-1 text-xs">
          <button
            type="button"
            onClick={() => setOnlyWarnings(false)}
            className={`rounded-md px-2.5 py-1 transition ${
              !onlyWarnings ? "bg-teal-500 font-medium text-navy-950" : "text-slate-400 hover:text-white"
            }`}
          >
            All ({repos.length})
          </button>
          <button
            type="button"
            onClick={() => setOnlyWarnings(true)}
            className={`rounded-md px-2.5 py-1 transition ${
              onlyWarnings ? "bg-teal-500 font-medium text-navy-950" : "text-slate-400 hover:text-white"
            }`}
          >
            With Signals ({repos.filter((r) => r.health_signals.length > 0).length})
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter repositories..."
            className="ui-input w-full pl-8"
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={GitBranch}
          title={repos.length === 0 ? "No repositories connected yet" : "No matching repositories"}
          description={
            repos.length === 0
              ? "Connect your read-only GitHub App to track PRs, issues, releases, and discrete health signals."
              : "Try clearing your search or health filter."
          }
          actionLabel={repos.length === 0 ? "Open Integrations" : undefined}
          onAction={repos.length === 0 ? () => router.push("/app/integrations") : undefined}
        />
      ) : (
        <div className="space-y-3">
          {visible.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => inspectRepo(r.id)}
              className="ui-card block w-full p-4 text-left hover:border-teal-500/60"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono text-sm font-semibold text-white">{r.full_name}</div>
                <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
                  <span className="text-teal-400">{r.primary_language ?? "unknown"}</span>
                  <span>·</span>
                  <span>{r.default_branch}</span>
                  <span>·</span>
                  <StatusBadge status={r.visibility} />
                  <span>·</span>
                  <RelativeTime iso={r.last_pushed_at} />
                </div>
              </div>
              {r.description && <p className="mt-1 text-xs text-slate-400">{r.description}</p>}
              {r.health_signals.length > 0 ? (
                <ul className="mt-3 space-y-1.5">
                  {r.health_signals.map((sig) => (
                    <li
                      key={sig.code}
                      className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs ${
                        sig.severity === "error"
                          ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                          : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                      }`}
                    >
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span className="font-mono text-[10px] uppercase">{sig.code}</span>
                      <span>{sig.message}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2.5 inline-flex items-center gap-1.5 text-xs text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  No active repository warnings
                </p>
              )}
            </button>
          ))}
        </div>
      )}

      <SlideOverDrawer
        open={Boolean(detail)}
        title={detail?.full_name ?? "Repository"}
        subtitle="External GitHub issues, pull requests, and releases (read-only projection)"
        onClose={() => setDetail(null)}
      >
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 font-mono text-[11px] text-slate-300">
              <StatusBadge status={detail.visibility} />
              <span>branch: {detail.default_branch}</span>
              <span>lang: {detail.primary_language ?? "n/a"}</span>
            </div>
            <div className="space-y-2">
              <h3 className="font-mono text-[11px] uppercase text-teal-400">
                External Objects ({detail.external_objects.length})
              </h3>
              {detail.external_objects.map((obj) => (
                <div key={obj.id} className="rounded-lg border border-navy-600 bg-navy-950 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge status={obj.object_type} />
                    <StatusBadge status={obj.state} />
                  </div>
                  <div className="mt-1.5 text-xs font-medium text-white">{obj.title}</div>
                  {obj.url && (
                    <a
                      href={obj.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 font-mono text-[10px] text-teal-400 hover:underline"
                    >
                      Open on GitHub
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  )}
                </div>
              ))}
              {detail.external_objects.length === 0 && (
                <p className="text-xs text-slate-500">
                  No issues, PRs, or releases imported for this repository yet.
                </p>
              )}
            </div>
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
