"use client";

import { FormEvent, useEffect, useState } from "react";
import { Briefcase, Copy, Download, Plus } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { MarkdownViewer } from "@/components/ui/MarkdownViewer";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { StatusBadge } from "@/components/ui/StatusBadge";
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
  const { projects, activeProjectId, pushToast } = useWorkspace();
  const [entries, setEntries] = useState<PortfolioDTO[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [architecture, setArchitecture] = useState("");
  const [projectId, setProjectId] = useState("");

  async function refresh() {
    const data = await apiClient.request<PortfolioDTO[]>("/portfolio");
    setEntries(data);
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
        project_id: projectId || activeProjectId || null,
        title: title.trim(),
        summary_md: summary.trim(),
        architecture_md: architecture.trim(),
      }),
    });
    setTitle("");
    setSummary("");
    setArchitecture("");
    setDrawerOpen(false);
    pushToast("Portfolio case study saved", "success");
    await refresh();
  }

  function buildMarkdown(): string {
    const body = entries
      .map(
        (e) =>
          `## ${e.title}\n\n${e.summary_md}\n\n### Architecture\n${e.architecture_md}\n`,
      )
      .join("\n---\n\n");
    return `# Developer Portfolio & Case Studies\n\n${body}`;
  }

  function downloadMarkdownResume() {
    const blob = new Blob([buildMarkdown()], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "projectra-portfolio-resume.md";
    a.click();
    URL.revokeObjectURL(url);
    pushToast("Exported portfolio Markdown", "success");
  }

  async function copyAllMarkdown() {
    await navigator.clipboard.writeText(buildMarkdown());
    pushToast("Copied portfolio Markdown", "info");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Portfolio Studio</h1>
          <p className="text-xs text-slate-400">
            Turn verified projects and achievements into structured case studies and Markdown resumes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {entries.length > 0 && (
            <>
              <button type="button" onClick={copyAllMarkdown} className="ui-btn-secondary">
                <Copy className="h-3.5 w-3.5" />
                Copy
              </button>
              <button type="button" onClick={downloadMarkdownResume} className="ui-btn-secondary">
                <Download className="h-3.5 w-3.5" />
                Export .md
              </button>
            </>
          )}
          <button type="button" onClick={() => setDrawerOpen(true)} className="ui-btn-primary">
            <Plus className="h-3.5 w-3.5" />
            New Case Study
          </button>
        </div>
      </div>

      {entries.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No portfolio entries yet"
          description="Document your shipped projects with architecture highlights and export a clean Markdown resume anytime."
          actionLabel="Create First Case Study"
          onAction={() => setDrawerOpen(true)}
        />
      ) : (
        <div className="space-y-4">
          {entries.map((e) => (
            <article key={e.id} className="ui-card p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-white">{e.title}</h2>
                <StatusBadge status={e.publication_status} />
              </div>
              <div className="mt-3 border-t border-navy-700/70 pt-3">
                <MarkdownViewer content={e.summary_md} />
                {e.architecture_md && (
                  <div className="mt-3">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-teal-400">
                      Architecture
                    </div>
                    <MarkdownViewer content={e.architecture_md} />
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <SlideOverDrawer
        open={drawerOpen}
        title="New Portfolio Case Study"
        subtitle="Markdown is supported for both summary and architecture sections."
        onClose={() => setDrawerOpen(false)}
      >
        <form onSubmit={onCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300">Linked Project</label>
            <select
              value={projectId || activeProjectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="ui-input mt-1 w-full"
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
            <label className="block text-xs font-medium text-slate-300">Title</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., JewelBill Offline Billing Engine"
              className="ui-input mt-1 w-full"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">
              Problem & Verified Outcome
            </label>
            <textarea
              rows={4}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="What problem did you solve and what changed?"
              className="ui-input mt-1 w-full font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">
              Architecture Highlights
            </label>
            <textarea
              rows={4}
              value={architecture}
              onChange={(e) => setArchitecture(e.target.value)}
              placeholder="Key technical decisions, trade-offs, and stack..."
              className="ui-input mt-1 w-full font-mono"
            />
          </div>
          <button type="submit" className="ui-btn-primary w-full">
            Save Case Study
          </button>
        </form>
      </SlideOverDrawer>
    </div>
  );
}
