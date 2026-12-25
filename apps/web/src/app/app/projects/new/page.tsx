"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { ArrowLeft, Rocket } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { apiClient } from "@/lib/api";

const TEMPLATES = [
  { label: "Web SaaS", category: "web", stack: "Next.js, TypeScript, FastAPI, PostgreSQL" },
  { label: "Android / Mobile", category: "mobile", stack: "Kotlin, Jetpack Compose, Room" },
  { label: "Open Source", category: "open_source", stack: "Python, TypeScript, GitHub Actions" },
  { label: "AI / ML Research", category: "ai_ml", stack: "Python, PyTorch, pgvector" },
];

export default function NewProjectPage() {
  const router = useRouter();
  const { refreshWorkspace, pushToast } = useWorkspace();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("web");
  const [status, setStatus] = useState("building");
  const [priority, setPriority] = useState("medium");
  const [stack, setStack] = useState("Next.js, TypeScript, FastAPI, PostgreSQL");
  const [goalsRaw, setGoalsRaw] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const created = await apiClient.request<{ id: string }>("/projects", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          category,
          status,
          priority,
          technology_stack: stack
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          goals: goalsRaw
            .split("\n")
            .map((g) => g.trim())
            .filter(Boolean),
        }),
      });
      await refreshWorkspace();
      pushToast(`Created "${name.trim()}"`, "success");
      router.push(`/app/projects/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link
        href="/app/projects"
        className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Projects
      </Link>

      <div className="ui-card p-6">
        <h1 className="text-xl font-semibold text-white">Create Project</h1>
        <p className="mt-1 text-xs text-slate-400">
          Pick a starter template or customize your stack, lifecycle stage, and initial goals.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TEMPLATES.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              onClick={() => {
                setCategory(tpl.category);
                setStack(tpl.stack);
              }}
              className={`rounded-lg border p-2.5 text-left text-xs transition ${
                category === tpl.category
                  ? "border-teal-500/70 bg-teal-500/10 text-white"
                  : "border-navy-600 bg-navy-900 text-slate-400 hover:text-slate-200"
              }`}
            >
              {tpl.label}
            </button>
          ))}
        </div>

        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300">Project name</label>
            <input
              required
              placeholder="e.g., JewelBill"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="ui-input mt-1 w-full py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Description</label>
            <textarea
              rows={2}
              placeholder="What are you building and who is it for?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="ui-input mt-1 w-full text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-300">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="ui-input mt-1 w-full"
              >
                {[
                  "mobile",
                  "web",
                  "ai_ml",
                  "research",
                  "open_source",
                  "business",
                  "learning",
                  "freelance",
                  "content",
                  "experimental",
                ].map((c) => (
                  <option key={c} value={c}>
                    {c.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">Lifecycle stage</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="ui-input mt-1 w-full"
              >
                {["idea", "planning", "building", "testing", "launch", "maintenance", "archived"].map(
                  (s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ),
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="ui-input mt-1 w-full"
              >
                {["low", "medium", "high"].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">
              Technology stack (comma-separated)
            </label>
            <input
              value={stack}
              onChange={(e) => setStack(e.target.value)}
              className="ui-input mt-1 w-full font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">
              Initial goals (optional, one per line)
            </label>
            <textarea
              rows={3}
              placeholder={"Ship offline backup\nConnect GitHub repository"}
              value={goalsRaw}
              onChange={(e) => setGoalsRaw(e.target.value)}
              className="ui-input mt-1 w-full"
            />
          </div>
          {error && (
            <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Link href="/app/projects" className="ui-btn-secondary">
              Cancel
            </Link>
            <button type="submit" disabled={saving} className="ui-btn-primary">
              <Rocket className="h-3.5 w-3.5" />
              {saving ? "Creating..." : "Create Project"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
