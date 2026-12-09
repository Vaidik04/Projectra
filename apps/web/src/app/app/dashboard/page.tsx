"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ProjectDTO, TaskDTO } from "@projectra/contracts";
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
  const [projects, setProjects] = useState<ProjectDTO[]>([]);
  const [tasks, setTasks] = useState<TaskDTO[]>([]);
  const [weekly, setWeekly] = useState<WeeklyReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiClient.listProjects(),
      apiClient.listTasks(),
      apiClient.request<WeeklyReport>("/reports/weekly"),
    ])
      .then(([p, t, w]) => {
        setProjects(p);
        setTasks(t);
        setWeekly(w);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Sign in to load your workspace."));
  }, []);

  const openTasks = tasks.filter((t) => t.status !== "completed");
  const blockedTasks = tasks.filter((t) => t.status === "blocked");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-white">Command Center</h1>
          <p className="text-xs text-slate-400">
            Five answers at a glance — grounded in verified activity, never vanity metrics.
          </p>
        </div>
        <Link
          href="/app/projects/new"
          className="rounded-md bg-teal-500 px-3 py-1.5 text-xs font-medium text-navy-950 hover:bg-teal-400"
        >
          New Project
        </Link>
      </div>

      {error && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          {error}{" "}
          <Link href="/login" className="font-semibold text-teal-400 underline">
            Sign in
          </Link>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {/* 1. My Projects */}
        <section className="rounded-lg border border-navy-600 bg-navy-800 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-teal-400">My Projects</h2>
            <Link href="/app/projects" className="text-xs text-slate-400 hover:text-white">
              View all
            </Link>
          </div>
          <div className="mt-3 space-y-2">
            {projects.slice(0, 4).map((p) => (
              <Link
                key={p.id}
                href={`/app/projects/${p.id}`}
                className="flex items-center justify-between rounded border border-navy-600/80 bg-navy-900/70 px-3 py-2 hover:border-teal-500/50"
              >
                <span className="text-sm font-medium text-white">{p.name}</span>
                <span className="font-mono text-[11px] uppercase text-slate-400">{p.status}</span>
              </Link>
            ))}
            {projects.length === 0 && <p className="text-xs text-slate-500">No projects created yet.</p>}
          </div>
        </section>

        {/* 2. My Day */}
        <section className="rounded-lg border border-navy-600 bg-navy-800 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-teal-400">My Day</h2>
            <Link href="/app/tasks" className="text-xs text-slate-400 hover:text-white">
              Work Manager
            </Link>
          </div>
          <div className="mt-3 space-y-2">
            {openTasks.slice(0, 4).map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between rounded border border-navy-600/80 bg-navy-900/70 px-3 py-2"
              >
                <span className="truncate text-xs text-slate-200">{t.title}</span>
                <span className="ml-2 shrink-0 font-mono text-[10px] text-teal-400">{t.priority}</span>
              </div>
            ))}
            {openTasks.length === 0 && <p className="text-xs text-slate-500">All tasks clear.</p>}
          </div>
        </section>

        {/* 3. Attention Required */}
        <section className="rounded-lg border border-navy-600 bg-navy-800 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-amber-400">
            Attention Required
          </h2>
          <div className="mt-3 space-y-2 text-xs text-slate-300">
            <div className="flex justify-between rounded bg-navy-900/70 px-3 py-2">
              <span>Blocked tasks</span>
              <span className="font-mono text-amber-300">{blockedTasks.length}</span>
            </div>
            <div className="flex justify-between rounded bg-navy-900/70 px-3 py-2">
              <span>Open tasks</span>
              <span className="font-mono text-slate-200">{openTasks.length}</span>
            </div>
          </div>
        </section>
      </div>

      {/* 4 & 5. Development Activity & Weekly Verified Progress */}
      <section className="rounded-lg border border-navy-600 bg-navy-800 p-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-teal-400">
          Weekly Verified Progress (7-Day Digest)
        </h2>
        {weekly ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-4">
            <div className="rounded border border-navy-600 bg-navy-900 p-3">
              <div className="text-[11px] text-slate-400">Active Projects w/ Progress</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-white">
                {weekly.weekly_active_projects_with_verified_progress}
              </div>
            </div>
            <div className="rounded border border-navy-600 bg-navy-900 p-3">
              <div className="text-[11px] text-slate-400">Tasks Completed</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-emerald-400">
                {weekly.tasks_completed.length}
              </div>
            </div>
            <div className="rounded border border-navy-600 bg-navy-900 p-3">
              <div className="text-[11px] text-slate-400">Decisions Recorded</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-teal-400">
                {weekly.decisions_recorded.length}
              </div>
            </div>
            <div className="rounded border border-navy-600 bg-navy-900 p-3">
              <div className="text-[11px] text-slate-400">Sessions Recorded</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-white">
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
