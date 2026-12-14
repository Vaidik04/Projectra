"use client";

import { useParams } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { GitBranch, Plus, RefreshCw, Unlink } from "lucide-react";
import type { ProjectDTO, ResumeProjectDTO, TaskDTO } from "@projectra/contracts";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { RelativeTime } from "@/components/ui/RelativeTime";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { apiClient } from "@/lib/api";

interface DecisionDTO {
  id: string;
  title: string;
  context: string;
  decision: string;
  consequences: string;
  status: string;
  decided_at: string;
}

interface TimelineEventDTO {
  id: string;
  source: string;
  event_type: string;
  summary: string;
  occurred_at: string;
}

interface RepoDTO {
  id: string;
  full_name: string;
  default_branch: string;
  primary_language: string | null;
  relationship_type?: string;
}

type TabKey = "continuity" | "tasks" | "decisions" | "timeline" | "repositories";

export default function ProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { pushToast } = useWorkspace();
  const [tab, setTab] = useState<TabKey>("continuity");
  const [project, setProject] = useState<ProjectDTO | null>(null);
  const [resume, setResume] = useState<ResumeProjectDTO | null>(null);
  const [tasks, setTasks] = useState<TaskDTO[]>([]);
  const [decisions, setDecisions] = useState<DecisionDTO[]>([]);
  const [timeline, setTimeline] = useState<TimelineEventDTO[]>([]);
  const [repos, setRepos] = useState<RepoDTO[]>([]);
  const [allRepos, setAllRepos] = useState<RepoDTO[]>([]);
  const [loadingResume, setLoadingResume] = useState(false);

  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [adrDrawerOpen, setAdrDrawerOpen] = useState(false);
  const [adrTitle, setAdrTitle] = useState("");
  const [adrContext, setAdrContext] = useState("");
  const [adrDecision, setAdrDecision] = useState("");
  const [linkRepoId, setLinkRepoId] = useState("");

  async function loadAll() {
    if (!projectId) return;
    const [p, t, d, tl, r, ar] = await Promise.all([
      apiClient.request<ProjectDTO>(`/projects/${projectId}`),
      apiClient.listTasks(projectId),
      apiClient.request<DecisionDTO[]>(`/decisions?project_id=${projectId}`),
      apiClient.request<TimelineEventDTO[]>(`/projects/${projectId}/timeline`),
      apiClient.request<RepoDTO[]>(`/projects/${projectId}/repositories`),
      apiClient.request<RepoDTO[]>("/repositories"),
    ]);
    setProject(p);
    setTasks(t);
    setDecisions(d);
    setTimeline(tl);
    setRepos(r);
    setAllRepos(ar);
    if (!linkRepoId && ar[0]) setLinkRepoId(ar[0].id);
  }

  useEffect(() => {
    loadAll().catch(() => {});
  }, [projectId]);

  async function handleResume() {
    if (!projectId) return;
    setLoadingResume(true);
    try {
      const data = await apiClient.resumeProject(projectId);
      setResume(data);
      setTab("continuity");
    } finally {
      setLoadingResume(false);
    }
  }

  async function handleRefreshSnapshot() {
    if (!projectId) return;
    await apiClient.request(`/memory/projects/${projectId}/refresh`, { method: "POST" });
    pushToast("Project continuity snapshot refreshed", "success");
    await handleResume();
  }

  async function handleAddTask(e: FormEvent) {
    e.preventDefault();
    if (!projectId || !newTaskTitle.trim()) return;
    await apiClient.createTask({ project_id: projectId, title: newTaskTitle, status: "my_day" });
    setNewTaskTitle("");
    pushToast("Task added", "success");
    await loadAll();
  }

  async function handleAddAdr(e: FormEvent) {
    e.preventDefault();
    if (!projectId || !adrTitle.trim() || !adrDecision.trim()) return;
    await apiClient.request("/decisions", {
      method: "POST",
      body: JSON.stringify({
        project_id: projectId,
        title: adrTitle,
        context: adrContext || "Recorded during active development.",
        decision: adrDecision,
      }),
    });
    setAdrTitle("");
    setAdrContext("");
    setAdrDecision("");
    setAdrDrawerOpen(false);
    pushToast("Technical decision recorded", "success");
    await loadAll();
  }

  async function handleLinkRepo(e: FormEvent) {
    e.preventDefault();
    if (!projectId || !linkRepoId) return;
    await apiClient.request(`/projects/${projectId}/repositories`, {
      method: "POST",
      body: JSON.stringify({ repository_id: linkRepoId, relationship_type: "primary" }),
    });
    pushToast("Repository linked to project", "success");
    await loadAll();
  }

  async function handleUnlinkRepo(repoId: string) {
    if (!projectId) return;
    await apiClient.request(`/projects/${projectId}/repositories/${repoId}`, { method: "DELETE" });
    pushToast("Repository unlinked", "info");
    await loadAll();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-navy-600/80 pb-4">
        <div>
          <div className="flex items-center gap-2 font-mono text-xs uppercase text-teal-400">
            <span>{project?.category ?? "project"}</span>
            <span>·</span>
            <span>{project?.status ?? "..."}</span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold text-white">{project?.name ?? "Loading..."}</h1>
          <p className="mt-1 text-xs text-slate-400">{project?.description}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRefreshSnapshot}
            title="Rebuild deterministic snapshot"
            className="inline-flex items-center gap-1.5 rounded-md border border-navy-600 bg-navy-800 px-3 py-2 text-xs text-slate-300 hover:border-teal-500/50 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleResume}
            disabled={loadingResume}
            className="rounded-md bg-teal-500 px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-teal-400 disabled:opacity-50"
          >
            {loadingResume ? "Reconstructing State..." : "Resume Project"}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-navy-600/80 pb-2 text-xs">
        {(
          [
            ["continuity", "Continuity"],
            ["tasks", `Tasks (${tasks.length})`],
            ["decisions", `ADRs (${decisions.length})`],
            ["timeline", `Timeline (${timeline.length})`],
            ["repositories", `Repositories (${repos.length})`],
          ] as Array<[TabKey, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-md px-3 py-1.5 font-medium transition ${
              tab === key
                ? "bg-teal-500/15 text-teal-400"
                : "text-slate-400 hover:bg-navy-800 hover:text-slate-200"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "continuity" && (
        <section className="space-y-4">
          {resume ? (
            <div className="space-y-4 rounded-xl border border-teal-500/35 bg-navy-800 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">Project Continuity Snapshot</h2>
                <span className="rounded bg-navy-900 px-2 py-0.5 font-mono text-[11px] text-teal-400">
                  Freshness: {resume.freshness_status}
                </span>
              </div>

              <div className="rounded-lg border border-navy-600 bg-navy-900 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300">What you were doing</span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                      resume.what_you_were_doing.verification_status === "verified"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {resume.what_you_were_doing.verification_status}
                  </span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-200">
                  {resume.what_you_were_doing.summary}
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-navy-600 bg-navy-900 p-4">
                  <h3 className="text-xs font-semibold uppercase text-teal-400">Key Technical Decisions</h3>
                  <ul className="mt-2 space-y-2 text-xs text-slate-300">
                    {resume.key_decisions.map((d) => (
                      <li key={d.id} className="border-b border-navy-700 pb-1.5 last:border-none">
                        <div className="font-medium text-white">{d.title}</div>
                        <div className="text-slate-400">{d.decision}</div>
                      </li>
                    ))}
                    {resume.key_decisions.length === 0 && <li className="text-slate-500">None recorded.</li>}
                  </ul>
                </div>

                <div className="rounded-lg border border-navy-600 bg-navy-900 p-4">
                  <h3 className="text-xs font-semibold uppercase text-teal-400">Suggested Next Actions</h3>
                  <ul className="mt-2 space-y-2 text-xs text-slate-300">
                    {resume.suggested_next_actions.map((a, idx) => (
                      <li key={idx} className="flex items-center justify-between">
                        <span>{a.title}</span>
                        <span className="font-mono text-[10px] text-emerald-400">{a.verification_status}</span>
                      </li>
                    ))}
                    {resume.suggested_next_actions.length === 0 && <li className="text-slate-500">No pending actions.</li>}
                  </ul>
                </div>
              </div>

              {resume.warnings.length > 0 && (
                <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                  {resume.warnings.join(" ")}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-navy-600/80 bg-navy-800 p-6 text-xs text-slate-400">
              Click <strong className="text-teal-400">Resume Project</strong> above to reconstruct the latest
              verified state, unresolved tasks, GitHub changes, and relevant ADRs.
            </div>
          )}
        </section>
      )}

      {tab === "tasks" && (
        <section className="space-y-4">
          <form onSubmit={handleAddTask} className="flex gap-2">
            <input
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="Add project task..."
              className="flex-1 rounded-md border border-navy-600 bg-navy-800 px-3 py-2 text-xs text-white focus:border-teal-500 focus:outline-none"
            />
            <button type="submit" className="rounded-md bg-teal-500 px-3.5 py-2 text-xs font-medium text-navy-950">
              Add Task
            </button>
          </form>
          <div className="space-y-2">
            {tasks.map((t) => (
              <div key={t.id} className="flex items-center justify-between rounded-lg border border-navy-600 bg-navy-800 px-4 py-2.5">
                <div>
                  <div className="text-sm text-white">{t.title}</div>
                  <div className="font-mono text-[11px] text-slate-400">
                    {t.status} · {t.priority}
                  </div>
                </div>
                {t.status !== "completed" && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiClient.request(`/tasks/${t.id}/complete`, { method: "POST", body: JSON.stringify({}) });
                      pushToast("Task completed", "success");
                      await loadAll();
                    }}
                    className="rounded border border-teal-500/40 px-2.5 py-1 text-xs text-teal-400 hover:bg-teal-500/10"
                  >
                    Complete
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "decisions" && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-400">
              Architectural Decision Records are preserved with superseding history.
            </p>
            <button
              type="button"
              onClick={() => setAdrDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-teal-500 px-3 py-1.5 text-xs font-medium text-navy-950 hover:bg-teal-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Record ADR
            </button>
          </div>
          <div className="space-y-2.5">
            {decisions.map((d) => (
              <div key={d.id} className="rounded-lg border border-navy-600 bg-navy-800 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-white">{d.title}</div>
                  <span
                    className={`font-mono text-[11px] uppercase ${
                      d.status === "superseded" ? "text-amber-400" : "text-emerald-400"
                    }`}
                  >
                    {d.status} · <RelativeTime iso={d.decided_at} />
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-400">{d.context}</p>
                <p className="mt-1 text-xs text-slate-200">{d.decision}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "timeline" && (
        <section className="space-y-2">
          {timeline.map((ev) => (
            <div key={ev.id} className="flex items-center justify-between rounded-lg border border-navy-600 bg-navy-800 px-4 py-2.5">
              <div>
                <div className="text-xs text-white">{ev.summary}</div>
                <div className="font-mono text-[10px] text-teal-400">
                  {ev.source} · {ev.event_type}
                </div>
              </div>
              <span className="font-mono text-[10px] text-slate-400">
                <RelativeTime iso={ev.occurred_at} />
              </span>
            </div>
          ))}
          {timeline.length === 0 && <p className="text-xs text-slate-500">No timeline events recorded yet.</p>}
        </section>
      )}

      {tab === "repositories" && (
        <section className="space-y-4">
          {allRepos.length > 0 && (
            <form onSubmit={handleLinkRepo} className="flex flex-wrap gap-2">
              <select
                value={linkRepoId}
                onChange={(e) => setLinkRepoId(e.target.value)}
                className="flex-1 rounded-md border border-navy-600 bg-navy-800 px-3 py-2 font-mono text-xs text-white"
              >
                {allRepos.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.full_name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-md bg-teal-500 px-3.5 py-2 text-xs font-medium text-navy-950"
              >
                <GitBranch className="h-3.5 w-3.5" />
                Link Repository
              </button>
            </form>
          )}

          <div className="space-y-2">
            {repos.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-lg border border-navy-600 bg-navy-800 px-4 py-3">
                <div>
                  <div className="font-mono text-xs font-medium text-white">{r.full_name}</div>
                  <div className="font-mono text-[11px] text-teal-400">
                    {r.primary_language ?? "unknown"} · {r.default_branch} · {r.relationship_type}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleUnlinkRepo(r.id)}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-400"
                >
                  <Unlink className="h-3.5 w-3.5" />
                  Unlink
                </button>
              </div>
            ))}
            {repos.length === 0 && <p className="text-xs text-slate-500">No repositories linked to this project yet.</p>}
          </div>
        </section>
      )}

      <SlideOverDrawer
        open={adrDrawerOpen}
        title="Record Technical Decision (ADR)"
        subtitle="Capture why an architectural choice was made so future-you doesn't have to guess."
        onClose={() => setAdrDrawerOpen(false)}
      >
        <form onSubmit={handleAddAdr} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300">Decision Title</label>
            <input
              required
              value={adrTitle}
              onChange={(e) => setAdrTitle(e.target.value)}
              placeholder="e.g., Use Room + SQLCipher over remote Postgres"
              className="mt-1 w-full rounded-md border border-navy-600 bg-navy-950 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Context & Constraints</label>
            <textarea
              rows={3}
              value={adrContext}
              onChange={(e) => setAdrContext(e.target.value)}
              placeholder="What problem or trade-off forced this decision?"
              className="mt-1 w-full rounded-md border border-navy-600 bg-navy-950 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Decision</label>
            <textarea
              required
              rows={3}
              value={adrDecision}
              onChange={(e) => setAdrDecision(e.target.value)}
              placeholder="What did you choose and why?"
              className="mt-1 w-full rounded-md border border-navy-600 bg-navy-950 px-3 py-2 text-xs text-white"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-md bg-teal-500 py-2 text-xs font-semibold text-navy-950 hover:bg-teal-400"
          >
            Save ADR
          </button>
        </form>
      </SlideOverDrawer>
    </div>
  );
}
