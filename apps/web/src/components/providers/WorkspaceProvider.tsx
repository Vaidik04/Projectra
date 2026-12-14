"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ProjectDTO } from "@projectra/contracts";
import { apiClient, getStoredToken, setStoredToken } from "@/lib/api";

export interface ToastItem {
  id: string;
  tone: "success" | "error" | "info";
  message: string;
}

export interface MeDTO {
  id: string;
  email: string;
  display_name: string;
  role_persona: string;
  timezone: string;
  workspace_id: string;
}

interface WorkspaceContextValue {
  me: MeDTO | null;
  projects: ProjectDTO[];
  activeProjectId: string;
  setActiveProjectId: (id: string) => void;
  refreshWorkspace: () => Promise<void>;
  pushToast: (message: string, tone?: ToastItem["tone"]) => void;
  signOut: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<MeDTO | null>(null);
  const [projects, setProjects] = useState<ProjectDTO[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>("");
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((message: string, tone: ToastItem["tone"] = "info") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const refreshWorkspace = useCallback(async () => {
    const token = getStoredToken();
    if (!token) return;
    try {
      const [user, list] = await Promise.all([apiClient.getMe(), apiClient.listProjects()]);
      setMe(user);
      setProjects(list);
    } catch {
      // Token expired or invalid; clear and let user sign in cleanly.
      setStoredToken(null);
      setMe(null);
    }
  }, []);

  useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace]);

  const signOut = useCallback(() => {
    setStoredToken(null);
    setMe(null);
    setProjects([]);
    router.push("/login");
  }, [router]);

  return (
    <WorkspaceContext.Provider
      value={{
        me,
        projects,
        activeProjectId,
        setActiveProjectId,
        refreshWorkspace,
        pushToast,
        signOut,
      }}
    >
      {children}
      {/* Toast Container */}
      <div className="pointer-events-none fixed bottom-10 right-5 z-50 flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-md border px-3.5 py-2 text-xs shadow-xl backdrop-blur ${
              t.tone === "success"
                ? "border-emerald-500/40 bg-navy-800/95 text-emerald-300"
                : t.tone === "error"
                  ? "border-rose-500/40 bg-navy-800/95 text-rose-300"
                  : "border-teal-500/40 bg-navy-800/95 text-slate-200"
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider.");
  }
  return ctx;
}
