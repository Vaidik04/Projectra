"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)]+\))/g);
  return parts.map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          className="rounded border border-navy-600/80 bg-navy-950 px-1 py-0.5 font-mono text-[11px] text-teal-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
    if (linkMatch) {
      return (
        <a
          key={i}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-teal-400 underline decoration-teal-500/40 underline-offset-2 hover:text-teal-300"
        >
          {linkMatch[1]}
        </a>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function CodeBlock({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  }

  return (
    <div className="group relative my-2.5 overflow-hidden rounded-lg border border-navy-600/80 bg-navy-950">
      <button
        type="button"
        onClick={handleCopy}
        aria-label="Copy code"
        className="absolute right-2 top-2 inline-flex items-center gap-1 rounded border border-navy-600 bg-navy-800/90 px-2 py-0.5 font-mono text-[10px] text-slate-300 opacity-0 transition hover:text-white group-hover:opacity-100"
      >
        {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
        {copied ? "Copied" : "Copy"}
      </button>
      <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-slate-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownViewer({ content }: { content: string }) {
  const lines = content.split("\n");
  const blocks: React.ReactNode[] = [];
  let inCode = false;
  let codeLines: string[] = [];

  lines.forEach((line, idx) => {
    if (line.trim().startsWith("```")) {
      if (inCode) {
        blocks.push(<CodeBlock key={`code-${idx}`} code={codeLines.join("\n")} />);
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      return;
    }
    if (inCode) {
      codeLines.push(line);
      return;
    }
    if (line.startsWith("### ")) {
      blocks.push(
        <h4 key={idx} className="mt-3 text-xs font-semibold uppercase tracking-wide text-teal-400">
          {renderInline(line.slice(4))}
        </h4>,
      );
    } else if (line.startsWith("## ")) {
      blocks.push(
        <h3 key={idx} className="mt-3 text-sm font-semibold text-white">
          {renderInline(line.slice(3))}
        </h3>,
      );
    } else if (line.startsWith("# ")) {
      blocks.push(
        <h2 key={idx} className="mt-3 text-base font-semibold text-white">
          {renderInline(line.slice(2))}
        </h2>,
      );
    } else if (line.startsWith("> ")) {
      blocks.push(
        <blockquote
          key={idx}
          className="my-2 border-l-2 border-teal-500/50 pl-3 text-xs italic text-slate-400"
        >
          {renderInline(line.slice(2))}
        </blockquote>,
      );
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      blocks.push(
        <li key={idx} className="ml-4 list-disc text-xs leading-relaxed text-slate-300">
          {renderInline(line.slice(2))}
        </li>,
      );
    } else if (line.trim() === "") {
      blocks.push(<div key={idx} className="h-1.5" />);
    } else {
      blocks.push(
        <p key={idx} className="text-xs leading-relaxed text-slate-300">
          {renderInline(line)}
        </p>,
      );
    }
  });

  if (inCode && codeLines.length > 0) {
    blocks.push(<CodeBlock key="code-eof" code={codeLines.join("\n")} />);
  }

  return <div className="space-y-0.5">{blocks}</div>;
}
