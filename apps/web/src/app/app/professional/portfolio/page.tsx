"use client";

import { FormEvent, useEffect, useState } from "react";
import type { ProjectDTO } from "@projectra/contracts";
import { apiClient } from "@/lib/api";

interface PortfolioDTO {
  id: string;
  title: string;
  slug: string;
  summary_md: string;
  architecture_md: string;
  technology_stack: string[];
  publication_status: string;
}

export default function PortfolioPage() {
  const [entries, setEntries] = useState<PortfolioDTO[]>([]);
  const [projects, setProjects] = useState<ProjectDTO[]>([]);
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [architecture, setArchitecture] = useState("");
  const [projectId, setProjectId] = useState("");

  async function refresh() {
    const [e, p] = await Promise.all([
      apiClient.request<PortfolioDTO[]>("/portfolio"),
      apiClient.listProjects(),
    ]);
    setEntries(e);
    setProjects(p);
    if (!projectId && p[0]) setProjectId(p[0].id);
  }

  useEffect(() => {
    refresh().catch(() => {});
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    await apiClient.request("/portfolio/entries", {
      method: "POST",
      body: JSON.stringify({
        project_id: projectId || null,
        title,
        summary_md: summary,
        architecture_md: architecture,
      }),
    });
    setTitle("");
    setSummary("");
    setArchitecture("");
    await refresh();
  }

  function downloadMarkdownResume() {
    const md = entries
      .map(
        (e) =>
          `## ${e.title}\n\n${e.summary_md}\n\n### Architecture\n${e.architecture_md}\n`,
      )
      .join("\n---\n\n");
    const blob = new Blob([`# Developer Portfolio & Case Studies\n\n${md}`], {
      type: "text/markdown",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "projectra-portfolio-resume.md";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-white">Portfolio Studio</h1>
          <p className="text-xs text-slate-400">
            Turn verified projects and achievements into structured case studies and Markdown resumes.
          </p>
        </div>
        <button
          type="button"
          onClick={downloadMarkdownResume}
          disabled={entries.length === 0}
          className="rounded border border-teal-500/40 px-3 py-1.5 text-xs text-teal-400 hover:bg-teal-500/10 disabled:opacity-40"
        >
          Export Resume (.md)
        </button>
      </div>

      <form onSubmit={onCreate} className="space-y-3 rounded-lg border border-navy-600 bg-navy-800 p-4">
        <select
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          className="rounded border border-navy-600 bg-navy-900 px-3 py-1.5 text-xs text-white"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Case study title..."
          className="w-full rounded border border-navy-600 bg-navy-900 px-3 py-2 text-sm text-white"
        />
        <textarea
          rows={2}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Problem & verified outcome..."
          className="w-full rounded border border-navy-600 bg-navy-900 px-3 py-2 text-xs text-white"
        />
        <textarea
          rows={2}
          value={architecture}
          onChange={(e) => setArchitecture(e.target.value)}
          placeholder="Architecture highlights..."
          className="w-full rounded border border-navy-600 bg-navy-900 px-3 py-2 text-xs text-white"
        />
        <button type="submit" className="rounded bg-teal-500 px-4 py-1.5 text-xs font-medium text-navy-950">
          Save Portfolio Entry
        </button>
      </form>

      <div className="space-y-3">
        {entries.map((e) => (
          <div key={e.id} className="rounded-lg border border-navy-600 bg-navy-800 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">{e.title}</h2>
              <span className="font-mono text-[11px] uppercase text-teal-400">{e.publication_status}</span>
            </div>
            <p className="mt-1 text-xs text-slate-300">{e.summary_md}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
