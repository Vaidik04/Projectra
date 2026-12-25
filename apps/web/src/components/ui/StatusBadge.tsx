"use client";

const STYLES: Record<string, string> = {
  // Verification & trust states
  verified: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  inferred: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  needs_review: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  disputed: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  // Project lifecycle
  idea: "border-slate-500/30 bg-slate-500/10 text-slate-300",
  planning: "border-sky-500/30 bg-sky-500/10 text-sky-300",
  building: "border-teal-500/30 bg-teal-500/10 text-teal-300",
  testing: "border-violet-500/30 bg-violet-500/10 text-violet-300",
  launch: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  maintenance: "border-indigo-500/30 bg-indigo-500/10 text-indigo-300",
  archived: "border-slate-600/40 bg-slate-800 text-slate-400",
  // Task & workflow
  completed: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  approved: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  accepted: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  superseded: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  blocked: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  error: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  failed: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  warning: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  high: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  medium: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  low: "border-slate-500/30 bg-slate-500/10 text-slate-300",
  healthy: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  degraded: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  draft: "border-slate-500/30 bg-slate-500/10 text-slate-300",
};

export function StatusBadge({ status, className = "" }: { status: string; className?: string }) {
  const key = status.toLowerCase();
  const palette = STYLES[key] ?? "border-navy-600 bg-navy-900 text-slate-300";
  return (
    <span
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide ${palette} ${className}`}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}
