"use client";

import { FormEvent, useEffect, useState } from "react";
import type { ProjectDTO, TaskDTO } from "@projectra/contracts";
import { apiClient } from "@/lib/api";

type ViewMode = "all" | "my_day" | "kanban" | "blocked" | "completed";
const KANBAN_COLS = ["inbox", "my_day", "in_progress", "completed"] as const;

export default function TasksPage() {
  const [tasks, setTasks] = useState<TaskDTO[]>([]);
  const [projects, setProjects] = useState<ProjectDTO[]>([]);
  const [view, setView] = useState<ViewMode>("all");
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

  async function moveStatus(id: string, status: string) {
    if (status === "completed") {
      await apiClient.request(`/tasks/${id}/complete`, { method: "POST", body: JSON.stringify({}) });
    } else {
      await apiClient.request(`/tasks/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
    }
    await refresh();
  }

  const filtered = tasks.filter((t) => {
    if (view === "my_day") return t.status === "my_day";
    if (view === "blocked") return t.status === "blocked";
    if (view === "completed") return t.status === "completed";
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Universal Work Manager</h1>
          <p className="text-xs text-slate-400">
            Cross-project tasks linked explicitly to external GitHub issues and pull requests.
          </p>
        </div>
        <div className="flex gap-1 rounded-md border border-navy-600 bg-navy-800 p-1 text-xs">
          {(["all", "my_day", "kanban", "blocked", "completed"] as ViewMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setView(m)}
              className={`rounded px-2.5 py-1 capitalize ${
                view === m ? "bg-teal-500 text-navy-950 font-medium" : "text-slate-300 hover:text-white"
              }`}
            >
              {m.replace("_", " ")}
            </button>
          ))}
        </div>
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

      {view === "kanban" ? (
        <div className="grid gap-4 md:grid-cols-4">
          {KANBAN_COLS.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col);
            return (
              <div key={col} className="rounded-lg border border-navy-600 bg-navy-800/70 p-3">
                <div className="mb-2 flex items-center justify-between font-mono text-xs uppercase text-teal-400">
                  <span>{col.replace("_", " ")}</span>
                  <span>{colTasks.length}</span>
                </div>
                <div className="space-y-2">
                  {colTasks.map((t) => (
                    <div key={t.id} className="rounded border border-navy-600 bg-navy-900 p-2.5">
                      <div className="text-xs font-medium text-white">{t.title}</div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {KANBAN_COLS.filter((c) => c !== col).map((nextCol) => (
                          <button
                            key={nextCol}
                            type="button"
                            onClick={() => moveStatus(t.id, nextCol)}
                            className="rounded bg-navy-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 hover:text-teal-400"
                          >
                            → {nextCol.replace("_", " ")}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((t) => (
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
                  onClick={() => moveStatus(t.id, "completed")}
                  className="rounded border border-teal-500/40 px-2.5 py-1 text-xs text-teal-400 hover:bg-teal-500/10"
                >
                  Mark Complete
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
