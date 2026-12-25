"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FolderKanban, Plus, Search } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { RelativeTime } from "@/components/ui/RelativeTime";
import { StatusBadge } from "@/components/ui/StatusBadge";

const STAGES = ["all", "idea", "planning", "building", "testing", "launch", "maintenance"] as const;

export default function ProjectsPage() {
  const router = useRouter();
  const { projects } = useWorkspace();
  const [filter, setFilter] = useState("");
  const [stage, setStage] = useState<(typeof STAGES)[number]>("all");

  const visible = projects.filter((p) => {
    const matchesText =
      p.name.toLowerCase().includes(filter.toLowerCase()) ||
      p.description.toLowerCase().includes(filter.toLowerCase()) ||
      p.technology_stack.some((t) => t.toLowerCase().includes(filter.toLowerCase()));
    const matchesStage = stage === "all" || p.status === stage;
    return matchesText && matchesStage;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Project Universe</h1>
          <p className="text-xs text-slate-400">
            Persistent workspaces with multi-repository mapping and non-linear lifecycle stages.
          </p>
        </div>
        <Link href="/app/projects/new" className="ui-btn-primary">
          <Plus className="h-3.5 w-3.5" />
          New Project
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-lg border border-navy-600/80 bg-navy-800/80 p-1">
          {STAGES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStage(s)}
              className={`rounded-md px-2.5 py-1 text-xs capitalize transition ${
                stage === s
                  ? "bg-teal-500 font-medium text-navy-950"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by name or stack..."
            className="ui-input w-full pl-8"
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={projects.length === 0 ? "No projects yet" : "No projects match your filter"}
          description={
            projects.length === 0
              ? "Create your first project to track repositories, decisions, tasks, and continuity snapshots."
              : "Try clearing your search query or switching lifecycle stages."
          }
          actionLabel={projects.length === 0 ? "Create First Project" : undefined}
          onAction={projects.length === 0 ? () => router.push("/app/projects/new") : undefined}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visible.map((p) => (
            <Link
              key={p.id}
              href={`/app/projects/${p.id}`}
              className="ui-card flex flex-col justify-between p-4 hover:border-teal-500/60"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-teal-400">
                    {p.category.replace(/_/g, " ")}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={p.priority} />
                    <StatusBadge status={p.status} />
                  </div>
                </div>
                <h2 className="mt-2.5 text-base font-semibold text-white">{p.name}</h2>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-400">
                  {p.description || "No description yet."}
                </p>
              </div>
              <div className="mt-4 flex items-end justify-between gap-2 border-t border-navy-700/60 pt-3">
                <div className="flex flex-wrap gap-1">
                  {p.technology_stack.slice(0, 3).map((tech) => (
                    <span
                      key={tech}
                      className="rounded border border-navy-600/80 bg-navy-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-300"
                    >
                      {tech}
                    </span>
                  ))}
                  {p.technology_stack.length > 3 && (
                    <span className="font-mono text-[10px] text-slate-500">
                      +{p.technology_stack.length - 3}
                    </span>
                  )}
                </div>
                <span className="shrink-0 font-mono text-[10px] text-slate-500">
                  <RelativeTime iso={p.updated_at} />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
