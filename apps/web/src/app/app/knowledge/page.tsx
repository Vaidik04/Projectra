"use client";

import { FormEvent, useEffect, useState } from "react";
import { BookOpen, Lock, Plus, Trash2 } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { MarkdownViewer } from "@/components/ui/MarkdownViewer";
import { RelativeTime } from "@/components/ui/RelativeTime";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { apiClient } from "@/lib/api";

interface NoteDTO {
  id: string;
  project_id: string | null;
  title: string;
  content_md: string;
  tags: string[];
  visibility: string;
  version: number;
  updated_at: string;
}

export default function KnowledgePage() {
  const { projects, activeProjectId, pushToast } = useWorkspace();
  const [notes, setNotes] = useState<NoteDTO[]>([]);
  const [selectedTag, setSelectedTag] = useState<string>("all");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [visibility, setVisibility] = useState("workspace_cloud");
  const [tagsRaw, setTagsRaw] = useState("");
  const [projectId, setProjectId] = useState("");

  async function refresh() {
    const qs = activeProjectId ? `?project_id=${encodeURIComponent(activeProjectId)}` : "";
    const data = await apiClient.request<NoteDTO[]>(`/notes${qs}`);
    setNotes(data);
  }

  useEffect(() => {
    refresh().catch(() => {});
  }, [activeProjectId]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    await apiClient.request("/notes", {
      method: "POST",
      body: JSON.stringify({
        project_id: projectId || activeProjectId || null,
        title,
        content_md: content,
        visibility,
        tags: tagsRaw
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      }),
    });
    setTitle("");
    setContent("");
    setTagsRaw("");
    setDrawerOpen(false);
    pushToast("Note saved", "success");
    await refresh();
  }

  async function deleteNote(id: string) {
    await apiClient.request(`/notes/${id}`, { method: "DELETE" });
    pushToast("Note deleted", "info");
    await refresh();
  }

  const allTags = Array.from(new Set(notes.flatMap((n) => n.tags)));
  const visibleNotes = notes.filter(
    (n) => selectedTag === "all" || n.tags.includes(selectedTag),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Knowledge Library</h1>
          <p className="text-xs text-slate-400">
            Markdown notes and architecture references with version history and local-only privacy.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-teal-500 px-3 py-1.5 text-xs font-medium text-navy-950 hover:bg-teal-400"
        >
          <Plus className="h-3.5 w-3.5" />
          New Note
        </button>
      </div>

      {allTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {["all", ...allTags].map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setSelectedTag(tag)}
              className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] transition ${
                selectedTag === tag
                  ? "border-teal-500/60 bg-teal-500/15 text-teal-300"
                  : "border-navy-600 bg-navy-800 text-slate-400 hover:text-white"
              }`}
            >
              {tag === "all" ? "all notes" : `#${tag}`}
            </button>
          ))}
        </div>
      )}

      {visibleNotes.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No notes in this view yet"
          description="Capture troubleshooting notes, API references, or design ideas in Markdown."
          actionLabel="Write First Note"
          onAction={() => setDrawerOpen(true)}
        />
      ) : (
        <div className="space-y-3">
          {visibleNotes.map((n) => (
            <article key={n.id} className="rounded-xl border border-navy-600/80 bg-navy-800 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">{n.title}</h2>
                <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
                  {n.visibility === "local_only_ref" && (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
                      <Lock className="h-2.5 w-2.5" />
                      local-only
                    </span>
                  )}
                  <span>v{n.version}</span>
                  <span>·</span>
                  <RelativeTime iso={n.updated_at} />
                  <button
                    type="button"
                    onClick={() => deleteNote(n.id)}
                    aria-label={`Delete ${n.title}`}
                    className="ml-1 rounded p-1 text-slate-500 hover:bg-navy-900 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              {n.tags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {n.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded border border-navy-600 bg-navy-900 px-2 py-0.5 font-mono text-[10px] text-teal-400"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
              <div className="mt-3 border-t border-navy-700/70 pt-3">
                <MarkdownViewer content={n.content_md} />
              </div>
            </article>
          ))}
        </div>
      )}

      <SlideOverDrawer
        open={drawerOpen}
        title="New Knowledge Note"
        subtitle="Notes marked local-only are excluded from cloud semantic search."
        onClose={() => setDrawerOpen(false)}
      >
        <form onSubmit={onCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300">Title</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Note title..."
              className="mt-1 w-full rounded-md border border-navy-600 bg-navy-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300">Project</label>
              <select
                value={projectId || activeProjectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="mt-1 w-full rounded-md border border-navy-600 bg-navy-950 px-2.5 py-2 text-xs text-white"
              >
                <option value="">Workspace-wide</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">Visibility</label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value)}
                className="mt-1 w-full rounded-md border border-navy-600 bg-navy-950 px-2.5 py-2 text-xs text-white"
              >
                <option value="workspace_cloud">Cloud Indexed</option>
                <option value="local_only_ref">Local-Only (No AI Index)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Tags (comma-separated)</label>
            <input
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="architecture, postgres, offline"
              className="mt-1 w-full rounded-md border border-navy-600 bg-navy-950 px-3 py-2 font-mono text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Markdown Content</label>
            <textarea
              rows={8}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="## Summary&#10;- Key finding..."
              className="mt-1 w-full rounded-md border border-navy-600 bg-navy-950 px-3 py-2 font-mono text-xs text-white"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-md bg-teal-500 py-2 text-xs font-semibold text-navy-950 hover:bg-teal-400"
          >
            Save Note
          </button>
        </form>
      </SlideOverDrawer>
    </div>
  );
}
