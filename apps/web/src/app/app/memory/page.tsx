"use client";

import { FormEvent, useState } from "react";
import { apiClient } from "@/lib/api";

interface SearchHit {
  source_type: string;
  source_id: string;
  title: string;
  excerpt: string;
  verification_status: string;
  score: number;
}

export default function MemorySearchPage() {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);

  async function onSearch(e: FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    const res = await apiClient.request<{ results: SearchHit[] }>("/memory/search", {
      method: "POST",
      body: JSON.stringify({ query }),
    });
    setHits(res.results);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-white">Project Memory & Search</h1>
        <p className="text-xs text-slate-400">
          Hybrid semantic, keyword, freshness, and provenance-weighted retrieval across your workspace.
        </p>
      </div>

      <form onSubmit={onSearch} className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search decisions, notes, tasks..."
          className="flex-1 rounded border border-navy-600 bg-navy-800 px-3 py-2 text-sm text-white"
        />
        <button
          type="submit"
          className="rounded bg-teal-500 px-4 py-2 text-xs font-medium text-navy-950 hover:bg-teal-400"
        >
          Search Memory
        </button>
      </form>

      <div className="space-y-3">
        {hits.map((h) => (
          <div key={h.source_id} className="rounded-lg border border-navy-600 bg-navy-800 p-4">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="uppercase text-teal-400">{h.source_type}</span>
              <span className="text-emerald-400">
                {h.verification_status} · score {h.score}
              </span>
            </div>
            <h2 className="mt-1 text-sm font-semibold text-white">{h.title}</h2>
            <p className="mt-1 text-xs text-slate-300">{h.excerpt}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
