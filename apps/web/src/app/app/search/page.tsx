"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { apiClient } from "@/lib/api";

interface SearchHit {
  type: string;
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

const TYPES = ["all", "project", "task", "note", "decision", "repository", "achievement"] as const;

export default function GlobalSearchPage() {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [typeFilter, setTypeFilter] = useState<(typeof TYPES)[number]>("all");
  const [searched, setSearched] = useState(false);

  async function runSearch(q: string) {
    if (!q.trim()) {
      setHits([]);
      setSearched(false);
      return;
    }
    setSearched(true);
    const res = await apiClient.search(q.trim());
    setHits(res);
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      void runSearch(query);
    }, 200);
    return () => clearTimeout(timer);
  }, [query]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    await runSearch(query);
  }

  const visible = hits.filter((h) => typeFilter === "all" || h.type === typeFilter);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-white">Global Workspace Search</h1>
        <p className="text-xs text-slate-400">
          Instant search across projects, tasks, notes, ADRs, repositories, and achievements.
        </p>
      </div>

      <form onSubmit={onSubmit} className="relative">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Type to search anything in your workspace..."
          className="ui-input w-full py-2.5 pl-9 text-sm"
        />
      </form>

      <div className="flex flex-wrap gap-1 rounded-lg border border-navy-600/80 bg-navy-800/80 p-1">
        {TYPES.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTypeFilter(t)}
            className={`rounded-md px-2.5 py-1 text-xs capitalize transition ${
              typeFilter === t
                ? "bg-teal-500 font-medium text-navy-950"
                : "text-slate-400 hover:text-white"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {!searched ? (
        <EmptyState
          icon={Search}
          title="Search your entire developer workspace"
          description="Results update live as you type and respect your personal workspace boundary."
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matches found"
          description="Try a different keyword or reset the entity filter above."
        />
      ) : (
        <div className="space-y-2">
          {visible.map((h) => (
            <Link
              key={`${h.type}:${h.id}`}
              href={h.href}
              className="ui-card flex items-center justify-between px-4 py-3 hover:border-teal-500/60"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-white">{h.title}</div>
                <div className="truncate font-mono text-[11px] text-slate-400">{h.subtitle}</div>
              </div>
              <StatusBadge status={h.type} className="ml-3 shrink-0" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
