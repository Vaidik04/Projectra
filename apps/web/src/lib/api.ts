"use client";

import { ProjectraClient } from "@projectra/sdk";

const TOKEN_KEY = "projectra_session_token";

/**
 * Resolve API base URL for both Vercel Services and standalone local dev:
 * - Server functions read the Vercel service binding (`process.env.API_URL`).
 * - Browser calls default to same-origin (`""`) so `/api/(.*)` routes via Vercel rewrites,
 *   unless `NEXT_PUBLIC_API_URL` is explicitly set (e.g., standalone local `localhost:8000`).
 */
export function getApiBaseUrl(): string {
  if (typeof window === "undefined") {
    return process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
  }
  return process.env.NEXT_PUBLIC_API_URL ?? "";
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return (
    window.sessionStorage.getItem(TOKEN_KEY) ??
    window.localStorage.getItem(TOKEN_KEY)
  );
}

export function setStoredToken(token: string | null, persist = true): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(TOKEN_KEY);
  if (token) {
    if (persist) {
      window.localStorage.setItem(TOKEN_KEY, token);
    } else {
      window.sessionStorage.setItem(TOKEN_KEY, token);
    }
  }
}

export const apiClient = new ProjectraClient(getApiBaseUrl(), () => getStoredToken());
export const API_BASE_URL = getApiBaseUrl();
