"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { Award, Link2, PenTool, Plus } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { apiClient } from "@/lib/api";

interface AchievementDTO {
  id: string;
  project_id: string | null;
  title: string;
  summary: string;
  status: string;
  evidence: Array<{ id: string; evidence_type: string; external_url: string; excerpt: string }>;
}

export default function AchievementsPage() {
  const router = useRouter();
  const { projects, activeProjectId, pushToast } = useWorkspace();
  const [items, setItems] = useState<AchievementDTO[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [projectId, setProjectId] = useState("");

  const [evidenceTargetId, setEvidenceTargetId] = useState<string | null>(null);
  const [evType, setEvType] = useState("pull_request");
  const [evSourceId, setEvSourceId] = useState("");
  const [evUrl, setEvUrl] = useState("");
  const [evExcerpt, setEvExcerpt] = useState("");

  async function refresh() {
    const qs = activeProjectId ? `?project_id=${encodeURIComponent(activeProjectId)}` : "";
    const res = await apiClient.request<AchievementDTO[]>(`/achievements${qs}`);
    setItems(res);
  }

  useEffect(() => {
    refresh().catch(() => {});
  }, [activeProjectId]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !summary.trim()) return;
    await apiClient.request("/achievements", {
      method: "POST",
      body: JSON.stringify({
        project_id: projectId || activeProjectId || null,
        title,
        summary,
      }),
    });
    setTitle("");
    setSummary("");
    setCreateOpen(false);
    pushToast("Draft achievement created", "success");
    await refresh();
  }

  async function onAttachEvidence(e: FormEvent) {
    e.preventDefault();
    if (!evidenceTargetId || !evExcerpt.trim()) return;
    await apiClient.request(`/achievements/${evidenceTargetId}/evidence`, {
      method: "POST",
      body: JSON.stringify({
        evidence_type: evType,
        source_type: evType === "pull_request" ? "external_object" : "task",
        source_id: evSourceId.trim() || "manual-ref",
        external_url: evUrl.trim(),
        excerpt: evExcerpt.trim(),
      }),
    });
    setEvidenceTargetId(null);
    setEvSourceId("");
    setEvUrl("");
    setEvExcerpt("");
    pushToast("Evidence attached — achievement verified", "success");
    await refresh();
  }

  async function createDraftFromAchievement(a: AchievementDTO) {
    await apiClient.request("/content/drafts", {
      method: "POST",
      body: JSON.stringify({
        project_id: a.project_id,
        achievement_id: a.id,
        channel: "linkedin",
        title: a.title,
        body_md: `${a.summary}\n\nVerified against ${a.evidence.length} project record(s).`,
        evidence_refs: a.evidence.map((ev) => ({ id: ev.id, url: ev.external_url })),
      }),
    });
    pushToast("Created LinkedIn draft in Content Studio", "success");
    router.push("/app/content");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Achievements & Evidence</h1>
          <p className="text-xs text-slate-400">
            Verified accomplishments backed by PRs, releases, ADRs, and sessions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-teal-500 px-3 py-1.5 text-xs font-medium text-navy-950 hover:bg-teal-400"
        >
          <Plus className="h-3.5 w-3.5" />
          New Achievement
        </button>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No achievements recorded yet"
          description="Turn shipped PRs, releases, and completed milestones into verified career evidence."
          actionLabel="Record Achievement"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <div className="space-y-3">
          {items.map((a) => (
            <div key={a.id} className="rounded-xl border border-navy-600/80 bg-navy-800 p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">{a.title}</h2>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                    a.status === "verified"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-amber-500/15 text-amber-300"
                  }`}
                >
                  {a.status}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{a.summary}</p>

              {a.evidence.length > 0 && (
                <ul className="mt-3 space-y-1 border-t border-navy-700 pt-2.5 font-mono text-[11px] text-teal-300">
                  {a.evidence.map((ev) => (
                    <li key={ev.id}>
                      [{ev.evidence_type}] {ev.excerpt}
                      {ev.external_url && (
                        <a
                          href={ev.external_url}
                          target="_blank"
                          rel="noreferrer"
                          className="ml-2 underline hover:text-white"
                        >
                          link
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setEvidenceTargetId(a.id)}
                  className="inline-flex items-center gap-1 rounded border border-navy-600 bg-navy-900 px-2.5 py-1 text-xs text-slate-200 hover:border-teal-500/50"
                >
                  <Link2 className="h-3 w-3 text-teal-400" />
                  Attach Evidence
                </button>
                <button
                  type="button"
                  onClick={() => createDraftFromAchievement(a)}
                  className="inline-flex items-center gap-1 rounded border border-teal-500/40 px-2.5 py-1 text-xs text-teal-400 hover:bg-teal-500/10"
                >
                  <PenTool className="h-3 w-3" />
                  Draft Post
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <SlideOverDrawer
        open={createOpen}
        title="New Achievement"
        subtitle="Start as a draft, then attach PR/release/session evidence to verify."
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={onCreate} className="space-y-4">
          <select
            value={projectId || activeProjectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="w-full rounded-md border border-navy-600 bg-navy-950 px-3 py-2 text-xs text-white"
          >
            <option value="">Workspace-wide</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Achievement title..."
            className="w-full rounded-md border border-navy-600 bg-navy-950 px-3 py-2 text-sm text-white"
          />
          <textarea
            required
            rows={4}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Measurable impact summary..."
            className="w-full rounded-md border border-navy-600 bg-navy-950 px-3 py-2 text-xs text-white"
          />
          <button type="submit" className="w-full rounded-md bg-teal-500 py-2 text-xs font-semibold text-navy-950">
            Save Achievement
          </button>
        </form>
      </SlideOverDrawer>

      <SlideOverDrawer
        open={Boolean(evidenceTargetId)}
        title="Attach Verification Evidence"
        subtitle="Bind this achievement to a concrete PR, release, task, or ADR."
        onClose={() => setEvidenceTargetId(null)}
      >
        <form onSubmit={onAttachEvidence} className="space-y-4">
          <select
            value={evType}
            onChange={(e) => setEvType(e.target.value)}
            className="w-full rounded-md border border-navy-600 bg-navy-950 px-3 py-2 text-xs text-white"
          >
            <option value="pull_request">Pull Request</option>
            <option value="release">Release</option>
            <option value="task">Completed Task</option>
            <option value="decision">Technical Decision</option>
          </select>
          <input
            value={evSourceId}
            onChange={(e) => setEvSourceId(e.target.value)}
            placeholder="Source ID or PR number (optional)"
            className="w-full rounded-md border border-navy-600 bg-navy-950 px-3 py-2 font-mono text-xs text-white"
          />
          <input
            value={evUrl}
            onChange={(e) => setEvUrl(e.target.value)}
            placeholder="https://github.com/..."
            className="w-full rounded-md border border-navy-600 bg-navy-950 px-3 py-2 font-mono text-xs text-white"
          />
          <textarea
            required
            rows={3}
            value={evExcerpt}
            onChange={(e) => setEvExcerpt(e.target.value)}
            placeholder="Evidence summary or metric excerpt..."
            className="w-full rounded-md border border-navy-600 bg-navy-950 px-3 py-2 text-xs text-white"
          />
          <button type="submit" className="w-full rounded-md bg-teal-500 py-2 text-xs font-semibold text-navy-950">
            Attach & Verify
          </button>
        </form>
      </SlideOverDrawer>
    </div>
  );
}
