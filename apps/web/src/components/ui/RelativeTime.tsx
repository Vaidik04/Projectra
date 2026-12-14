"use client";

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "never";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return iso;
  const diffSec = Math.round((Date.now() - ts) / 1000);
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

export function RelativeTime({ iso }: { iso: string | null | undefined }) {
  if (!iso) return <span className="text-slate-500">never</span>;
  return (
    <time dateTime={iso} title={iso} className="tabular-nums">
      {formatRelativeTime(iso)}
    </time>
  );
}
