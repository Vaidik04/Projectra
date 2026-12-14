"use client";

import { FormEvent, useEffect, useState } from "react";
import { Check, Copy, PenTool, Plus } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { MarkdownViewer } from "@/components/ui/MarkdownViewer";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { apiClient } from "@/lib/api";

interface DraftDTO {
  id: string;
  channel: string;
  title: string;
  body_md: string;
  status: string;
}

export default function ContentStudioPage() {
  const { pushToast } = useWorkspace();
  const [drafts, setDrafts] = useState<DraftDTO[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [channel, setChannel] = useState("linkedin");
  const [title, setTitle] = useState("");
  const [bodyMd, setBodyMd] = useState("");

  async function refresh() {
    const res = await apiClient.request<DraftDTO[]>("/content/drafts");
    setDrafts(res);
  }

  useEffect(() => {
    refresh().catch(() => {});
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !bodyMd.trim()) return;
    await apiClient.request("/content/drafts", {
      method: "POST",
      body: JSON.stringify({ channel, title, body_md: bodyMd }),
    });
    setTitle("");
    setBodyMd("");
    setDrawerOpen(false);
    pushToast("Content draft created", "success");
    await refresh();
  }

  async function approve(id: string) {
    await apiClient.request(`/content/drafts/${id}/approve`, { method: "POST" });
    pushToast("Draft approved for publishing", "success");
    await refresh();
  }

  async function copyBody(text: string) {
    await navigator.clipboard.writeText(text);
    pushToast("Copied draft to clipboard", "info");
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Build in Public Studio</h1>
          <p className="text-xs text-slate-400">
            Verified activity → selected evidence → draft → explicit user approval.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-teal-500 px-3 py-1.5 text-xs font-medium text-navy-950 hover:bg-teal-400"
        >
          <Plus className="h-3.5 w-3.5" />
          New Draft
        </button>
      </div>

      {drafts.length === 0 ? (
        <EmptyState
          icon={PenTool}
          title="No content drafts yet"
          description="Create a LinkedIn post, release note, or devlog grounded in your verified achievements."
          actionLabel="Create Draft"
          onAction={() => setDrawerOpen(true)}
        />
      ) : (
        <div className="space-y-3">
          {drafts.map((d) => (
            <div key={d.id} className="rounded-xl border border-navy-600/80 bg-navy-800 p-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs uppercase text-teal-400">{d.channel}</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                    d.status === "approved"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-navy-900 text-slate-300"
                  }`}
                >
                  {d.status}
                </span>
              </div>
              <h2 className="mt-1.5 text-sm font-semibold text-white">{d.title}</h2>
              <div className="mt-3 border-t border-navy-700/70 pt-3">
                <MarkdownViewer content={d.body_md} />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {d.status !== "approved" && (
                  <button
                    type="button"
                    onClick={() => approve(d.id)}
                    className="inline-flex items-center gap-1 rounded bg-teal-500 px-3 py-1 text-xs font-medium text-navy-950 hover:bg-teal-400"
                  >
                    <Check className="h-3 w-3" />
                    Approve Draft
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => copyBody(d.body_md)}
                  className="inline-flex items-center gap-1 rounded border border-navy-600 bg-navy-900 px-3 py-1 text-xs text-slate-300 hover:text-white"
                >
                  <Copy className="h-3 w-3" />
                  Copy Markdown
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <SlideOverDrawer
        open={drawerOpen}
        title="New Content Draft"
        subtitle="Drafts are never auto-published without your approval."
        onClose={() => setDrawerOpen(false)}
      >
        <form onSubmit={onCreate} className="space-y-4">
          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            className="w-full rounded-md border border-navy-600 bg-navy-950 px-3 py-2 text-xs text-white"
          >
            <option value="linkedin">LinkedIn Post</option>
            <option value="release_notes">Release Notes</option>
            <option value="technical_article">Technical Article</option>
            <option value="case_study">Case Study</option>
          </select>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Draft title..."
            className="w-full rounded-md border border-navy-600 bg-navy-950 px-3 py-2 text-sm text-white"
          />
          <textarea
            required
            rows={8}
            value={bodyMd}
            onChange={(e) => setBodyMd(e.target.value)}
            placeholder="Write your draft in Markdown..."
            className="w-full rounded-md border border-navy-600 bg-navy-950 px-3 py-2 font-mono text-xs text-white"
          />
          <button type="submit" className="w-full rounded-md bg-teal-500 py-2 text-xs font-semibold text-navy-950">
            Save Draft
          </button>
        </form>
      </SlideOverDrawer>
    </div>
  );
}
