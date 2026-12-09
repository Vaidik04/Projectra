"use client";

import { FormEvent, useState } from "react";
import { apiClient } from "@/lib/api";

interface AssistantResponse {
  answer: string;
  confidence: { level: string; reason: string };
  sources: Array<{ type: string; id: string; title: string }>;
}

export default function AssistantPage() {
  const [question, setQuestion] = useState("");
  const [reply, setReply] = useState<AssistantResponse | null>(null);

  async function onAsk(e: FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    const res = await apiClient.request<AssistantResponse>("/assistant/query", {
      method: "POST",
      body: JSON.stringify({ question, include_sources: true }),
    });
    setReply(res);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-white">AI Intelligence</h1>
        <p className="text-xs text-slate-400">
          Source-grounded answers with calibrated confidence and approval-gated write actions.
        </p>
      </div>

      <form onSubmit={onAsk} className="flex gap-2">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about your decisions, architecture, or unfinished tasks..."
          className="flex-1 rounded border border-navy-600 bg-navy-800 px-3 py-2 text-sm text-white"
        />
        <button
          type="submit"
          className="rounded bg-teal-500 px-4 py-2 text-xs font-medium text-navy-950 hover:bg-teal-400"
        >
          Ask Assistant
        </button>
      </form>

      {reply && (
        <div className="space-y-3 rounded-lg border border-navy-600 bg-navy-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-teal-400">Grounded Answer</span>
            <span className="font-mono text-[11px] text-slate-300">
              confidence: {reply.confidence.level} ({reply.confidence.reason})
            </span>
          </div>
          <p className="text-sm text-slate-100">{reply.answer}</p>
          {reply.sources.length > 0 && (
            <div className="border-t border-navy-600 pt-3">
              <div className="text-[11px] font-semibold uppercase text-slate-400">Cited Sources</div>
              <ul className="mt-1.5 space-y-1 font-mono text-xs text-teal-300">
                {reply.sources.map((s) => (
                  <li key={s.id}>
                    [{s.type}] {s.title} ({s.id})
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
