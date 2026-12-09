"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api";

interface DraftDTO {
  id: string;
  channel: string;
  title: string;
  body_md: string;
  status: string;
}

export default function ContentStudioPage() {
  const [drafts, setDrafts] = useState<DraftDTO[]>([]);

  async function refresh() {
    const res = await apiClient.request<DraftDTO[]>("/content/drafts");
    setDrafts(res);
  }

  useEffect(() => {
    refresh().catch(() => {});
  }, []);

  async function approve(id: string) {
    await apiClient.request(`/content/drafts/${id}/approve`, { method: "POST" });
    await refresh();
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-white">Build in Public Studio</h1>
        <p className="text-xs text-slate-400">
          Every post follows: Verified activity → selected evidence → draft → explicit user approval.
        </p>
      </div>

      <div className="space-y-3">
        {drafts.map((d) => (
          <div key={d.id} className="rounded-lg border border-navy-600 bg-navy-800 p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs uppercase text-teal-400">{d.channel}</span>
              <span className="font-mono text-xs text-slate-300">{d.status}</span>
            </div>
            <h2 className="mt-1 text-sm font-semibold text-white">{d.title}</h2>
            <p className="mt-2 whitespace-pre-wrap text-xs text-slate-300">{d.body_md}</p>
            {d.status !== "approved" && (
              <button
                type="button"
                onClick={() => approve(d.id)}
                className="mt-3 rounded bg-teal-500 px-3 py-1 text-xs font-medium text-navy-950 hover:bg-teal-400"
              >
                Approve Draft
              </button>
            )}
          </div>
        ))}
        {drafts.length === 0 && <p className="text-xs text-slate-500">No content drafts yet.</p>}
      </div>
    </div>
  );
}
