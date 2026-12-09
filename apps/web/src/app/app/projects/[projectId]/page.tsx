"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { ProjectDTO, ResumeProjectDTO } from "@projectra/contracts";
import { apiClient } from "@/lib/api";

export default function ProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [project, setProject] = useState<ProjectDTO | null>(null);
  const [resume, setResume] = useState<ResumeProjectDTO | null>(null);
  const [loadingResume, setLoadingResume] = useState(false);

  useEffect(() => {
    if (!projectId) return;
    apiClient.request<ProjectDTO>(`/projects/${projectId}`).then(setProject).catch(() => {});
  }, [projectId]);

  async function handleResume() {
    if (!projectId) return;
    setLoadingResume(true);
    try {
      const data = await apiClient.resumeProject(projectId);
      setResume(data);
    } finally {
      setLoadingResume(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-navy-600 pb-4">
        <div>
          <div className="font-mono text-xs uppercase text-teal-400">{project?.category ?? "project"}</div>
          <h1 className="mt-1 text-2xl font-semibold text-white">{project?.name ?? "Loading..."}</h1>
          <p className="mt-1 text-xs text-slate-400">{project?.description}</p>
        </div>
        <button
          type="button"
          onClick={handleResume}
          disabled={loadingResume}
          className="rounded-md bg-teal-500 px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-teal-400 disabled:opacity-50"
        >
          {loadingResume ? "Reconstructing State..." : "Resume Project"}
        </button>
      </div>

      {resume && (
        <section className="space-y-4 rounded-lg border border-teal-500/40 bg-navy-800 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">Project Continuity Snapshot</h2>
            <span className="rounded bg-navy-900 px-2 py-0.5 font-mono text-[11px] text-teal-400">
              Freshness: {resume.freshness_status}
            </span>
          </div>

          <div className="rounded border border-navy-600 bg-navy-900 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">What you were doing</span>
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                  resume.what_you_were_doing.verification_status === "verified"
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-amber-500/15 text-amber-300"
                }`}
              >
                {resume.what_you_were_doing.verification_status}
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-200">{resume.what_you_were_doing.summary}</p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded border border-navy-600 bg-navy-900 p-4">
              <h3 className="text-xs font-semibold uppercase text-teal-400">Key Technical Decisions</h3>
              <ul className="mt-2 space-y-2 text-xs text-slate-300">
                {resume.key_decisions.map((d) => (
                  <li key={d.id} className="border-b border-navy-700 pb-1.5 last:border-none">
                    <div className="font-medium text-white">{d.title}</div>
                    <div className="text-slate-400">{d.decision}</div>
                  </li>
                ))}
                {resume.key_decisions.length === 0 && <li className="text-slate-500">None recorded.</li>}
              </ul>
            </div>

            <div className="rounded border border-navy-600 bg-navy-900 p-4">
              <h3 className="text-xs font-semibold uppercase text-teal-400">Suggested Next Actions</h3>
              <ul className="mt-2 space-y-2 text-xs text-slate-300">
                {resume.suggested_next_actions.map((a, idx) => (
                  <li key={idx} className="flex items-center justify-between">
                    <span>{a.title}</span>
                    <span className="font-mono text-[10px] text-emerald-400">{a.verification_status}</span>
                  </li>
                ))}
                {resume.suggested_next_actions.length === 0 && <li className="text-slate-500">No pending actions.</li>}
              </ul>
            </div>
          </div>

          {resume.warnings.length > 0 && (
            <div className="rounded border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
              {resume.warnings.join(" ")}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
