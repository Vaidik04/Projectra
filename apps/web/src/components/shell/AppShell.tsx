"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import {
  Activity,
  Award,
  BookOpen,
  Bot,
  Briefcase,
  CheckSquare,
  Command,
  FolderKanban,
  GitBranch,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  PenTool,
  Plug,
  Search,
  Settings,
  X,
} from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { RelativeTime } from "@/components/ui/RelativeTime";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { apiClient, getApiBaseUrl } from "@/lib/api";

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { href: "/app/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/app/projects", label: "Projects", icon: FolderKanban },
      { href: "/app/tasks", label: "Tasks", icon: CheckSquare },
      { href: "/app/development/repositories", label: "Development", icon: GitBranch },
    ],
  },
  {
    label: "Memory & AI",
    items: [
      { href: "/app/memory", label: "Memory", icon: History },
      { href: "/app/knowledge", label: "Knowledge", icon: BookOpen },
      { href: "/app/search", label: "Search", icon: Search },
      { href: "/app/intelligence/assistant", label: "AI Assistant", icon: Bot },
      { href: "/app/intelligence/graph", label: "Work Graph", icon: Network },
    ],
  },
  {
    label: "Identity",
    items: [
      { href: "/app/professional/achievements", label: "Achievements", icon: Award },
      { href: "/app/professional/portfolio", label: "Portfolio", icon: Briefcase },
      { href: "/app/content", label: "Content Studio", icon: PenTool },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/app/integrations", label: "Integrations", icon: Plug },
      { href: "/app/settings/privacy", label: "Settings", icon: Settings },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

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
  const { me, projects, activeProjectId, setActiveProjectId, signOut } = useWorkspace();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [quickQuestion, setQuickQuestion] = useState("");
  const [quickReply, setQuickReply] = useState<{
    answer: string;
    sources: Array<{ type: string; id: string; title: string }>;
  } | null>(null);
  const [asking, setAsking] = useState(false);

  const [apiHealthy, setApiHealthy] = useState<boolean | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [activeDevices, setActiveDevices] = useState<number>(0);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        setPaletteOpen(false);
        setMobileNavOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const base = getApiBaseUrl();
    fetch(`${base}/api/health`)
      .then((r) => setApiHealthy(r.ok))
      .catch(() => setApiHealthy(false));

    if (!me) return;
    Promise.all([
      apiClient.request<Array<{ last_sync_at: string | null }>>("/connections"),
      apiClient.request<Array<{ revoked_at: string | null }>>("/devices"),
    ])
      .then(([conns, devs]) => {
        const synced = conns.map((c) => c.last_sync_at).filter(Boolean).sort().pop() ?? null;
        setLastSyncAt(synced);
        setActiveDevices(devs.filter((d) => !d.revoked_at).length);
      })
      .catch(() => {});
  }, [me]);

  useEffect(() => {
    if (!paletteOpen || query.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      apiClient
        .search(query.trim())
        .then(setSearchResults)
        .catch(() => setSearchResults([]));
    }, 180);
    return () => clearTimeout(timer);
  }, [paletteOpen, query]);

  async function askQuickAi(e: FormEvent) {
    e.preventDefault();
    if (!quickQuestion.trim()) return;
    setAsking(true);
    try {
      const res = await apiClient.queryAssistant({
        question: quickQuestion,
        project_id: activeProjectId || null,
        include_sources: true,
      });
      setQuickReply({ answer: res.answer, sources: res.sources });
    } catch {
      setQuickReply({ answer: "Sign in to query your workspace.", sources: [] });
    } finally {
      setAsking(false);
    }
  }

  const filteredNav = ALL_NAV_ITEMS.filter((item) =>
    item.label.toLowerCase().includes(query.toLowerCase()),
  );

  const navContent = (
    <div className="space-y-4">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <div className="mb-1 px-2.5 font-mono text-[10px] font-medium uppercase tracking-wider text-slate-500">
            {group.label}
          </div>
          <nav className="space-y-0.5">
            {group.items.map((item) => {
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileNavOpen(false)}
                  className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-teal-500/15 text-teal-300 shadow-[inset_2px_0_0_0_#14B8A6]"
                      : "text-slate-400 hover:bg-navy-800/90 hover:text-slate-200"
                  }`}
                >
                  <item.icon className="h-3.5 w-3.5 shrink-0" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      ))}
    </div>
  );

  const activeProjectName = projects.find((p) => p.id === activeProjectId)?.name;

  return (
    <div className="flex h-screen flex-col bg-navy-900 text-slate-200">
      {/* Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-navy-600/70 bg-navy-950/95 px-3 backdrop-blur sm:px-4">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            className="rounded p-1 text-slate-400 hover:bg-navy-800 hover:text-white md:hidden"
            aria-label="Toggle navigation"
          >
            {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
          <Link href="/app/dashboard" className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded border border-teal-500/40 bg-teal-500/10 font-mono text-xs font-semibold text-teal-400">
              P
            </span>
            <span className="hidden text-sm font-semibold tracking-tight text-white sm:inline">
              PROJECTRA
            </span>
          </Link>

          {projects.length > 0 && (
            <select
              aria-label="Global project scope"
              value={activeProjectId}
              onChange={(e) => setActiveProjectId(e.target.value)}
              className="hidden rounded-md border border-navy-600/80 bg-navy-800/90 px-2.5 py-1 text-xs text-slate-200 focus:border-teal-500 focus:outline-none lg:block"
            >
              <option value="">All Projects ({projects.length})</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="flex w-full max-w-xs items-center justify-between rounded-md border border-navy-600/80 bg-navy-800/70 px-3 py-1.5 text-xs text-slate-400 transition hover:border-teal-500/50 hover:text-slate-200"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3 w-3 shrink-0" />
            <span className="truncate">Search projects, ADRs, tasks...</span>
          </span>
          <kbd className="ml-2 inline-flex shrink-0 items-center gap-0.5 rounded border border-navy-600 bg-navy-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
            <Command className="h-2.5 w-2.5" />K
          </kbd>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAssistantOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition ${
              assistantOpen
                ? "border-teal-500/60 bg-teal-500/15 text-teal-300"
                : "border-navy-600 bg-navy-800 text-teal-400 hover:border-teal-500/50"
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Context AI</span>
          </button>
          <Link href="/app/projects/new" className="ui-btn-primary px-2.5 py-1">
            + Project
          </Link>
          {me ? (
            <button
              type="button"
              onClick={signOut}
              title={`Signed in as ${me.email} — Sign out`}
              className="inline-flex items-center gap-1.5 rounded-md border border-navy-600 bg-navy-800 px-2 py-1 text-xs text-slate-300 transition hover:border-rose-500/40 hover:text-white"
            >
              <span className="hidden max-w-[90px] truncate sm:inline">{me.display_name}</span>
              <LogOut className="h-3 w-3" />
            </button>
          ) : (
            <Link href="/login" className="ui-btn-secondary px-2.5 py-1">
              Sign in
            </Link>
          )}
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[1px] md:hidden"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className="h-full w-64 overflow-y-auto border-r border-navy-600 bg-navy-950 p-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            {navContent}
          </aside>
        </div>
      )}

      {/* Main 3-Column Body */}
      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-56 shrink-0 overflow-y-auto border-r border-navy-600/70 bg-navy-950/60 p-3 md:block">
          {navContent}
        </aside>

        <main className="min-w-0 flex-1 overflow-y-auto p-5 sm:p-7">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>

        {assistantOpen && (
          <aside className="flex w-80 shrink-0 flex-col border-l border-navy-600/70 bg-navy-950/80 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-teal-400">
                Scoped Assistant
              </span>
              <button
                type="button"
                onClick={() => setAssistantOpen(false)}
                className="rounded p-0.5 text-slate-400 hover:bg-navy-800 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Scope:{" "}
              <span className="font-mono text-slate-200">
                {activeProjectName ?? "Entire Workspace"}
              </span>
            </p>
            <form onSubmit={askQuickAi} className="mt-3 space-y-2">
              <input
                value={quickQuestion}
                onChange={(e) => setQuickQuestion(e.target.value)}
                placeholder="Ask workspace memory..."
                className="ui-input w-full"
              />
              <button type="submit" disabled={asking} className="ui-btn-primary w-full py-1.5">
                {asking ? "Thinking..." : "Ask"}
              </button>
            </form>
            {quickReply && (
              <div className="mt-3 space-y-2 rounded-lg border border-navy-600 bg-navy-900 p-3 text-xs text-slate-200">
                <p className="leading-relaxed">{quickReply.answer}</p>
                {quickReply.sources.length > 0 && (
                  <div className="border-t border-navy-700 pt-2">
                    <div className="font-mono text-[10px] uppercase text-slate-400">Sources</div>
                    <ul className="mt-1 space-y-1 font-mono text-[10px] text-teal-300">
                      {quickReply.sources.map((s) => (
                        <li key={s.id} className="truncate">
                          [{s.type}] {s.title}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Live Bottom Status Strip */}
      <footer className="flex h-7 shrink-0 items-center justify-between border-t border-navy-600/70 bg-navy-950 px-4 font-mono text-[11px] text-slate-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                apiHealthy === true
                  ? "bg-emerald-400"
                  : apiHealthy === false
                    ? "bg-rose-400"
                    : "bg-slate-500"
              }`}
            />
            {apiHealthy === true
              ? "API Online"
              : apiHealthy === false
                ? "API Offline"
                : "Checking API..."}
          </span>
          <span className="hidden items-center gap-1.5 sm:inline-flex">
            <Activity className="h-3 w-3 text-teal-400" />
            Sync: <RelativeTime iso={lastSyncAt} />
          </span>
          <span className="hidden sm:inline">IDE Devices: {activeDevices}</span>
        </div>
        <span>PROJECTRA 1.0</span>
      </footer>

      {paletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 pt-24 backdrop-blur-[1px]"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-navy-600 bg-navy-800 p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search workspace records or jump to screen..."
              className="w-full rounded-lg border border-navy-600 bg-navy-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-teal-500 focus:outline-none"
            />
            <div className="mt-2 max-h-80 space-y-1 overflow-y-auto">
              {searchResults.length > 0 && (
                <div className="px-2 pt-1 font-mono text-[10px] uppercase text-slate-500">
                  Workspace Results
                </div>
              )}
              {searchResults.map((res) => (
                <button
                  key={`${res.type}:${res.id}`}
                  type="button"
                  onClick={() => {
                    setPaletteOpen(false);
                    setQuery("");
                    router.push(res.href);
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs text-slate-200 hover:bg-navy-700"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{res.title}</div>
                    <div className="truncate font-mono text-[10px] text-slate-400">
                      {res.subtitle}
                    </div>
                  </div>
                  <StatusBadge status={res.type} className="ml-2 shrink-0" />
                </button>
              ))}
              <div className="px-2 pt-2 font-mono text-[10px] uppercase text-slate-500">
                Navigation
              </div>
              {filteredNav.map((item) => (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => {
                    setPaletteOpen(false);
                    setQuery("");
                    router.push(item.href);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs text-slate-300 hover:bg-navy-700 hover:text-white"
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
