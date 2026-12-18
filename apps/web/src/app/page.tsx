import Link from "next/link";
import { ArrowRight, CheckCircle2, FileText, GitBranch, History, Terminal } from "lucide-react";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-navy-950 text-slate-200">
      <header className="mx-auto flex max-w-6xl items-center justify-between border-b border-navy-600/50 px-6 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-md border border-teal-500/40 bg-teal-500/10 font-mono text-xs font-semibold text-teal-400">
            P
          </div>
          <span className="text-sm font-semibold tracking-tight text-slate-100">PROJECTRA</span>
        </div>
        <div className="flex items-center gap-3 text-xs">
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

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-16 lg:grid-cols-12 lg:py-20">
        <div className="lg:col-span-6">
          <p className="font-mono text-[11px] uppercase tracking-widest text-teal-400">
            Personal Developer OS
          </p>
          <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl">
            Step away for a month. Pick up in thirty seconds.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-400">
            When you juggle three or four projects at once, context gets buried in old branches,
            half-written notes, and forgotten decisions. Projectra connects your GitHub activity,
            VS Code sessions, tasks, and ADRs into one personal work graph—so nothing meaningful
            gets lost.
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/app/dashboard"
              className="inline-flex items-center gap-2 rounded-md bg-teal-500 px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-teal-400"
            >
              Open Command Center
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-md border border-navy-600 bg-navy-800 px-4 py-2 text-xs font-medium text-slate-200 hover:border-teal-500/50"
            >
              Sign in with Demo Account
            </Link>
          </div>
          <p className="mt-3 font-mono text-[11px] text-slate-500">
            Local demo: vaidik@projectra.dev · projectra-dev-123
          </p>
        </div>

        {/* Authentic Continuity Card Preview */}
        <div className="lg:col-span-6">
          <div className="rounded-xl border border-navy-600/90 bg-navy-900 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-navy-700 pb-3">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-teal-400" />
                <span className="text-xs font-semibold text-white">Resume: JewelBill</span>
              </div>
              <span className="rounded bg-navy-800 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                32d since last session
              </span>
            </div>

            <div className="mt-4 rounded-lg border border-navy-700 bg-navy-950/70 p-3.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase text-slate-400">
                  Where you stopped
                </span>
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                  verified
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                Refactored PdfExporter to stream pages on{" "}
                <code className="font-mono text-teal-300">feat/streamed-pdf-export</code>; left
                WorkManager backup retry test pending.
              </p>
            </div>

            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <div className="rounded-lg border border-navy-700 bg-navy-950/70 p-3">
                <div className="font-mono text-[10px] uppercase text-teal-400">Key Decision</div>
                <p className="mt-1 text-xs text-slate-300">
                  Use Room + SQLCipher locally for offline jeweler billing.
                </p>
              </div>
              <div className="rounded-lg border border-navy-700 bg-navy-950/70 p-3">
                <div className="font-mono text-[10px] uppercase text-teal-400">Next Up</div>
                <p className="mt-1 text-xs text-slate-300">
                  Review open PR #42 · Finish encrypted Room backup worker.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl border-t border-navy-600/50 px-6 py-12">
        <div className="grid gap-6 md:grid-cols-3">
          {[
            {
              icon: GitBranch,
              title: "Sits underneath your tools",
              body: "Keep using GitHub and VS Code. Projectra links issues, PRs, and sessions without duplicating them into stale copies.",
            },
            {
              icon: FileText,
              title: "Facts stay separate from guesses",
              body: "Every memory record and assistant answer points back to a real commit, task, note, or ADR—never ungrounded hallucinations.",
            },
            {
              icon: Terminal,
              title: "Private by architecture",
              body: "The VS Code companion never reads file contents, terminal output, or keystrokes, and local-only notes stay off cloud indexes.",
            },
          ].map((item) => (
            <div key={item.title} className="rounded-lg border border-navy-600/70 bg-navy-900/60 p-5">
              <item.icon className="h-4 w-4 text-teal-400" />
              <h2 className="mt-3 text-sm font-semibold text-white">{item.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{item.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-8 flex items-center gap-2 font-mono text-[11px] text-slate-500">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
          <span>100% open source · PostgreSQL + pgvector · Next.js + FastAPI</span>
        </div>
      </section>
    </main>
  );
}
