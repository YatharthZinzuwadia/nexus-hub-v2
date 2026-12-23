/** The shapes the automation engine stores (supabase/migrations/…_automation_engine.sql). */

import type { ProjectStatus, TaskPriority, TaskStatus } from "@/lib/types/database";

export type TriggerType = "manual" | "schedule" | "task_created" | "task_moved" | "project_created" | "file_uploaded" | "webhook";
export type Subject = "tasks" | "projects" | "files" | "none";
export type Every = "hour" | "day" | "weekday" | "week" | "month";

export interface TriggerConfig {
  every?: Every;
  /** "09:00", on the clock of `timezone` */
  at?: string;
  /** 0 (Sunday) to 6 for a week, 1 to 28 for a month */
  day?: number;
  /** The stage a task has to land in */
  to?: TaskStatus | "any";
}

export interface Condition {
  field: string;
  op: string;
  value?: string;
  /** Webhooks only: where in the payload to look, e.g. "issue.title" */
  path?: string;
}

export type AgentId = "triage" | "plan-week" | "project-audit" | "storage-report";

export type Action =
  | { type: "set_status"; value: TaskStatus }
  | { type: "set_priority"; value: TaskPriority }
  | { type: "add_tag" | "remove_tag"; value: string }
  | { type: "set_due"; days: string }
  | { type: "set_project_status"; value: ProjectStatus }
  | { type: "create_task"; title: string; priority: TaskPriority; days: string; tag: string }
  | { type: "notify"; message: string }
  | { type: "webhook"; url: string; message: string }
  | { type: "run_agent"; agent: AgentId };
export type ActionType = Action["type"];

/** What a person decides. The rest of an automation belongs to the engine. */
export interface AutomationDraft {
  name: string;
  trigger_type: TriggerType;
  trigger_config: TriggerConfig;
  timezone: string;
  subject: Subject;
  conditions: Condition[];
  actions: Action[];
  ask_first: boolean;
}

export interface Automation extends AutomationDraft {
  id: string;
  user_id: string;
  is_active: boolean;
  hook_token: string | null;
  last_run_at: string | null;
  next_run_at: string | null;
  run_count: number;
  fail_count: number;
  created_at: string;
  updated_at: string;
}

export type RunStatus = "running" | "waiting" | "done" | "failed" | "discarded" | "replaced" | "undone";
export type StepStatus = "pending" | "running" | "done" | "failed";
export type FindingLevel = "info" | "warn" | "risk";

export interface RunStep {
  label: string;
  detail?: string;
  status?: StepStatus;
}
export interface Finding {
  level: FindingLevel;
  text: string;
  href?: string;
}

export interface Change {
  id: string;
  run_id: string;
  seq: number;
  kind: "update_task" | "create_task" | "update_project" | "webhook";
  target_id: string | null;
  title: string;
  reason: string;
  /** Ticked to begin with */
  suggested: boolean;
  status: "proposed" | "applied" | "rejected" | "failed" | "undone";
  error: string | null;
}

export interface Run {
  id: string;
  automation_id: string | null;
  agent: AgentId | null;
  title: string;
  source: "manual" | "schedule" | "event" | "webhook";
  status: RunStatus;
  about: string | null;
  steps: RunStep[];
  findings: Finding[];
  metrics: { label: string; value: string }[];
  summary: string | null;
  error: string | null;
  started_at: string;
  finished_at: string | null;
  /** How many changes it holds */
  change_count: number;
}
export interface RunWithChanges extends Run {
  changes: Change[];
}

export interface Notification {
  id: string;
  run_id: string | null;
  kind: "message" | "approval" | "problem";
  title: string;
  body: string;
  href: string | null;
  read_at: string | null;
  created_at: string;
}
