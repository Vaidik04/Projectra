"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import { apiClient, setStoredToken } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiClient.request<{ access_token: string }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setStoredToken(res.access_token, remember);
      router.push("/app/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign in.");
    } finally {
      setLoading(false);
    }
  }

  function fillDemo() {
    setEmail("vaidik@projectra.dev");
    setPassword("projectra-dev-123");
    setError(null);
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

        <h1 className="mt-5 text-xl font-semibold text-white">Welcome back</h1>
        <p className="mt-1 text-xs text-slate-400">
          Sign in to pick up your projects, ADRs, and work graph.
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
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
            <label className="block text-xs font-medium text-slate-300">Password</label>
            <input
              type="password"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="ui-input mt-1 w-full py-2.5 text-sm"
            />
          </div>

          <div className="flex items-center justify-between text-xs">
            <label className="inline-flex cursor-pointer items-center gap-2 text-slate-400">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-3.5 w-3.5 accent-teal-500"
              />
              Remember this browser
            </label>
            <button
              type="button"
              onClick={fillDemo}
              className="inline-flex items-center gap-1 text-teal-400 hover:underline"
            >
              <Sparkles className="h-3 w-3" />
              Use demo account
            </button>
          </div>

          {error && (
            <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <button type="submit" disabled={loading} className="ui-btn-primary w-full py-2.5 text-sm">
            {loading ? "Signing in..." : "Sign in"}
            {!loading && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-400">
          New to Projectra?{" "}
          <Link href="/signup" className="text-teal-400 hover:underline">
            Create personal workspace
          </Link>
        </p>
      </div>
    </main>
  );
}
