"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { apiClient } from "@/lib/api";

export default function NewProjectPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("web");
  const [status, setStatus] = useState("planning");
  const [stack, setStack] = useState("Next.js, FastAPI, PostgreSQL");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      const created = await apiClient.createProject({
        name,
        description,
        category,
        status,
        technology_stack: stack
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      });
      router.push(`/app/projects/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project.");
    }
  }

  return (
    <div className="mx-auto max-w-xl rounded-lg border border-navy-600 bg-navy-800 p-6">
      <h1 className="text-lg font-semibold text-white">Create Project</h1>
      <form onSubmit={onSubmit} className="mt-5 space-y-4">
        <div>
          <label className="block text-xs text-slate-300">Project name</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded border border-navy-600 bg-navy-900 px-3 py-2 text-sm text-white"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-300">Description</label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1 w-full rounded border border-navy-600 bg-navy-900 px-3 py-2 text-sm text-white"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-300">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full rounded border border-navy-600 bg-navy-900 px-3 py-2 text-sm text-white"
            >
              {["mobile", "web", "ai_ml", "research", "open_source", "business", "learning", "freelance", "content", "experimental"].map(
                (c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ),
              )}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-300">Lifecycle stage</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="mt-1 w-full rounded border border-navy-600 bg-navy-900 px-3 py-2 text-sm text-white"
            >
              {["idea", "planning", "building", "testing", "launch", "maintenance", "archived"].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className="block text-xs text-slate-300">Technology stack (comma-separated)</label>
          <input
            value={stack}
            onChange={(e) => setStack(e.target.value)}
            className="mt-1 w-full rounded border border-navy-600 bg-navy-900 px-3 py-2 text-sm text-white"
          />
        </div>
        {error && <p className="text-xs text-rose-400">{error}</p>}
        <button
          type="submit"
          className="rounded bg-teal-500 px-4 py-2 text-sm font-medium text-navy-950 hover:bg-teal-400"
        >
          Create Project
        </button>
      </form>
    </div>
  );
}
