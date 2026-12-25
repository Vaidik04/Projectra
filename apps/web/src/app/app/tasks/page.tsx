"use client";

import { FormEvent, useEffect, useState } from "react";
import { CheckCircle2, CheckSquare, Trash2 } from "lucide-react";
import type { TaskDTO } from "@projectra/contracts";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { apiClient } from "@/lib/api";

type ViewMode = "all" | "my_day" | "kanban" | "blocked" | "completed";
const KANBAN_COLS = ["inbox", "my_day", "in_progress", "completed"] as const;

export default function TasksPage() {
  const { projects, activeProjectId, pushToast } = useWorkspace();
  const [tasks, setTasks] = useState<TaskDTO[]>([]);
  const [view, setView] = useState<ViewMode>("all");
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState("medium");
  const [projectId, setProjectId] = useState("");

  async function refresh() {
    const t = await apiClient.listTasks(activeProjectId || undefined);
    setTasks(t);
  }

  useEffect(() => {
    if (activeProjectId) setProjectId(activeProjectId);
    else if (!projectId && projects[0]) setProjectId(projects[0].id);
  }, [activeProjectId, projects, projectId]);

  useEffect(() => {
    refresh().catch(() => {});
  }, [activeProjectId]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    const targetProject = projectId || activeProjectId || projects[0]?.id;
    if (!targetProject || !title.trim()) return;
    await apiClient.createTask({
      project_id: targetProject,
      title: title.trim(),
      status: "my_day",
      priority,
    });
    setTitle("");
    pushToast("Task added to My Day", "success");
    await refresh();
  }

  async function moveStatus(id: string, status: string) {
    if (status === "completed") {
      await apiClient.request(`/tasks/${id}/complete`, { method: "POST", body: JSON.stringify({}) });
      pushToast("Task completed", "success");
    } else {
      await apiClient.request(`/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      pushToast(`Moved to ${status.replace("_", " ")}`, "info");
    }
    await refresh();
  }

  async function deleteTask(id: string) {
    await apiClient.request(`/tasks/${id}`, { method: "DELETE" });
    pushToast("Task deleted", "info");
    await refresh();
  }

  const filtered = tasks.filter((t) => {
    if (view === "my_day") return t.status === "my_day";
    if (view === "blocked") return t.status === "blocked";
    if (view === "completed") return t.status === "completed";
    return true;
  });

  const projectNameMap = new Map(projects.map((p) => [p.id, p.name]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Universal Work Manager</h1>
          <p className="text-xs text-slate-400">
            Cross-project tasks linked explicitly to external GitHub issues and pull requests.
          </p>
        </div>
        <div className="flex flex-wrap gap-1 rounded-lg border border-navy-600/80 bg-navy-800/80 p-1 text-xs">
          {(["all", "my_day", "kanban", "blocked", "completed"] as ViewMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setView(m)}
              className={`rounded-md px-2.5 py-1 capitalize transition ${
                view === m ? "bg-teal-500 font-medium text-navy-950" : "text-slate-400 hover:text-white"
              }`}
            >
              {m.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={onCreate} className="flex flex-wrap gap-2">
        <select
          value={projectId || activeProjectId}
          onChange={(e) => setProjectId(e.target.value)}
          className="ui-input"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          className="ui-input"
        >
          <option value="low">low</option>
          <option value="medium">medium</option>
          <option value="high">high</option>
        </select>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Quick capture task..."
          className="ui-input flex-1 min-w-[200px]"
        />
        <button type="submit" className="ui-btn-primary">
          Add Task
        </button>
      </form>

      {tasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No tasks captured yet"
          description="Add a task above to track work across all your projects and switch cleanly between list and Kanban views."
        />
      ) : view === "kanban" ? (
        <div className="grid gap-4 md:grid-cols-4">
          {KANBAN_COLS.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col);
            return (
              <div key={col} className="rounded-xl border border-navy-600/80 bg-navy-800/70 p-3">
                <div className="mb-2.5 flex items-center justify-between font-mono text-[11px] uppercase text-teal-400">
                  <span>{col.replace("_", " ")}</span>
                  <span className="rounded bg-navy-900 px-1.5 py-0.5 tabular-nums text-slate-300">
                    {colTasks.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {colTasks.map((t) => (
                    <div key={t.id} className="rounded-lg border border-navy-600 bg-navy-900 p-3">
                      <div className="text-xs font-medium text-white">{t.title}</div>
                      <div className="mt-1.5 flex items-center justify-between gap-1">
                        <span className="truncate font-mono text-[10px] text-slate-500">
                          {projectNameMap.get(t.project_id) ?? "project"}
                        </span>
                        <StatusBadge status={t.priority} />
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-1 border-t border-navy-800 pt-2">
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
                  {colTasks.length === 0 && (
                    <div className="rounded-lg border border-dashed border-navy-700 py-6 text-center text-[11px] text-slate-500">
                      Empty
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((t) => (
            <div key={t.id} className="ui-card flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <div
                  className={`truncate text-sm font-medium ${
                    t.status === "completed" ? "text-slate-500 line-through" : "text-white"
                  }`}
                >
                  {t.title}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[10px] text-slate-500">
                    {projectNameMap.get(t.project_id) ?? "project"}
                  </span>
                  <StatusBadge status={t.status} />
                  <StatusBadge status={t.priority} />
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {t.status !== "completed" && (
                  <button
                    type="button"
                    onClick={() => moveStatus(t.id, "completed")}
                    className="ui-btn-secondary border-teal-500/40 text-teal-400"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Complete
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => deleteTask(t.id)}
                  aria-label={`Delete ${t.title}`}
                  className="rounded p-1.5 text-slate-500 hover:bg-navy-900 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
