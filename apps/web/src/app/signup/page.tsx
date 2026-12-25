"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { ArrowRight } from "lucide-react";
import { apiClient, setStoredToken } from "@/lib/api";

export default function SignupPage() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [persona, setPersona] = useState("multi_project_builder");
  const [remember, setRemember] = useState(true);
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
      setStoredToken(res.access_token, remember);
      router.push("/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create workspace.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-navy-950 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-navy-600/80 bg-navy-800/95 p-7 shadow-2xl">
        <Link href="/" className="inline-flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-md border border-teal-500/40 bg-teal-500/10 font-mono text-xs font-semibold text-teal-400">
            P
          </span>
          <span className="text-sm font-semibold tracking-tight text-white">PROJECTRA</span>
        </Link>

        <h1 className="mt-5 text-xl font-semibold text-white">Create your workspace</h1>
        <p className="mt-1 text-xs text-slate-400">
          Private by default. Export or delete everything anytime.
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300">Display name</label>
            <input
              required
              placeholder="e.g., Vaidik"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="ui-input mt-1 w-full py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Email</label>
            <input
              type="email"
              required
              autoComplete="email"
              placeholder="you@domain.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="ui-input mt-1 w-full py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="ui-input mt-1 w-full py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Primary workflow</label>
            <select
              value={persona}
              onChange={(e) => setPersona(e.target.value)}
              className="ui-input mt-1 w-full py-2.5 text-sm"
            >
              <option value="multi_project_builder">Multi-project independent developer</option>
              <option value="student">Student developer</option>
              <option value="indie_hacker">Indie hacker</option>
              <option value="freelancer">Freelancer</option>
              <option value="researcher">Independent researcher</option>
            </select>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-400">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-3.5 w-3.5 accent-teal-500"
            />
            Keep me signed in on this browser
          </label>

          {error && (
            <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}
          <button type="submit" disabled={loading} className="ui-btn-primary w-full py-2.5 text-sm">
            {loading ? "Creating workspace..." : "Create workspace"}
            {!loading && <ArrowRight className="h-4 w-4" />}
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
