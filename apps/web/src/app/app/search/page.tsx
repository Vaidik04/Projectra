"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { apiClient } from "@/lib/api";

interface SearchHit {
  type: string;
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

export default function GlobalSearchPage() {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    const res = await apiClient.request<SearchHit[]>(`/search?q=${encodeURIComponent(query.trim())}`);
    setHits(res);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-white">Global Workspace Search</h1>
        <p className="text-xs text-slate-400">
          Search across projects, tasks, notes, ADRs, repositories, and achievements.
        </p>
      </div>

      <form onSubmit={onSubmit} className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search anything..."
          className="flex-1 rounded border border-navy-600 bg-navy-800 px-3 py-2 text-sm text-white"
        />
        <button type="submit" className="rounded bg-teal-500 px-4 py-2 text-xs font-medium text-navy-950">
          Search
        </button>
      </form>

      <div className="space-y-2">
        {hits.map((h) => (
          <Link
            key={`${h.type}:${h.id}`}
            href={h.href}
            className="flex items-center justify-between rounded border border-navy-600 bg-navy-800 px-4 py-3 hover:border-teal-500/50"
          >
            <div>
              <div className="text-sm font-medium text-white">{h.title}</div>
              <div className="font-mono text-[11px] text-slate-400">{h.subtitle}</div>
            </div>
            <span className="font-mono text-[11px] uppercase text-teal-400">{h.type}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
