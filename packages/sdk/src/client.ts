import type {
  ApiEnvelope,
  ApiErrorPayload,
  ProjectDTO,
  ResumeProjectDTO,
  TaskDTO,
} from "@projectra/contracts";

export class ProjectraApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export class ProjectraClient {
  private readonly baseUrl: string;
  private getToken: () => Promise<string | null> | string | null;

  constructor(baseUrl: string, getToken: () => Promise<string | null> | string | null) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.getToken = getToken;
  }

  async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await this.getToken();
    const headers = new Headers(init.headers);
    if (!headers.has("Content-Type") && init.body) {
      headers.set("Content-Type", "application/json");
    }
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    const res = await fetch(`${this.baseUrl}/api/v1${path}`, {
      ...init,
      headers,
    });

    const json = await res.json();
    if (!res.ok) {
      const err = json as ApiErrorPayload;
      throw new ProjectraApiError(
        err?.error?.code ?? "API_ERROR",
        err?.error?.message ?? `Request failed (${res.status})`,
        res.status,
      );
    }
    return (json as ApiEnvelope<T>).data;
  }

  listProjects() {
    return this.request<ProjectDTO[]>("/projects");
  }

  createProject(payload: {
    name: string;
    description?: string;
    category?: string;
    status?: string;
    priority?: string;
    technology_stack?: string[];
  }) {
    return this.request<ProjectDTO>("/projects", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  resumeProject(projectId: string) {
    return this.request<ResumeProjectDTO>(`/projects/${projectId}/resume`);
  }

  listTasks(projectId?: string) {
    const qs = projectId ? `?project_id=${encodeURIComponent(projectId)}` : "";
    return this.request<TaskDTO[]>(`/tasks${qs}`);
  }

  createTask(payload: {
    project_id: string;
    title: string;
    description?: string;
    task_type?: string;
    status?: string;
    priority?: string;
  }) {
    return this.request<TaskDTO>("/tasks", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  getMe() {
    return this.request<{
      id: string;
      email: string;
      display_name: string;
      role_persona: string;
      timezone: string;
      workspace_id: string;
    }>("/me");
  }

  search(query: string) {
    return this.request<
      Array<{ type: string; id: string; title: string; subtitle: string; href: string }>
    >(`/search?q=${encodeURIComponent(query)}`);
  }

  queryAssistant(payload: {
    question: string;
    project_id?: string | null;
    mode?: string;
    include_sources?: boolean;
  }) {
    return this.request<{
      conversation_id: string;
      answer: string;
      confidence: { level: string; reason: string };
      sources: Array<{ type: string; id: string; title: string }>;
    }>("/assistant/query", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  proposeAction(payload: {
    action_type: "create_task" | "create_note" | "create_achievement_draft";
    project_id?: string | null;
    parameters: Record<string, unknown>;
  }) {
    return this.request<{
      id: string;
      action_type: string;
      parameters: Record<string, unknown>;
      status: string;
      requires_approval: boolean;
    }>("/assistant/actions", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  approveAction(actionId: string) {
    return this.request<{ id: string; status: string; created_resource_id: string | null }>(
      `/assistant/actions/${actionId}/approve`,
      { method: "POST" },
    );
  }
}
