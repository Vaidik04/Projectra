"use client";

import { FormEvent, useState } from "react";
import { History, Search } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { RelativeTime } from "@/components/ui/RelativeTime";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { apiClient } from "@/lib/api";

interface SearchHit {
  source_type: string;
  source_id: string;
  title: string;
  excerpt: string;
  verification_status: string;
  score: number;
  observed_at: string;
}

const EXAMPLE_QUERIES = [
  "Why did I choose Room over PostgreSQL?",
  "offline backup",
  "PDF export memory",
  "Work Graph edges",
];

export default function MemorySearchPage() {
  const { activeProjectId, projects } = useWorkspace();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);

  async function executeSearch(q: string) {
    if (!q.trim()) return;
    setLoading(true);
    setSearched(true);
    try {
      const res = await apiClient.request<{ results: SearchHit[] }>("/memory/search", {
        method: "POST",
        body: JSON.stringify({ query: q.trim(), project_id: activeProjectId || null }),
      });
      setHits(res.results);
    } finally {
      setLoading(false);
    }
  }

  async function onSearch(e: FormEvent) {
    e.preventDefault();
    await executeSearch(query);
  }

  const scopeName = projects.find((p) => p.id === activeProjectId)?.name ?? "All Projects";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-white">Project Memory & Search</h1>
          <p className="text-xs text-slate-400">
            BM25 + semantic + freshness + provenance retrieval across{" "}
            <span className="font-mono text-teal-400">{scopeName}</span>.
          </p>
        </div>
      </div>

      <form onSubmit={onSearch} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search technical decisions, notes, and tasks..."
            className="ui-input w-full py-2.5 pl-9 text-sm"
          />
        </div>
        <button type="submit" disabled={loading} className="ui-btn-primary px-5">
          {loading ? "Searching..." : "Search"}
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-[10px] uppercase text-slate-500">Try:</span>
        {EXAMPLE_QUERIES.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => {
              setQuery(example);
              void executeSearch(example);
            }}
            className="rounded-full border border-navy-600 bg-navy-800 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-teal-500/50 hover:text-white"
          >
            {example}
          </button>
        ))}
      </div>

      {!searched ? (
        <EmptyState
          icon={History}
          title="Query your personal engineering memory"
          description="Search cloud-visible notes, accepted ADRs, and tasks. Local-only notes stay strictly excluded."
        />
      ) : hits.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching memory records"
          description="Try broader keywords or switch your top-bar project scope to All Projects."
        />
      ) : (
        <div className="space-y-3">
          {hits.map((h) => {
            const pct = Math.min(100, Math.round(h.score * 100));
            return (
              <div key={`${h.source_type}:${h.source_id}`} className="ui-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={h.source_type} />
                    <StatusBadge status={h.verification_status} />
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[10px] text-slate-400">
                    <span>relevance {h.score.toFixed(2)}</span>
                    <div className="h-1.5 w-14 overflow-hidden rounded-full bg-navy-950">
                      <div className="h-full bg-teal-400" style={{ width: `${pct}%` }} />
                    </div>
                    <RelativeTime iso={h.observed_at} />
                  </div>
                </div>
                <h2 className="mt-2 text-sm font-semibold text-white">{h.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">{h.excerpt}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
