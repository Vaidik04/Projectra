"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, CheckCircle2, FolderKanban, GitBranch } from "lucide-react";
import { apiClient } from "@/lib/api";

const TEMPLATES = [
  {
    label: "SaaS Web App",
    category: "web",
    stack: ["Next.js", "TypeScript", "FastAPI", "PostgreSQL"],
  },
  {
    label: "Mobile App (Offline-First)",
    category: "mobile",
    stack: ["Kotlin", "Jetpack Compose", "Room"],
  },
  {
    label: "Open Source Library",
    category: "open_source",
    stack: ["Python", "PyPI", "GitHub Actions"],
  },
  {
    label: "AI / ML Experiment",
    category: "ai_ml",
    stack: ["Python", "PyTorch", "pgvector"],
  },
];

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [projectName, setProjectName] = useState("");
  const [projectDesc, setProjectDesc] = useState("");
  const [selectedTpl, setSelectedTpl] = useState(0);
  const [createdProjectId, setCreatedProjectId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function saveProfileStep() {
    setSaving(true);
    try {
      await apiClient.request("/me", {
        method: "PATCH",
        body: JSON.stringify({ timezone }),
      });
      setStep(2);
    } finally {
      setSaving(false);
    }
  }

  async function createFirstProject() {
    if (!projectName.trim()) {
      setStep(3);
      return;
    }
    setSaving(true);
    try {
      const tpl = TEMPLATES[selectedTpl];
      const created = await apiClient.createProject({
        name: projectName.trim(),
        description: projectDesc.trim(),
        category: tpl.category,
        status: "building",
        technology_stack: tpl.stack,
      });
      setCreatedProjectId(created.id);
      setStep(3);
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-navy-950 px-4 py-10">
      <div className="w-full max-w-xl rounded-xl border border-navy-600 bg-navy-800 p-7 shadow-2xl">
        <div className="flex items-center justify-between">
          <span className="font-mono text-xs uppercase tracking-widest text-teal-400">
            Workspace Setup · Step {step} of 3
          </span>
          <Link href="/app/dashboard" className="text-xs text-slate-400 hover:text-white">
            Skip setup
          </Link>
        </div>

        {step === 1 && (
          <div className="mt-5 space-y-4">
            <h1 className="text-xl font-semibold text-white">Welcome to Projectra</h1>
            <p className="text-xs leading-relaxed text-slate-400">
              Let&apos;s tune your personal developer OS so timelines and weekly reviews match your
              local schedule.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-300">Timezone</label>
              <input
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="mt-1 w-full rounded-md border border-navy-600 bg-navy-900 px-3 py-2 font-mono text-xs text-white focus:border-teal-500 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={saveProfileStep}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-md bg-teal-500 px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-teal-400"
            >
              Continue <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="mt-5 space-y-4">
            <div className="flex items-center gap-2 text-teal-400">
              <FolderKanban className="h-4 w-4" />
              <h1 className="text-lg font-semibold text-white">Add your first active project</h1>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {TEMPLATES.map((t, i) => (
                <button
                  key={t.label}
                  type="button"
                  onClick={() => setSelectedTpl(i)}
                  className={`rounded-md border p-2.5 text-left text-xs transition ${
                    selectedTpl === i
                      ? "border-teal-500 bg-teal-500/10 text-white"
                      : "border-navy-600 bg-navy-900 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <div className="font-medium">{t.label}</div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                    {t.stack.slice(0, 3).join(" · ")}
                  </div>
                </button>
              ))}
            </div>
            <input
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="Project name (e.g., JewelBill)"
              className="w-full rounded-md border border-navy-600 bg-navy-900 px-3 py-2 text-sm text-white focus:border-teal-500 focus:outline-none"
            />
            <textarea
              rows={2}
              value={projectDesc}
              onChange={(e) => setProjectDesc(e.target.value)}
              placeholder="One-line goal or context..."
              className="w-full rounded-md border border-navy-600 bg-navy-900 px-3 py-2 text-xs text-white focus:border-teal-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={createFirstProject}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-md bg-teal-500 px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-teal-400"
            >
              {projectName.trim() ? "Create & Continue" : "Skip for now"}{" "}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {step === 3 && (
          <div className="mt-5 space-y-4">
            <div className="flex items-center gap-2 text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              <h1 className="text-lg font-semibold text-white">Connect your workflow</h1>
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              Connect a read-only GitHub App or pair the VS Code companion to automatically feed
              your Personal Work Graph.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Link
                href="/app/integrations"
                className="flex items-center gap-2 rounded-lg border border-navy-600 bg-navy-900 p-3 text-xs text-slate-200 hover:border-teal-500/50"
              >
                <GitBranch className="h-4 w-4 text-teal-400" />
                Connect GitHub App
              </Link>
              <Link
                href="/app/settings/privacy"
                className="flex items-center gap-2 rounded-lg border border-navy-600 bg-navy-900 p-3 text-xs text-slate-200 hover:border-teal-500/50"
              >
                Pair VS Code Companion
              </Link>
            </div>
            <button
              type="button"
              onClick={() =>
                router.push(createdProjectId ? `/app/projects/${createdProjectId}` : "/app/dashboard")
              }
              className="w-full rounded-md bg-teal-500 py-2 text-xs font-semibold text-navy-950 hover:bg-teal-400"
            >
              Enter Workspace
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
