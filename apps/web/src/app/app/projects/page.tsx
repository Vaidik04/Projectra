"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ProjectDTO } from "@projectra/contracts";
import { apiClient } from "@/lib/api";

export default function ProjectsPage() {
  const [projects, setProjects] = useState<ProjectDTO[]>([]);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    apiClient.listProjects().then(setProjects).catch(() => {});
  }, []);

  const visible = projects.filter((p) =>
    p.name.toLowerCase().includes(filter.toLowerCase()),
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Project Universe</h1>
          <p className="text-xs text-slate-400">
            Persistent workspaces with multi-repository mapping and non-linear lifecycle stages.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter projects..."
            className="rounded-md border border-navy-600 bg-navy-800 px-3 py-1.5 text-xs text-white focus:border-teal-500 focus:outline-none"
          />
          <Link
            href="/app/projects/new"
            className="rounded-md bg-teal-500 px-3 py-1.5 text-xs font-medium text-navy-950 hover:bg-teal-400"
          >
            Create Project
          </Link>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {visible.map((p) => (
          <Link
            key={p.id}
            href={`/app/projects/${p.id}`}
            className="flex flex-col justify-between rounded-lg border border-navy-600 bg-navy-800 p-4 hover:border-teal-500/60"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase text-teal-400">{p.category}</span>
                <span className="rounded bg-navy-900 px-2 py-0.5 font-mono text-[10px] uppercase text-slate-300">
                  {p.status}
                </span>
              </div>
              <h2 className="mt-2 text-base font-semibold text-white">{p.name}</h2>
              <p className="mt-1 line-clamp-2 text-xs text-slate-400">{p.description || "No description."}</p>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {p.technology_stack.slice(0, 4).map((tech) => (
                <span
                  key={tech}
                  className="rounded border border-navy-600 bg-navy-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-300"
                >
                  {tech}
                </span>
              ))}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
