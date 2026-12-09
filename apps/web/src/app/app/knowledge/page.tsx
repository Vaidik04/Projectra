"use client";

import { FormEvent, useEffect, useState } from "react";
import { apiClient } from "@/lib/api";

interface NoteDTO {
  id: string;
  title: string;
  content_md: string;
  visibility: string;
  version: number;
}

export default function KnowledgePage() {
  const [notes, setNotes] = useState<NoteDTO[]>([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  async function refresh() {
    const data = await apiClient.request<NoteDTO[]>("/notes");
    setNotes(data);
  }

  useEffect(() => {
    refresh().catch(() => {});
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    await apiClient.request("/notes", {
      method: "POST",
      body: JSON.stringify({ title, content_md: content }),
    });
    setTitle("");
    setContent("");
    await refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">Knowledge Library</h1>
        <p className="text-xs text-slate-400">Markdown notes and technical decision records with revision history.</p>
      </div>

      <form onSubmit={onCreate} className="space-y-3 rounded-lg border border-navy-600 bg-navy-800 p-4">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Note title..."
          className="w-full rounded border border-navy-600 bg-navy-900 px-3 py-2 text-sm text-white"
        />
        <textarea
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Markdown notes..."
          className="w-full rounded border border-navy-600 bg-navy-900 px-3 py-2 font-mono text-xs text-white"
        />
        <button
          type="submit"
          className="rounded bg-teal-500 px-4 py-1.5 text-xs font-medium text-navy-950 hover:bg-teal-400"
        >
          Save Note
        </button>
      </form>

      <div className="space-y-3">
        {notes.map((n) => (
          <div key={n.id} className="rounded-lg border border-navy-600 bg-navy-800 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">{n.title}</h2>
              <span className="font-mono text-[11px] text-slate-400">
                v{n.version} · {n.visibility}
              </span>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-xs text-slate-300">{n.content_md}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
