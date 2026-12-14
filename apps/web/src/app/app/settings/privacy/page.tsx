"use client";

import { FormEvent, useEffect, useState } from "react";
import { Download, ShieldAlert } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { RelativeTime } from "@/components/ui/RelativeTime";
import { apiClient } from "@/lib/api";

interface DeviceDTO {
  id: string;
  device_name: string;
  ide_kind: string;
  client_version: string;
  last_seen_at: string | null;
  revoked_at: string | null;
}

interface PrivacyPrefs {
  local_collection_enabled: boolean;
  semantic_indexing_enabled: boolean;
  ai_data_usage_enabled: boolean;
}

export default function PrivacySettingsPage() {
  const { pushToast, signOut } = useWorkspace();
  const [devices, setDevices] = useState<DeviceDTO[]>([]);
  const [pairCode, setPairCode] = useState("");
  const [prefs, setPrefs] = useState<PrivacyPrefs>({
    local_collection_enabled: true,
    semantic_indexing_enabled: true,
    ai_data_usage_enabled: true,
  });
  const [deleteConfirm, setDeleteConfirm] = useState("");

  async function refresh() {
    const [devs, prefRes] = await Promise.all([
      apiClient.request<DeviceDTO[]>("/devices"),
      apiClient.request<{ privacy_json: PrivacyPrefs }>("/workspace/preferences"),
    ]);
    setDevices(devs);
    if (prefRes?.privacy_json) setPrefs(prefRes.privacy_json);
  }

  useEffect(() => {
    refresh().catch(() => {});
  }, []);

  async function approveCode(e: FormEvent) {
    e.preventDefault();
    if (!pairCode.trim()) return;
    await apiClient.request("/devices/pair/approve", {
      method: "POST",
      body: JSON.stringify({ code: pairCode }),
    });
    setPairCode("");
    pushToast("VS Code device pairing approved", "success");
    await refresh();
  }

  async function togglePref(key: keyof PrivacyPrefs) {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    await apiClient.request("/workspace/preferences", {
      method: "PATCH",
      body: JSON.stringify({ privacy_json: next }),
    });
    pushToast("Privacy preference updated", "success");
  }

  async function downloadExport() {
    const res = await apiClient.request<{ id: string; payload: Record<string, unknown> }>(
      "/data-export",
      { method: "POST" },
    );
    const blob = new Blob([JSON.stringify(res.payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `projectra-export-${res.id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast("Workspace export downloaded", "success");
  }

  async function deleteAccount(e: FormEvent) {
    e.preventDefault();
    if (deleteConfirm !== "DELETE") return;
    await apiClient.request("/account/deletion-request", { method: "POST" });
    pushToast("Account and workspace deleted", "info");
    signOut();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">Privacy, Devices & Data Control</h1>
        <p className="text-xs text-slate-400">
          Control what Projectra collects, manage VS Code devices, and export or delete your data.
        </p>
      </div>

      {/* Privacy Toggles */}
      <section className="space-y-3 rounded-xl border border-navy-600/80 bg-navy-800 p-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-teal-400">
          Collection & AI Controls
        </h2>
        {(
          [
            ["local_collection_enabled", "Allow VS Code session metadata collection"],
            ["semantic_indexing_enabled", "Index cloud-visible notes & ADRs for semantic search"],
            ["ai_data_usage_enabled", "Allow workspace context synthesis in AI Assistant"],
          ] as Array<[keyof PrivacyPrefs, string]>
        ).map(([key, label]) => (
          <label key={key} className="flex cursor-pointer items-center justify-between rounded-md bg-navy-900/70 px-3.5 py-2.5 text-xs text-slate-200">
            <span>{label}</span>
            <input
              type="checkbox"
              checked={Boolean(prefs[key])}
              onChange={() => togglePref(key)}
              className="h-4 w-4 accent-teal-500"
            />
          </label>
        ))}
      </section>

      {/* Device Pairing */}
      <section className="space-y-3 rounded-xl border border-navy-600/80 bg-navy-800 p-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-teal-400">
          Paired VS Code Devices
        </h2>
        <form onSubmit={approveCode} className="flex max-w-md gap-2">
          <input
            value={pairCode}
            onChange={(e) => setPairCode(e.target.value)}
            placeholder="Enter VS Code pairing code..."
            className="flex-1 rounded-md border border-navy-600 bg-navy-900 px-3 py-2 font-mono text-xs text-white"
          />
          <button
            type="submit"
            className="rounded-md bg-teal-500 px-4 py-2 text-xs font-medium text-navy-950 hover:bg-teal-400"
          >
            Approve
          </button>
        </form>
        <div className="space-y-2">
          {devices.map((d) => (
            <div key={d.id} className="flex items-center justify-between rounded-md border border-navy-600/70 bg-navy-900 px-4 py-2.5">
              <div className="font-mono text-xs text-white">
                {d.device_name} ({d.ide_kind} {d.client_version}) · seen{" "}
                <RelativeTime iso={d.last_seen_at} />
              </div>
              {d.revoked_at ? (
                <span className="font-mono text-[11px] text-rose-400">revoked</span>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await apiClient.request(`/devices/${d.id}`, { method: "DELETE" });
                    pushToast("Device credential revoked", "info");
                    await refresh();
                  }}
                  className="text-xs text-rose-400 hover:underline"
                >
                  Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Workspace Export */}
      <section className="rounded-xl border border-navy-600/80 bg-navy-800 p-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-teal-400">
          Workspace Export
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Download all projects, tasks, notes, ADRs, achievements, and portfolio entries as JSON.
        </p>
        <button
          type="button"
          onClick={downloadExport}
          className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-teal-500/40 px-3.5 py-1.5 text-xs text-teal-400 hover:bg-teal-500/10"
        >
          <Download className="h-3.5 w-3.5" />
          Download JSON Export
        </button>
      </section>

      {/* Danger Zone */}
      <section className="rounded-xl border border-rose-500/35 bg-rose-500/5 p-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-400">
          <ShieldAlert className="h-4 w-4" />
          Delete Account & Workspace
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Permanently cascade-deletes your workspace, projects, notes, and credentials. Type{" "}
          <code className="font-mono text-rose-300">DELETE</code> to confirm.
        </p>
        <form onSubmit={deleteAccount} className="mt-3 flex max-w-sm gap-2">
          <input
            value={deleteConfirm}
            onChange={(e) => setDeleteConfirm(e.target.value)}
            placeholder="Type DELETE"
            className="flex-1 rounded-md border border-rose-500/40 bg-navy-900 px-3 py-1.5 font-mono text-xs text-white"
          />
          <button
            type="submit"
            disabled={deleteConfirm !== "DELETE"}
            className="rounded-md bg-rose-600 px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-40"
          >
            Delete Forever
          </button>
        </form>
      </section>
    </div>
  );
}
