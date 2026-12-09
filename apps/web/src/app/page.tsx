import Link from "next/link";
import { ArrowRight, GitBranch, History, ShieldCheck, Sparkles } from "lucide-react";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-navy-950 text-slate-200">
      <header className="mx-auto flex max-w-6xl items-center justify-between border-b border-navy-600/60 px-6 py-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-teal-500/40 bg-teal-500/10 font-mono text-sm font-semibold text-teal-400">
            P
          </div>
          <span className="font-semibold tracking-tight text-slate-100">PROJECTRA</span>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <Link href="/login" className="rounded-md px-3 py-1.5 text-slate-300 hover:text-white">
            Sign in
          </Link>
          <Link
            href="/signup"
            className="rounded-md bg-teal-500 px-3.5 py-1.5 font-medium text-navy-950 hover:bg-teal-400"
          >
            Open Workspace
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-20">
        <p className="font-mono text-xs uppercase tracking-widest text-teal-400">
          Personal Developer Operating System
        </p>
        <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight text-white sm:text-5xl">
          Your work, connected. Your progress, remembered. Your achievements, evidenced.
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-400">
          Projectra connects your GitHub repositories, VS Code sessions, tasks, and architectural
          decisions into one Personal Work Graph—so you can step away for weeks and recover your
          exact context in seconds.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/app/dashboard"
            className="inline-flex items-center gap-2 rounded-md bg-teal-500 px-5 py-2.5 text-sm font-medium text-navy-950 hover:bg-teal-400"
          >
            Launch Command Center
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-md border border-navy-600 bg-navy-800 px-5 py-2.5 text-sm font-medium text-slate-200 hover:border-teal-500/50"
          >
            Sign In
          </Link>
        </div>

        <div className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: History,
              title: "Resume Project",
              body: "Recover what you were doing, what changed on GitHub, and what to tackle next—with every claim linked to evidence.",
            },
            {
              icon: GitBranch,
              title: "Multi-Repo Universe",
              body: "Map mobile, backend, and shared library repos into unified projects without duplicating GitHub issues.",
            },
            {
              icon: Sparkles,
              title: "Provenance-Aware AI",
              body: "Verified facts stay separate from AI inferences. Mutating actions wait for your explicit approval.",
            },
            {
              icon: ShieldCheck,
              title: "Private by Default",
              body: "Your VS Code companion never records file contents, terminal output, or keystrokes.",
            },
          ].map((card) => (
            <div key={card.title} className="rounded-lg border border-navy-600/80 bg-navy-800/70 p-5">
              <card.icon className="h-5 w-5 text-teal-400" />
              <h2 className="mt-3 text-sm font-semibold text-white">{card.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{card.body}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
