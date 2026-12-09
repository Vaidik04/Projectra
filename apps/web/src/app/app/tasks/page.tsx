"use client";

import { FormEvent, useEffect, useState } from "react";
import type { ProjectDTO, TaskDTO } from "@projectra/contracts";
import { apiClient } from "@/lib/api";

export default function TasksPage() {
  const [tasks, setTasks] = useState<TaskDTO[]>([]);
  const [projects, setProjects] = useState<ProjectDTO[]>([]);
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState("");

  async function refresh() {
    const [t, p] = await Promise.all([apiClient.listTasks(), apiClient.listProjects()]);
    setTasks(t);
    setProjects(p);
    if (!projectId && p[0]) setProjectId(p[0].id);
  }

  useEffect(() => {
    refresh().catch(() => {});
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!projectId || !title.trim()) return;
    await apiClient.createTask({ project_id: projectId, title, status: "my_day" });
    setTitle("");
    await refresh();
  }

  async function onComplete(id: string) {
    await apiClient.request(`/tasks/${id}/complete`, { method: "POST", body: JSON.stringify({}) });
    await refresh();
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-white">Universal Work Manager</h1>
        <p className="text-xs text-slate-400">
          Cross-project tasks linked explicitly to external GitHub issues and pull requests.
        </p>
      </div>

      <form onSubmit={onCreate} className="flex flex-wrap gap-2">
        <select
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          className="rounded border border-navy-600 bg-navy-800 px-3 py-2 text-xs text-white"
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
          placeholder="Quick capture task..."
          className="flex-1 rounded border border-navy-600 bg-navy-800 px-3 py-2 text-xs text-white"
        />
        <button
          type="submit"
          className="rounded bg-teal-500 px-4 py-2 text-xs font-medium text-navy-950 hover:bg-teal-400"
        >
          Add Task
        </button>
      </form>

      <div className="space-y-2">
        {tasks.map((t) => (
          <div
            key={t.id}
            className="flex items-center justify-between rounded-lg border border-navy-600 bg-navy-800 px-4 py-3"
          >
            <div>
              <div className="text-sm font-medium text-white">{t.title}</div>
              <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                {t.task_type} · {t.status} · {t.priority}
              </div>
            </div>
            {t.status !== "completed" && (
              <button
                type="button"
                onClick={() => onComplete(t.id)}
                className="rounded border border-teal-500/40 px-2.5 py-1 text-xs text-teal-400 hover:bg-teal-500/10"
              >
                Mark Complete
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
