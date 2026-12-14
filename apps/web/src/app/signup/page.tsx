"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { apiClient, setStoredToken } from "@/lib/api";

export default function SignupPage() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [persona, setPersona] = useState("multi_project_builder");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiClient.request<{ access_token: string }>("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          display_name: displayName,
          email,
          password,
          role_persona: persona,
        }),
      });
      setStoredToken(res.access_token, true);
      router.push("/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create workspace.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-navy-950 px-4">
      <div className="w-full max-w-md rounded-xl border border-navy-600 bg-navy-800 p-7">
        <div className="font-mono text-xs uppercase tracking-widest text-teal-400">Projectra</div>
        <h1 className="mt-1 text-xl font-semibold text-white">Create your developer workspace</h1>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300">Display name</label>
            <input
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1 w-full rounded-md border border-navy-600 bg-navy-900 px-3 py-2 text-sm text-white focus:border-teal-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-md border border-navy-600 bg-navy-900 px-3 py-2 text-sm text-white focus:border-teal-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-md border border-navy-600 bg-navy-900 px-3 py-2 text-sm text-white focus:border-teal-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Primary workflow</label>
            <select
              value={persona}
              onChange={(e) => setPersona(e.target.value)}
              className="mt-1 w-full rounded-md border border-navy-600 bg-navy-900 px-3 py-2 text-sm text-white focus:border-teal-500 focus:outline-none"
            >
              <option value="multi_project_builder">Multi-project independent developer</option>
              <option value="student">Student developer</option>
              <option value="indie_hacker">Indie hacker</option>
              <option value="freelancer">Freelancer</option>
              <option value="researcher">Independent researcher</option>
            </select>
          </div>
          {error && <p className="rounded bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-teal-500 py-2 text-sm font-medium text-navy-950 hover:bg-teal-400 disabled:opacity-50"
          >
            {loading ? "Creating workspace..." : "Create workspace"}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-400">
          Already have an account?{" "}
          <Link href="/login" className="text-teal-400 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
