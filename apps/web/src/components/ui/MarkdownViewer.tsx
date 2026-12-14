"use client";

export function MarkdownViewer({ content }: { content: string }) {
  const lines = content.split("\n");
  const blocks: React.ReactNode[] = [];
  let inCode = false;
  let codeLines: string[] = [];

  lines.forEach((line, idx) => {
    if (line.trim().startsWith("```")) {
      if (inCode) {
        blocks.push(
          <pre
            key={`code-${idx}`}
            className="my-2 overflow-x-auto rounded-md border border-navy-600 bg-navy-950 p-3 font-mono text-xs text-slate-200"
          >
            <code>{codeLines.join("\n")}</code>
          </pre>,
        );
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
          {line.slice(4)}
        </h4>,
      );
    } else if (line.startsWith("## ")) {
      blocks.push(
        <h3 key={idx} className="mt-3 text-sm font-semibold text-white">
          {line.slice(3)}
        </h3>,
      );
    } else if (line.startsWith("# ")) {
      blocks.push(
        <h2 key={idx} className="mt-3 text-base font-semibold text-white">
          {line.slice(2)}
        </h2>,
      );
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      blocks.push(
        <li key={idx} className="ml-4 list-disc text-xs leading-relaxed text-slate-300">
          {line.slice(2)}
        </li>,
      );
    } else if (line.trim() === "") {
      blocks.push(<div key={idx} className="h-1.5" />);
    } else {
      blocks.push(
        <p key={idx} className="text-xs leading-relaxed text-slate-300">
          {line}
        </p>,
      );
    }
  });

  return <div className="space-y-0.5">{blocks}</div>;
}
