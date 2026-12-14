export type { components, paths } from "./generated";

export type ProjectStatus =
  | "idea"
  | "planning"
  | "building"
  | "testing"
  | "launch"
  | "maintenance"
  | "archived";

export type VerificationStatus = "verified" | "inferred" | "needs_review" | "disputed";

export interface ApiEnvelope<T> {
  data: T;
  meta: {
    request_id: string;
    next_cursor: string | null;
  };
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details: Record<string, unknown>;
    request_id: string;
  };
}

export interface ProjectDTO {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  status: ProjectStatus;
  priority: string;
  start_date: string | null;
  target_date: string | null;
  technology_stack: string[];
  ai_instructions: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface TaskDTO {
  id: string;
  project_id: string;
  milestone_id: string | null;
  parent_task_id: string | null;
  title: string;
  description: string;
  task_type: string;
  status: string;
  priority: string;
  due_at: string | null;
  estimated_minutes: number | null;
  completion_evidence: string | null;
  completed_at: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface ResumeProjectDTO {
  project_id: string;
  generated_at: string;
  last_verified_activity: string | null;
  freshness_status: string;
  what_you_were_doing: {
    summary: string;
    verification_status: VerificationStatus;
    evidence: Array<{ type: string; id: string; occurred_at?: string; url?: string }>;
  };
  changes_since_last_session: Array<{ type: string; title: string; state: string; url?: string }>;
  open_tasks: Array<{ id: string; title: string; priority: string; status: string }>;
  key_decisions: Array<{ id: string; title: string; decision: string; decided_at: string }>;
  suggested_next_actions: Array<{
    title: string;
    verification_status: VerificationStatus;
    evidence: Array<{ type: string; id: string; url?: string }>;
  }>;
  warnings: string[];
}
