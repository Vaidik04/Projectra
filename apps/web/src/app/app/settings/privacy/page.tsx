"use client";

import { FormEvent, useEffect, useState } from "react";
import { apiClient } from "@/lib/api";

interface DeviceDTO {
  id: string;
  device_name: string;
  ide_kind: string;
  client_version: string;
  revoked_at: string | null;
}

export default function PrivacySettingsPage() {
  const [devices, setDevices] = useState<DeviceDTO[]>([]);
  const [pairCode, setPairCode] = useState("");
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  async function refresh() {
    const res = await apiClient.request<DeviceDTO[]>("/devices");
    setDevices(res);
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
    await refresh();
  }

  async function runExport() {
    const res = await apiClient.request<{ id: string; status: string }>("/data-export", { method: "POST" });
    setExportStatus(`Export ${res.id} ${res.status}`);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">Privacy, Devices & Data Control</h1>
        <p className="text-xs text-slate-400">
          Approve or revoke VS Code companions, export your workspace, and manage retention.
        </p>
      </div>

      <form onSubmit={approveCode} className="flex max-w-md gap-2">
        <input
          value={pairCode}
          onChange={(e) => setPairCode(e.target.value)}
          placeholder="Enter VS Code pairing code..."
          className="flex-1 rounded border border-navy-600 bg-navy-800 px-3 py-2 font-mono text-xs text-white"
        />
        <button
          type="submit"
          className="rounded bg-teal-500 px-4 py-2 text-xs font-medium text-navy-950 hover:bg-teal-400"
        >
          Approve Device
        </button>
      </form>

      <div className="space-y-2">
        <h2 className="text-xs font-semibold uppercase text-teal-400">Paired Devices</h2>
        {devices.map((d) => (
          <div key={d.id} className="flex items-center justify-between rounded border border-navy-600 bg-navy-800 px-4 py-2.5">
            <div className="font-mono text-xs text-white">
              {d.device_name} ({d.ide_kind} {d.client_version})
            </div>
            {d.revoked_at ? (
              <span className="font-mono text-[11px] text-rose-400">revoked</span>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  await apiClient.request(`/devices/${d.id}`, { method: "DELETE" });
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

      <div className="rounded-lg border border-navy-600 bg-navy-800 p-4">
        <h2 className="text-xs font-semibold uppercase text-teal-400">Workspace Export</h2>
        <p className="mt-1 text-xs text-slate-400">
          Download all projects, tasks, notes, ADRs, achievements, and portfolio entries as JSON.
        </p>
        <button
          type="button"
          onClick={runExport}
          className="mt-3 rounded border border-teal-500/40 px-3 py-1.5 text-xs text-teal-400 hover:bg-teal-500/10"
        >
          Export Workspace Data
        </button>
        {exportStatus && <p className="mt-2 font-mono text-xs text-emerald-400">{exportStatus}</p>}
      </div>
    </div>
  );
}
