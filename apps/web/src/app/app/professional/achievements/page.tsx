"use client";

import { FormEvent, useEffect, useState } from "react";
import { apiClient } from "@/lib/api";

interface AchievementDTO {
  id: string;
  title: string;
  summary: string;
  status: string;
  evidence: Array<{ id: string; evidence_type: string; external_url: string; excerpt: string }>;
}

export default function AchievementsPage() {
  const [items, setItems] = useState<AchievementDTO[]>([]);
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");

  async function refresh() {
    const res = await apiClient.request<AchievementDTO[]>("/achievements");
    setItems(res);
  }

  useEffect(() => {
    refresh().catch(() => {});
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !summary.trim()) return;
    await apiClient.request("/achievements", {
      method: "POST",
      body: JSON.stringify({ title, summary }),
    });
    setTitle("");
    setSummary("");
    await refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">Achievements & Evidence</h1>
        <p className="text-xs text-slate-400">Verified accomplishments backed by PRs, releases, and sessions.</p>
      </div>

      <form onSubmit={onCreate} className="space-y-3 rounded-lg border border-navy-600 bg-navy-800 p-4">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Achievement title..."
          className="w-full rounded border border-navy-600 bg-navy-900 px-3 py-2 text-sm text-white"
        />
        <textarea
          rows={2}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Measurable impact summary..."
          className="w-full rounded border border-navy-600 bg-navy-900 px-3 py-2 text-xs text-white"
        />
        <button
          type="submit"
          className="rounded bg-teal-500 px-4 py-1.5 text-xs font-medium text-navy-950 hover:bg-teal-400"
        >
          Create Draft Achievement
        </button>
      </form>

      <div className="space-y-3">
        {items.map((a) => (
          <div key={a.id} className="rounded-lg border border-navy-600 bg-navy-800 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">{a.title}</h2>
              <span className="font-mono text-[11px] uppercase text-emerald-400">{a.status}</span>
            </div>
            <p className="mt-1 text-xs text-slate-300">{a.summary}</p>
            {a.evidence.length > 0 && (
              <div className="mt-2 font-mono text-[11px] text-teal-400">
                Evidence attached: {a.evidence.length} record(s)
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
