"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, FolderKanban, History } from "lucide-react";
import type { TaskDTO } from "@projectra/contracts";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { RelativeTime } from "@/components/ui/RelativeTime";
import { SkeletonGrid } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { apiClient } from "@/lib/api";

interface WeeklyReport {
  weekly_active_projects_with_verified_progress: number;
  total_projects: number;
  tasks_completed: Array<{ id: string; title: string }>;
  blocked_tasks: Array<{ id: string; title: string }>;
  decisions_recorded: Array<{ id: string; title: string }>;
  sessions_recorded: number;
}

export default function DashboardPage() {
  const router = useRouter();
  const { me, projects, activeProjectId, pushToast } = useWorkspace();
  const [tasks, setTasks] = useState<TaskDTO[]>([]);
  const [weekly, setWeekly] = useState<WeeklyReport | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadDashboard() {
    setLoading(true);
    try {
      const [t, w] = await Promise.all([
        apiClient.listTasks(activeProjectId || undefined),
        apiClient.request<WeeklyReport>("/reports/weekly"),
      ]);
      setTasks(t);
      setWeekly(w);
    } catch {
      // Unauthenticated users see sign-in callout below.
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDashboard();
  }, [activeProjectId]);

  async function completeTaskInline(taskId: string, title: string) {
    await apiClient.request(`/tasks/${taskId}/complete`, {
      method: "POST",
      body: JSON.stringify({}),
    });
    pushToast(`Completed "${title}"`, "success");
    await loadDashboard();
  }

  const scopedProjects = activeProjectId
    ? projects.filter((p) => p.id === activeProjectId)
    : projects;
  const openTasks = tasks.filter((t) => t.status !== "completed");
  const blockedTasks = tasks.filter((t) => t.status === "blocked");

  // Highlight the oldest-updated active project for the Continuity Hero.
  const resumeCandidate = [...projects]
    .filter((p) => p.status !== "archived")
    .sort((a, b) => a.updated_at.localeCompare(b.updated_at))[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">
            {me ? `Welcome back, ${me.display_name}` : "Command Center"}
          </h1>
          <p className="text-xs text-slate-400">
            Your active projects, daily priorities, blockers, and verified 7-day progress.
          </p>
        </div>
        <Link
          href="/app/projects/new"
          className="rounded-md bg-teal-500 px-3 py-1.5 text-xs font-medium text-navy-950 hover:bg-teal-400"
        >
          + New Project
        </Link>
      </div>

      {!me && !loading && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          You are browsing without an active session.{" "}
          <Link href="/login" className="font-semibold text-teal-400 underline">
            Sign in
          </Link>{" "}
          or{" "}
          <Link href="/signup" className="font-semibold text-teal-400 underline">
            create a personal workspace
          </Link>
          .
        </div>
      )}

      {/* Continuity Hero */}
      {resumeCandidate && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-teal-500/30 bg-gradient-to-r from-navy-800 to-navy-800/60 p-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-500/15 text-teal-400">
              <History className="h-4 w-4" />
            </div>
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wide text-teal-400">
                Continuity Checkpoint
              </div>
              <p className="mt-0.5 text-sm font-medium text-white">
                {resumeCandidate.name} was last updated{" "}
                <RelativeTime iso={resumeCandidate.updated_at} />
              </p>
              <p className="text-xs text-slate-400">
                Recover your last session, open tasks, and architectural decisions in one click.
              </p>
            </div>
          </div>
          <Link
            href={`/app/projects/${resumeCandidate.id}`}
            className="rounded-md bg-teal-500 px-3.5 py-2 text-xs font-semibold text-navy-950 hover:bg-teal-400"
          >
            Resume {resumeCandidate.name}
          </Link>
        </section>
      )}

      {loading && me ? (
        <SkeletonGrid count={3} />
      ) : me && scopedProjects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects in your workspace yet"
          description="Create your first project to organize repositories, tasks, technical decisions, and continuity snapshots."
          actionLabel="Create First Project"
          onAction={() => router.push("/app/projects/new")}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {/* 1. My Projects */}
          <section className="rounded-xl border border-navy-600/80 bg-navy-800 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                My Projects
              </h2>
              <Link href="/app/projects" className="text-xs text-teal-400 hover:underline">
                View all
              </Link>
            </div>
            <div className="mt-3 space-y-2">
              {scopedProjects.slice(0, 5).map((p) => (
                <Link
                  key={p.id}
                  href={`/app/projects/${p.id}`}
                  className="flex items-center justify-between rounded-md border border-navy-600/70 bg-navy-900/70 px-3 py-2 transition hover:border-teal-500/50"
                >
                  <span className="truncate text-sm font-medium text-white">{p.name}</span>
                  <div className="ml-2 flex shrink-0 items-center gap-1.5">
                    <StatusBadge status={p.status} />
                  </div>
                </Link>
              ))}
            </div>
          </section>

          {/* 2. My Day (Interactive Inline Completion) */}
          <section className="rounded-xl border border-navy-600/80 bg-navy-800 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                My Day
              </h2>
              <Link href="/app/tasks" className="text-xs text-teal-400 hover:underline">
                Work Manager
              </Link>
            </div>
            <div className="mt-3 space-y-2">
              {openTasks.slice(0, 5).map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-navy-600/70 bg-navy-900/70 px-3 py-2"
                >
                  <button
                    type="button"
                    onClick={() => completeTaskInline(t.id, t.title)}
                    title="Mark task complete"
                    className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs text-slate-200 hover:text-white"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-slate-500 hover:text-teal-400" />
                    <span className="truncate">{t.title}</span>
                  </button>
                  <span className="shrink-0 font-mono text-[10px] text-slate-400">{t.priority}</span>
                </div>
              ))}
              {openTasks.length === 0 && (
                <p className="text-xs text-slate-500">All tasks clear for today.</p>
              )}
            </div>
          </section>

          {/* 3. Attention Required */}
          <section className="rounded-xl border border-navy-600/80 bg-navy-800 p-4">
            <div className="flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Attention Required
              </h2>
            </div>
            <div className="mt-3 space-y-2 text-xs text-slate-300">
              <div className="flex justify-between rounded-md bg-navy-900/70 px-3 py-2">
                <span>Blocked tasks</span>
                <span className="font-mono tabular-nums text-amber-300">{blockedTasks.length}</span>
              </div>
              <div className="flex justify-between rounded-md bg-navy-900/70 px-3 py-2">
                <span>Open tasks</span>
                <span className="font-mono tabular-nums text-slate-200">{openTasks.length}</span>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* 4 & 5. Weekly Verified Progress */}
      <section className="rounded-xl border border-navy-600/80 bg-navy-800 p-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Weekly Verified Progress (7-Day Digest)
        </h2>
        {weekly ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-4">
            <div className="rounded-lg border border-navy-600/70 bg-navy-900 p-3">
              <div className="text-[11px] text-slate-400">Active Projects w/ Progress</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
                {weekly.weekly_active_projects_with_verified_progress}
              </div>
            </div>
            <div className="rounded-lg border border-navy-600/70 bg-navy-900 p-3">
              <div className="text-[11px] text-slate-400">Tasks Completed</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-400">
                {weekly.tasks_completed.length}
              </div>
            </div>
            <div className="rounded-lg border border-navy-600/70 bg-navy-900 p-3">
              <div className="text-[11px] text-slate-400">Decisions Recorded</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-teal-400">
                {weekly.decisions_recorded.length}
              </div>
            </div>
            <div className="rounded-lg border border-navy-600/70 bg-navy-900 p-3">
              <div className="text-[11px] text-slate-400">Sessions Recorded</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
                {weekly.sessions_recorded}
              </div>
            </div>
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-500">Weekly digest loads once signed in.</p>
        )}
      </section>
    </div>
  );
}
