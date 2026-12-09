"use client";

import { useEffect, useState } from "react";
import type { ProjectDTO } from "@projectra/contracts";
import { apiClient } from "@/lib/api";

interface GraphPayload {
  nodes: Array<{ id: string; type: string; label: string }>;
  edges: Array<{ id: string; source: string; target: string; edge_type: string; verification_status: string }>;
}

export default function WorkGraphPage() {
  const [projects, setProjects] = useState<ProjectDTO[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [graph, setGraph] = useState<GraphPayload | null>(null);

  useEffect(() => {
    apiClient
      .listProjects()
      .then((list) => {
        setProjects(list);
        if (list[0]) setSelectedId(list[0].id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    apiClient.request<GraphPayload>(`/projects/${selectedId}/graph`).then(setGraph).catch(() => {});
  }, [selectedId]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-white">Personal Work Graph</h1>
          <p className="text-xs text-slate-400">
            Canonical relational edges linking projects, repositories, sessions, tasks, decisions, and achievements.
          </p>
        </div>
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="rounded border border-navy-600 bg-navy-800 px-3 py-1.5 text-xs text-white"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {graph && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-navy-600 bg-navy-800 p-4">
            <h2 className="text-xs font-semibold uppercase text-teal-400">Nodes ({graph.nodes.length})</h2>
            <ul className="mt-3 space-y-1.5 font-mono text-xs text-slate-300">
              {graph.nodes.map((n) => (
                <li key={`${n.type}:${n.id}`} className="rounded bg-navy-900 px-2.5 py-1.5">
                  [{n.type}] {n.label} ({n.id.slice(0, 8)})
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg border border-navy-600 bg-navy-800 p-4">
            <h2 className="text-xs font-semibold uppercase text-teal-400">Edges ({graph.edges.length})</h2>
            <ul className="mt-3 space-y-1.5 font-mono text-xs text-slate-300">
              {graph.edges.map((e) => (
                <li key={e.id} className="rounded bg-navy-900 px-2.5 py-1.5">
                  {e.source.slice(0, 8)} —[{e.edge_type}]→ {e.target.slice(0, 8)} ({e.verification_status})
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
