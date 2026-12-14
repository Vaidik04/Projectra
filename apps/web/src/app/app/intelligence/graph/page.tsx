"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { apiClient } from "@/lib/api";

interface GraphNodeDTO {
  id: string;
  type: string;
  label: string;
}

interface GraphPayload {
  nodes: GraphNodeDTO[];
  edges: Array<{
    id: string;
    source: string;
    target: string;
    edge_type: string;
    verification_status: string;
  }>;
}

const NODE_COLORS: Record<string, string> = {
  project: "#14B8A6",
  repository: "#60A5FA",
  task: "#FBBF24",
  decision: "#C084FC",
  session: "#34D399",
  achievement: "#F472B6",
  external_object: "#94A3B8",
  note: "#38BDF8",
};

export default function WorkGraphPage() {
  const { projects, activeProjectId } = useWorkspace();
  const [selectedId, setSelectedId] = useState("");
  const [graph, setGraph] = useState<GraphPayload | null>(null);
  const [activeNode, setActiveNode] = useState<GraphNodeDTO | null>(null);
  const [hiddenTypes, setHiddenTypes] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (activeProjectId) {
      setSelectedId(activeProjectId);
    } else if (!selectedId && projects[0]) {
      setSelectedId(projects[0].id);
    }
  }, [activeProjectId, projects, selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    apiClient.request<GraphPayload>(`/projects/${selectedId}/graph`).then(setGraph).catch(() => {});
  }, [selectedId]);

  const { flowNodes, flowEdges, nodeTypes } = useMemo(() => {
    if (!graph) return { flowNodes: [] as Node[], flowEdges: [] as Edge[], nodeTypes: [] as string[] };
    const types = Array.from(new Set(graph.nodes.map((n) => n.type)));
    const visibleNodes = graph.nodes.filter((n) => !hiddenTypes.has(n.type) || n.id === selectedId);
    const visibleIds = new Set(visibleNodes.map((n) => n.id));
    const others = visibleNodes.filter((n) => n.id !== selectedId);

    const nodes: Node[] = visibleNodes.map((n) => {
      const isCenter = n.id === selectedId;
      const idx = others.findIndex((o) => o.id === n.id);
      const angle = isCenter ? 0 : (2 * Math.PI * idx) / Math.max(1, others.length);
      const radius = isCenter ? 0 : 210;
      const color = NODE_COLORS[n.type] ?? "#14B8A6";
      return {
        id: n.id,
        position: {
          x: 340 + Math.cos(angle) * radius,
          y: 220 + Math.sin(angle) * radius,
        },
        data: { label: `${n.label} (${n.id.slice(0, 6)})` },
        style: {
          background: "#0E1629",
          color: "#E2E8F0",
          border: `1.5px solid ${color}`,
          borderRadius: 8,
          fontSize: 11,
          fontFamily: "var(--font-mono)",
          padding: "6px 10px",
        },
      };
    });

    const edges: Edge[] = graph.edges
      .filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))
      .map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.edge_type,
        style: { stroke: "#1E2C4A", strokeWidth: 1.5 },
        labelStyle: { fill: "#94A3B8", fontSize: 10 },
        labelBgStyle: { fill: "#080D1A" },
      }));

    return { flowNodes: nodes, flowEdges: edges, nodeTypes: types };
  }, [graph, hiddenTypes, selectedId]);

  function toggleType(t: string) {
    setHiddenTypes((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Personal Work Graph</h1>
          <p className="text-xs text-slate-400">
            Interactive React Flow explorer backed by PostgreSQL relational edges.
          </p>
        </div>
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="rounded-md border border-navy-600 bg-navy-800 px-3 py-1.5 text-xs text-white"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {nodeTypes.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {nodeTypes.map((t) => {
            const hidden = hiddenTypes.has(t);
            return (
              <button
                key={t}
                type="button"
                onClick={() => toggleType(t)}
                className={`rounded-md border px-2.5 py-1 font-mono text-[11px] transition ${
                  hidden
                    ? "border-navy-700 bg-navy-900 text-slate-500 line-through"
                    : "border-navy-600 bg-navy-800 text-slate-200 hover:border-teal-500/50"
                }`}
              >
                {t}
              </button>
            );
          })}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-4">
        <div className="h-[460px] overflow-hidden rounded-xl border border-navy-600 bg-navy-950 lg:col-span-3">
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            fitView
            onNodeClick={(_evt, node) => {
              const found = graph?.nodes.find((n) => n.id === node.id) ?? null;
              setActiveNode(found);
            }}
          >
            <Background color="#1E2C4A" gap={20} />
            <Controls />
            <MiniMap
              nodeColor={() => "#14B8A6"}
              maskColor="rgba(8, 13, 26, 0.7)"
              style={{ background: "#0E1629" }}
            />
          </ReactFlow>
        </div>

        <div className="rounded-xl border border-navy-600 bg-navy-800 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-teal-400">
            Provenance Inspector
          </h2>
          {activeNode ? (
            <div className="mt-3 space-y-2 font-mono text-xs">
              <div className="text-white">{activeNode.label}</div>
              <div className="text-teal-400">type: {activeNode.type}</div>
              <div className="break-all text-slate-400">id: {activeNode.id}</div>
            </div>
          ) : (
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              Click any node in the graph to inspect its type, ID, and relationships.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
