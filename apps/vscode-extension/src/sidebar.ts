import * as vscode from "vscode";
import type { ProjectDTO, TaskDTO } from "@projectra/contracts";

export class WorkspaceTreeItem extends vscode.TreeItem {
  constructor(label: string, description?: string, command?: vscode.Command) {
    super(label, vscode.TreeItemCollapsibleState.None);
    this.description = description;
    this.command = command;
  }
}

export class ProjectraSidebarProvider implements vscode.TreeDataProvider<WorkspaceTreeItem> {
  private readonly _onDidChange = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChange.event;

  private activeProject: ProjectDTO | null = null;
  private tasks: TaskDTO[] = [];
  private activeSessionId: string | null = null;
  private pendingOutboxCount = 0;

  updateState(params: {
    activeProject?: ProjectDTO | null;
    tasks?: TaskDTO[];
    activeSessionId?: string | null;
    pendingOutboxCount?: number;
  }): void {
    if (params.activeProject !== undefined) this.activeProject = params.activeProject;
    if (params.tasks !== undefined) this.tasks = params.tasks;
    if (params.activeSessionId !== undefined) this.activeSessionId = params.activeSessionId;
    if (params.pendingOutboxCount !== undefined) this.pendingOutboxCount = params.pendingOutboxCount;
    this._onDidChange.fire();
  }

  getTreeItem(element: WorkspaceTreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(): WorkspaceTreeItem[] {
    const items: WorkspaceTreeItem[] = [
      new WorkspaceTreeItem(
        this.activeProject ? `Project: ${this.activeProject.name}` : "Select Active Project",
        this.activeProject?.status ?? "unlinked",
        { command: "projectra.selectProject", title: "Select Project" },
      ),
      new WorkspaceTreeItem(
        this.activeSessionId ? "Session Active" : "Start Development Session",
        this.activeSessionId ? this.activeSessionId.slice(0, 8) : "idle",
        {
          command: this.activeSessionId ? "projectra.endSession" : "projectra.startSession",
          title: "Toggle Session",
        },
      ),
      new WorkspaceTreeItem("Resume Project", "Reconstruct last verified state", {
        command: "projectra.resumeProject",
        title: "Resume Project",
      }),
      new WorkspaceTreeItem("Quick Note", "Capture note without leaving IDE", {
        command: "projectra.quickNote",
        title: "Quick Note",
      }),
      new WorkspaceTreeItem("Sync Outbox", `${this.pendingOutboxCount} pending`, {
        command: "projectra.syncNow",
        title: "Sync Now",
      }),
    ];

    for (const t of this.tasks.slice(0, 6)) {
      items.push(new WorkspaceTreeItem(`Task: ${t.title}`, t.status));
    }
    return items;
  }
}
