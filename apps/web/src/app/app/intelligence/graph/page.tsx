"use client";

import { useEffect, useState } from "react";
import type { ProjectDTO } from "@projectra/contracts";
import { apiClient } from "@/lib/api";

interface GraphNode {
  id: string;
  type: string;
  label: string;
}

interface GraphPayload {
  nodes: GraphNode[];
  edges: Array<{ id: string; source: string; target: string; edge_type: string; verification_status: string }>;
}

const NODE_COLORS: Record<string, string> = {
  project: "#14B8A6",
  repository: "#60A5FA",
  task: "#FBBF24",
  decision: "#C084FC",
  session: "#34D399",
  achievement: "#F472B6",
  external_object: "#94A3B8",
};

export default function WorkGraphPage() {
  const [projects, setProjects] = useState<ProjectDTO[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [graph, setGraph] = useState<GraphPayload | null>(null);
  const [activeNode, setActiveNode] = useState<GraphNode | null>(null);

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

  const width = 680;
  const height = 400;
  const cx = width / 2;
  const cy = height / 2;

  const positions = new Map<string, { x: number; y: number }>();
  if (graph) {
    const others = graph.nodes.filter((n) => n.id !== selectedId);
    positions.set(selectedId, { x: cx, y: cy });
    others.forEach((n, idx) => {
      const angle = (2 * Math.PI * idx) / Math.max(1, others.length);
      positions.set(n.id, {
        x: cx + Math.cos(angle) * 145,
        y: cy + Math.sin(angle) * 135,
      });
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-white">Personal Work Graph</h1>
          <p className="text-xs text-slate-400">
            Interactive node-edge explorer over PostgreSQL relational work graph edges.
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
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-lg border border-navy-600 bg-navy-950 p-3 lg:col-span-2">
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full">
              {graph.edges.map((e) => {
                const s = positions.get(e.source);
                const t = positions.get(e.target);
                if (!s || !t) return null;
                return (
                  <g key={e.id}>
                    <line x1={s.x} y1={s.y} x2={t.x} y2={t.y} stroke="#1E2C4A" strokeWidth={1.5} />
                    <text
                      x={(s.x + t.x) / 2}
                      y={(s.y + t.y) / 2 - 4}
                      fill="#64748B"
                      fontSize="9"
                      textAnchor="middle"
                    >
                      {e.edge_type}
                    </text>
                  </g>
                );
              })}
              {graph.nodes.map((n) => {
                const pos = positions.get(n.id);
                if (!pos) return null;
                const fill = NODE_COLORS[n.type] ?? "#14B8A6";
                return (
                  <g
                    key={`${n.type}:${n.id}`}
                    onClick={() => setActiveNode(n)}
                    className="cursor-pointer"
                  >
                    <circle cx={pos.x} cy={pos.y} r={n.id === selectedId ? 24 : 16} fill={fill} fillOpacity={0.2} stroke={fill} strokeWidth={2} />
                    <text x={pos.x} y={pos.y + 30} fill="#E2E8F0" fontSize="10" textAnchor="middle">
                      {n.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="rounded-lg border border-navy-600 bg-navy-800 p-4">
            <h2 className="text-xs font-semibold uppercase text-teal-400">Inspector</h2>
            {activeNode ? (
              <div className="mt-3 space-y-2 font-mono text-xs">
                <div className="text-white">{activeNode.label}</div>
                <div className="text-teal-400">type: {activeNode.type}</div>
                <div className="break-all text-slate-400">id: {activeNode.id}</div>
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-400">Click any node in the graph to inspect its type and ID.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
