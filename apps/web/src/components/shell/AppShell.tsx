"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import {
  Activity,
  Award,
  BookOpen,
  Bot,
  CheckSquare,
  Command,
  FolderKanban,
  GitBranch,
  History,
  LayoutDashboard,
  Network,
  PenTool,
  Plug,
  Search,
  Settings,
} from "lucide-react";
import { apiClient } from "@/lib/api";

const NAV_ITEMS = [
  { href: "/app/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/app/projects", label: "Projects", icon: FolderKanban },
  { href: "/app/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/app/development/repositories", label: "Development", icon: GitBranch },
  { href: "/app/memory", label: "Memory", icon: History },
  { href: "/app/knowledge", label: "Knowledge", icon: BookOpen },
  { href: "/app/search", label: "Search", icon: Search },
  { href: "/app/intelligence/assistant", label: "AI Assistant", icon: Bot },
  { href: "/app/intelligence/graph", label: "Work Graph", icon: Network },
  { href: "/app/professional/achievements", label: "Achievements", icon: Award },
  { href: "/app/professional/portfolio", label: "Portfolio", icon: Award },
  { href: "/app/content", label: "Content Studio", icon: PenTool },
  { href: "/app/integrations", label: "Integrations", icon: Plug },
  { href: "/app/settings/privacy", label: "Settings", icon: Settings },
];

interface SearchResult {
  type: string;
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [quickQuestion, setQuickQuestion] = useState("");
  const [quickAnswer, setQuickAnswer] = useState<string | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        setPaletteOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!paletteOpen || query.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      apiClient
        .request<SearchResult[]>(`/search?q=${encodeURIComponent(query.trim())}`)
        .then(setSearchResults)
        .catch(() => setSearchResults([]));
    }, 180);
    return () => clearTimeout(timer);
  }, [paletteOpen, query]);

  async function askQuickAi(e: FormEvent) {
    e.preventDefault();
    if (!quickQuestion.trim()) return;
    try {
      const res = await apiClient.request<{ answer: string }>("/assistant/query", {
        method: "POST",
        body: JSON.stringify({ question: quickQuestion }),
      });
      setQuickAnswer(res.answer);
    } catch {
      setQuickAnswer("Sign in to query your workspace.");
    }
  }

  const filteredNav = NAV_ITEMS.filter((item) =>
    item.label.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="flex h-screen flex-col bg-navy-900 text-slate-200">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-navy-600/80 bg-navy-950 px-4">
        <div className="flex items-center gap-3">
          <Link href="/app/dashboard" className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded border border-teal-500/40 bg-teal-500/10 font-mono text-xs font-semibold text-teal-400">
              P
            </span>
            <span className="text-sm font-semibold tracking-tight text-white">PROJECTRA</span>
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="flex w-72 items-center justify-between rounded-md border border-navy-600 bg-navy-800 px-3 py-1 text-xs text-slate-400 hover:border-teal-500/50"
        >
          <span>Search projects, ADRs, tasks...</span>
          <kbd className="inline-flex items-center gap-0.5 rounded bg-navy-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
            <Command className="h-2.5 w-2.5" />K
          </kbd>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAssistantOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-md border border-navy-600 bg-navy-800 px-2.5 py-1 text-xs text-teal-400 hover:border-teal-500/50"
          >
            <Bot className="h-3.5 w-3.5" />
            Context AI
          </button>
          <Link
            href="/app/projects/new"
            className="rounded-md bg-teal-500 px-2.5 py-1 text-xs font-medium text-navy-950 hover:bg-teal-400"
          >
            + New Project
          </Link>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-52 shrink-0 border-r border-navy-600/80 bg-navy-950/60 p-2.5 md:block">
          <nav className="space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-teal-500/15 text-teal-400"
                      : "text-slate-400 hover:bg-navy-800 hover:text-slate-200"
                  }`}
                >
                  <item.icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </aside>

        <main className="min-w-0 flex-1 overflow-y-auto p-6">{children}</main>

        {assistantOpen && (
          <aside className="flex w-80 shrink-0 flex-col border-l border-navy-600/80 bg-navy-950/70 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-teal-400">
                Scoped Assistant
              </span>
              <button
                type="button"
                onClick={() => setAssistantOpen(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>
            <form onSubmit={askQuickAi} className="mt-3 space-y-2">
              <input
                value={quickQuestion}
                onChange={(e) => setQuickQuestion(e.target.value)}
                placeholder="Ask workspace memory..."
                className="w-full rounded border border-navy-600 bg-navy-900 px-2.5 py-1.5 text-xs text-white"
              />
              <button
                type="submit"
                className="w-full rounded bg-teal-500 py-1.5 text-xs font-medium text-navy-950"
              >
                Ask
              </button>
            </form>
            {quickAnswer && (
              <p className="mt-3 rounded border border-navy-600 bg-navy-900 p-3 text-xs text-slate-200">
                {quickAnswer}
              </p>
            )}
          </aside>
        )}
      </div>

      <footer className="flex h-7 shrink-0 items-center justify-between border-t border-navy-600/80 bg-navy-950 px-4 font-mono text-[11px] text-slate-400">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            API Connected
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Activity className="h-3 w-3 text-teal-400" />
            Personal Work Graph Active
          </span>
        </div>
        <span>PROJECTRA 1.0</span>
      </footer>

      {paletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-24"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-lg border border-navy-600 bg-navy-800 p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search workspace records or jump to screen..."
              className="w-full rounded border border-navy-600 bg-navy-900 px-3 py-2 text-sm text-white focus:border-teal-500 focus:outline-none"
            />
            <div className="mt-2 max-h-72 space-y-1 overflow-y-auto">
              {searchResults.map((res) => (
                <button
                  key={`${res.type}:${res.id}`}
                  type="button"
                  onClick={() => {
                    setPaletteOpen(false);
                    setQuery("");
                    router.push(res.href);
                  }}
                  className="flex w-full items-center justify-between rounded px-2.5 py-2 text-left text-xs text-slate-200 hover:bg-navy-700"
                >
                  <span className="truncate font-medium">{res.title}</span>
                  <span className="ml-2 shrink-0 font-mono text-[10px] uppercase text-teal-400">
                    {res.type}
                  </span>
                </button>
              ))}
              {filteredNav.map((item) => (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => {
                    setPaletteOpen(false);
                    setQuery("");
                    router.push(item.href);
                  }}
                  className="flex w-full items-center gap-2.5 rounded px-2.5 py-2 text-left text-xs text-slate-300 hover:bg-navy-700"
                >
                  <item.icon className="h-3.5 w-3.5 text-teal-400" />
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
