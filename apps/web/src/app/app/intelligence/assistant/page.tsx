"use client";

import { FormEvent, useEffect, useState } from "react";
import { Check, ShieldAlert } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { RelativeTime } from "@/components/ui/RelativeTime";
import { apiClient } from "@/lib/api";

interface AssistantResponse {
  conversation_id: string;
  answer: string;
  confidence: { level: string; reason: string };
  sources: Array<{ type: string; id: string; title: string }>;
}

interface ConversationDTO {
  id: string;
  mode: string;
  title: string;
  created_at: string;
}

interface ProposedActionDTO {
  id: string;
  action_type: string;
  parameters: Record<string, unknown>;
  status: string;
}

const MODES = ["project", "work", "memory", "career", "weekly"] as const;

export default function AssistantPage() {
  const { activeProjectId, projects, pushToast } = useWorkspace();
  const [mode, setMode] = useState<(typeof MODES)[number]>("project");
  const [question, setQuestion] = useState("");
  const [reply, setReply] = useState<AssistantResponse | null>(null);
  const [conversations, setConversations] = useState<ConversationDTO[]>([]);
  const [proposedAction, setProposedAction] = useState<ProposedActionDTO | null>(null);

  async function loadHistory() {
    const list = await apiClient.request<ConversationDTO[]>("/assistant/conversations");
    setConversations(list);
  }

  useEffect(() => {
    loadHistory().catch(() => {});
  }, []);

  async function onAsk(e: FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    const res = await apiClient.queryAssistant({
      question,
      project_id: activeProjectId || null,
      mode,
      include_sources: true,
    });
    setReply(res);
    setProposedAction(null);
    await loadHistory();
  }

  async function proposeFollowUpTask() {
    const targetProject = activeProjectId || projects[0]?.id;
    if (!targetProject || !reply) return;
    const action = await apiClient.proposeAction({
      action_type: "create_task",
      project_id: targetProject,
      parameters: {
        title: `Follow up: ${question.slice(0, 80)}`,
        description: reply.answer,
        priority: "medium",
      },
    });
    setProposedAction(action);
  }

  async function approveProposedAction() {
    if (!proposedAction) return;
    const res = await apiClient.approveAction(proposedAction.id);
    setProposedAction({ ...proposedAction, status: res.status });
    pushToast("Assistant action approved and executed", "success");
  }

  return (
    <div className="grid gap-6 lg:grid-cols-4">
      <div className="space-y-5 lg:col-span-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-white">AI Intelligence</h1>
            <p className="text-xs text-slate-400">
              Source-grounded Q&A with verified citations and approval-gated write actions.
            </p>
          </div>
          <div className="flex gap-1 rounded-md border border-navy-600 bg-navy-800 p-1 text-xs">
            {MODES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded px-2.5 py-1 capitalize ${
                  mode === m ? "bg-teal-500 font-medium text-navy-950" : "text-slate-300 hover:text-white"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={onAsk} className="flex gap-2">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about technical decisions, architecture, or unfinished tasks..."
            className="flex-1 rounded-md border border-navy-600 bg-navy-800 px-3 py-2 text-sm text-white focus:border-teal-500 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-md bg-teal-500 px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-teal-400"
          >
            Ask
          </button>
        </form>

        {reply && (
          <div className="space-y-4 rounded-xl border border-navy-600 bg-navy-800 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase text-teal-400">
                Grounded Answer ({mode} mode)
              </span>
              <span className="font-mono text-[11px] text-slate-300">
                confidence: {reply.confidence.level} ({reply.confidence.reason})
              </span>
            </div>
            <p className="text-sm leading-relaxed text-slate-100">{reply.answer}</p>

            {reply.sources.length > 0 && (
              <div className="border-t border-navy-700 pt-3">
                <div className="text-[11px] font-semibold uppercase text-slate-400">
                  Verified Sources
                </div>
                <ul className="mt-1.5 space-y-1 font-mono text-xs text-teal-300">
                  {reply.sources.map((s) => (
                    <li key={s.id}>
                      [{s.type}] {s.title}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(activeProjectId || projects[0]) && !proposedAction && (
              <button
                type="button"
                onClick={proposeFollowUpTask}
                className="rounded-md border border-teal-500/40 px-3 py-1.5 text-xs text-teal-400 hover:bg-teal-500/10"
              >
                + Propose Follow-Up Task
              </button>
            )}

            {proposedAction && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <ShieldAlert className="h-4 w-4" />
                  Approval Required: {proposedAction.action_type} ({proposedAction.status})
                </div>
                <p className="mt-1 font-mono text-xs text-slate-200">
                  {String(proposedAction.parameters.title ?? "")}
                </p>
                {proposedAction.status === "pending" && (
                  <button
                    type="button"
                    onClick={approveProposedAction}
                    className="mt-3 inline-flex items-center gap-1.5 rounded bg-teal-500 px-3 py-1.5 text-xs font-semibold text-navy-950 hover:bg-teal-400"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve & Create Task
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <aside className="rounded-xl border border-navy-600 bg-navy-800 p-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Recent Queries
        </h2>
        <div className="mt-3 space-y-2">
          {conversations.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setQuestion(c.title)}
              className="w-full rounded-md border border-navy-600/70 bg-navy-900/70 p-2.5 text-left hover:border-teal-500/50"
            >
              <div className="truncate text-xs text-slate-200">{c.title}</div>
              <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                {c.mode} · <RelativeTime iso={c.created_at} />
              </div>
            </button>
          ))}
          {conversations.length === 0 && (
            <p className="text-xs text-slate-500">No assistant queries yet.</p>
          )}
        </div>
      </aside>
    </div>
  );
}
