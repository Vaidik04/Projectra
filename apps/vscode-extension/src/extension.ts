import * as crypto from "node:crypto";
import * as os from "node:os";
import * as vscode from "vscode";
import { ProjectraClient } from "@projectra/sdk";
import type { ProjectDTO, ResumeProjectDTO, TaskDTO } from "@projectra/contracts";
import { AppendOnlyOutbox } from "./outbox";
import { ProjectraSidebarProvider } from "./sidebar";

const SECRET_TOKEN_KEY = "projectra.deviceAccessToken";
const STATE_PROJECT_KEY = "projectra.activeProject";
const STATE_SESSION_KEY = "projectra.activeSessionId";

function getLocalGitMetadata(): { branch: string; remoteUrl?: string } {
  if (!vscode.workspace.isTrusted) {
    return { branch: "restricted" };
  }
  try {
    const gitExt = vscode.extensions.getExtension("vscode.git")?.exports;
    const api = gitExt?.getAPI?.(1);
    const repo = api?.repositories?.[0];
    if (!repo) return { branch: "main" };
    return {
      branch: repo.state?.HEAD?.name ?? "main",
      remoteUrl: repo.state?.remotes?.[0]?.fetchUrl,
    };
  } catch {
    return { branch: "main" };
  }
}

export function activate(context: vscode.ExtensionContext): void {
  const config = vscode.workspace.getConfiguration("projectra");
  const apiUrl = config.get<string>("apiUrl") ?? "http://localhost:8000";

  const client = new ProjectraClient(apiUrl, async () => (await context.secrets.get(SECRET_TOKEN_KEY)) ?? null);
  const outbox = new AppendOnlyOutbox(context.globalStorageUri.fsPath);
  const sidebar = new ProjectraSidebarProvider();

  context.subscriptions.push(vscode.window.registerTreeDataProvider("projectra.workspaceView", sidebar));

  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusBar.command = "projectra.resumeProject";
  statusBar.show();
  context.subscriptions.push(statusBar);

  function updateStatusBar(activeProject: ProjectDTO | null, activeSessionId: string | null): void {
    if (!activeProject) {
      statusBar.text = "$(plug) Projectra: Select Project";
      statusBar.command = "projectra.selectProject";
      statusBar.tooltip = "Select an active Projectra project for this workspace";
      return;
    }
    statusBar.command = "projectra.resumeProject";
    statusBar.text = activeSessionId
      ? `$(pulse) ${activeProject.name} · Session Active`
      : `$(folder) ${activeProject.name}`;
    statusBar.tooltip = "Click to Resume Project context in Projectra";
  }

  async function refreshSidebar(): Promise<void> {
    const activeProject = context.workspaceState.get<ProjectDTO | null>(STATE_PROJECT_KEY) ?? null;
    const activeSessionId = context.workspaceState.get<string | null>(STATE_SESSION_KEY) ?? null;
    updateStatusBar(activeProject, activeSessionId);
    let tasks: TaskDTO[] = [];
    if (activeProject) {
      try {
        tasks = await client.listTasks(activeProject.id);
      } catch {
        tasks = [];
      }
    }
    sidebar.updateState({
      activeProject,
      activeSessionId,
      tasks,
      pendingOutboxCount: outbox.readPending().length,
    });
  }

  async function flushOutbox(): Promise<void> {
    const pending = outbox.readPending();
    if (pending.length === 0) return;

    const bySession = new Map<string, typeof pending>();
    for (const ev of pending) {
      const list = bySession.get(ev.session_id) ?? [];
      list.push(ev);
      bySession.set(ev.session_id, list);
    }

    const flushed = new Set<string>();
    for (const [sessionId, events] of bySession.entries()) {
      try {
        await client.request(`/sessions/${sessionId}/events`, {
          method: "POST",
          body: JSON.stringify({ events }),
        });
        for (const ev of events) flushed.add(ev.client_event_id);
      } catch {
        // Retain in outbox for retry when connectivity returns.
      }
    }
    if (flushed.size > 0) {
      outbox.markFlushed(flushed);
    }
    await refreshSidebar();
  }

  context.subscriptions.push(
    vscode.commands.registerCommand("projectra.connectAccount", async () => {
      const init = await client.request<{ code: string; expires_at: string }>("/devices/pair/init", {
        method: "POST",
        body: JSON.stringify({ device_name: os.hostname(), ide_kind: "vscode" }),
      });

      const action = await vscode.window.showInformationMessage(
        `Approve pairing code ${init.code} in Projectra Settings -> Privacy & Devices, then click Complete.`,
        "Complete Pairing",
      );
      if (action !== "Complete Pairing") return;

      const exchanged = await client.request<{ access_token: string }>("/devices/pair/exchange", {
        method: "POST",
        body: JSON.stringify({ code: init.code, client_version: "1.0.0" }),
      });
      await context.secrets.store(SECRET_TOKEN_KEY, exchanged.access_token);
      vscode.window.showInformationMessage("Projectra device paired securely.");
      await refreshSidebar();
    }),

    vscode.commands.registerCommand("projectra.selectProject", async () => {
      const projects = await client.listProjects();
      const pick = await vscode.window.showQuickPick(
        projects.map((p) => ({ label: p.name, description: p.status, project: p })),
        { placeHolder: "Select active Projectra project" },
      );
      if (!pick) return;
      await context.workspaceState.update(STATE_PROJECT_KEY, pick.project);
      await refreshSidebar();
    }),

    vscode.commands.registerCommand("projectra.startSession", async () => {
      if (!vscode.workspace.isTrusted) {
        vscode.window.showWarningMessage("Workspace is in Restricted Mode; git inspection is disabled.");
      }
      const proj = context.workspaceState.get<ProjectDTO>(STATE_PROJECT_KEY);
      if (!proj) {
        vscode.window.showWarningMessage("Select a project first.");
        return;
      }
      const gitMeta = getLocalGitMetadata();
      const sess = await client.request<{ id: string }>("/sessions", {
        method: "POST",
        body: JSON.stringify({ project_id: proj.id, branch_name: gitMeta.branch }),
      });
      await context.workspaceState.update(STATE_SESSION_KEY, sess.id);
      outbox.enqueue({
        client_event_id: crypto.randomUUID(),
        session_id: sess.id,
        event_type: "ide.session_started",
        metadata_json: {
          workspace_trusted: vscode.workspace.isTrusted,
          branch: gitMeta.branch,
          remote_url: gitMeta.remoteUrl ?? null,
        },
        occurred_at: new Date().toISOString(),
      });
      await flushOutbox();
    }),

    vscode.commands.registerCommand("projectra.endSession", async () => {
      const sessId = context.workspaceState.get<string>(STATE_SESSION_KEY);
      if (!sessId) return;
      const summary = await vscode.window.showInputBox({
        prompt: "Optional short session summary (or leave blank)",
      });
      await client.request(`/sessions/${sessId}/end`, {
        method: "POST",
        body: JSON.stringify({ summary_text: summary ?? "", approve_summary: Boolean(summary) }),
      });
      await context.workspaceState.update(STATE_SESSION_KEY, null);
      await flushOutbox();
    }),

    vscode.commands.registerCommand("projectra.resumeProject", async () => {
      const proj = context.workspaceState.get<ProjectDTO>(STATE_PROJECT_KEY);
      if (!proj) {
        vscode.window.showWarningMessage("Select a project first.");
        return;
      }
      const resume: ResumeProjectDTO = await client.resumeProject(proj.id);
      const panel = vscode.window.createWebviewPanel(
        "projectraResume",
        `Resume: ${proj.name}`,
        vscode.ViewColumn.Beside,
        {},
      );
      panel.webview.html = renderResumeHtml(proj.name, resume);
    }),

    vscode.commands.registerCommand("projectra.quickNote", async () => {
      const proj = context.workspaceState.get<ProjectDTO>(STATE_PROJECT_KEY);
      const title = await vscode.window.showInputBox({ prompt: "Quick note title" });
      if (!title) return;
      const body = await vscode.window.showInputBox({ prompt: "Note content (Markdown)" });
      await client.request("/notes", {
        method: "POST",
        body: JSON.stringify({ project_id: proj?.id ?? null, title, content_md: body ?? "" }),
      });
      vscode.window.showInformationMessage("Saved note to Projectra.");
    }),

    vscode.commands.registerCommand("projectra.createTask", async () => {
      const proj = context.workspaceState.get<ProjectDTO>(STATE_PROJECT_KEY);
      if (!proj) {
        vscode.window.showWarningMessage("Select a project first.");
        return;
      }
      const title = await vscode.window.showInputBox({ prompt: "Task title" });
      if (!title) return;
      await client.createTask({ project_id: proj.id, title, status: "my_day" });
      await refreshSidebar();
    }),

    vscode.commands.registerCommand("projectra.searchMemory", async () => {
      const query = await vscode.window.showInputBox({ prompt: "Search Projectra memory" });
      if (!query) return;
      const res = await client.request<{ results: Array<{ title: string; excerpt: string }> }>("/memory/search", {
        method: "POST",
        body: JSON.stringify({ query }),
      });
      await vscode.window.showQuickPick(
        res.results.map((r) => ({ label: r.title, description: r.excerpt })),
        { placeHolder: `Results for "${query}"` },
      );
    }),

    vscode.commands.registerCommand("projectra.viewTasks", async () => {
      await refreshSidebar();
      await vscode.commands.executeCommand("projectra.workspaceView.focus");
    }),

    vscode.commands.registerCommand("projectra.syncNow", async () => {
      await flushOutbox();
      vscode.window.showInformationMessage("Projectra outbox synchronized.");
    }),
  );

  const syncTimer = setInterval(() => {
    void flushOutbox();
  }, 60_000);
  context.subscriptions.push({ dispose: () => clearInterval(syncTimer) });

  // Attempt best-effort auto-match against Projectra projects via local git remote when trusted.
  if (!context.workspaceState.get<ProjectDTO>(STATE_PROJECT_KEY) && vscode.workspace.isTrusted) {
    const gitMeta = getLocalGitMetadata();
    if (gitMeta.remoteUrl) {
      void client
        .listProjects()
        .then(async (projects) => {
          const remoteLower = gitMeta.remoteUrl!.toLowerCase();
          const matched = projects.find((p) => remoteLower.includes(p.slug.toLowerCase()));
          if (matched) {
            await context.workspaceState.update(STATE_PROJECT_KEY, matched);
            await refreshSidebar();
          }
        })
        .catch(() => {});
    }
  }

  void refreshSidebar();
}

function renderResumeHtml(projectName: string, resume: ResumeProjectDTO): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const badgeColor =
    resume.what_you_were_doing.verification_status === "verified" ? "#34D399" : "#FBBF24";
  return `<!DOCTYPE html>
<html lang="en">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background:#080D1A; color:#E2E8F0; padding:20px; line-height:1.5;">
  <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #1E2C4A; padding-bottom:12px;">
    <h2 style="margin:0; color:#2DD4BF;">Resume ${esc(projectName)}</h2>
    <span style="font-family:monospace; font-size:12px; color:#94A3B8;">Freshness: ${esc(resume.freshness_status)}</span>
  </div>
  <div style="margin-top:16px; padding:14px; background:#0E1629; border:1px solid #1E2C4A; border-radius:8px;">
    <div style="font-size:11px; font-family:monospace; text-transform:uppercase; color:${badgeColor};">
      What you were doing · ${esc(resume.what_you_were_doing.verification_status)}
    </div>
    <p style="margin:8px 0 0 0; font-size:14px;">${esc(resume.what_you_were_doing.summary)}</p>
  </div>
  ${
    resume.warnings.length > 0
      ? `<div style="margin-top:12px; padding:10px 14px; background:rgba(245,158,11,0.12); border:1px solid rgba(245,158,11,0.4); border-radius:6px; font-size:12px; color:#FDE68A;">${resume.warnings.map(esc).join(" ")}</div>`
      : ""
  }
  <h3 style="margin-top:18px; font-size:12px; text-transform:uppercase; color:#2DD4BF;">Open Tasks (${resume.open_tasks.length})</h3>
  <ul>${resume.open_tasks.map((t) => `<li>${esc(t.title)} <span style="color:#94A3B8;">[${esc(t.priority)}]</span></li>`).join("")}</ul>
  <h3 style="margin-top:16px; font-size:12px; text-transform:uppercase; color:#2DD4BF;">Key Decisions (${resume.key_decisions.length})</h3>
  <ul>${resume.key_decisions.map((d) => `<li><strong>${esc(d.title)}</strong>: ${esc(d.decision)}</li>`).join("")}</ul>
</body>
</html>`;
}

export function deactivate(): void {}
