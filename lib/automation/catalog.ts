/**
 * THE CATALOG: every trigger, check and step an automation can have, with the
 * words for it. The editor builds its menus from these lists and describe()
 * turns a finished automation back into a sentence. The database checks the
 * same rules again on save (automation.check_automation), so a new entry
 * here needs one there.
 */

import {
  AlarmClock,
  ArrowRightLeft,
  Bell,
  Bot,
  CalendarClock,
  FilePlus,
  Flag,
  FolderKanban,
  FolderPlus,
  Hand,
  ListPlus,
  Send,
  SquarePlus,
  Tag,
  Tags,
  Webhook,
  type LucideIcon,
} from "lucide-react";
import type { Project, TaskPriority, TaskStatus } from "@/lib/types/database";
import { getAgent } from "./agents";
import type { Action, ActionType, AutomationDraft, Condition, Every, Subject, TriggerType } from "./types";

/* -------------------------------------------------------------------------- */
/* Shared option lists                                                        */
/* -------------------------------------------------------------------------- */

export interface Option {
  value: string;
  label: string;
}

export const STAGES: { value: TaskStatus; label: string }[] = [
  { value: "todo", label: "To do" },
  { value: "in-progress", label: "In progress" },
  { value: "review", label: "Review" },
  { value: "done", label: "Done" },
];
export const PRIORITIES: { value: TaskPriority; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];
export const PROJECT_STATUSES: Option[] = [
  { value: "active", label: "Live" },
  { value: "wip", label: "In progress" },
  { value: "archived", label: "Archived" },
];
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const EVERY: { value: Every; label: string }[] = [
  { value: "weekday", label: "Every weekday" },
  { value: "day", label: "Every day" },
  { value: "week", label: "Every week" },
  { value: "month", label: "Every month" },
  { value: "hour", label: "Every hour" },
];
const MISSING: Option[] = [
  { value: "repo", label: "a repository link" },
  { value: "demo", label: "a live demo" },
  { value: "description", label: "a real description" },
  { value: "tags", label: "tags" },
];
const FILE_KINDS: Option[] = [
  { value: "image/", label: "an image" },
  { value: "video/", label: "a video" },
  { value: "audio/", label: "audio" },
  { value: "application/pdf", label: "a PDF" },
  { value: "text/", label: "text" },
];

const labelOf = (options: readonly Option[], value: string | undefined) => options.find((o) => o.value === value)?.label ?? value ?? "";

/* -------------------------------------------------------------------------- */
/* WHEN                                                                       */
/* -------------------------------------------------------------------------- */

export interface TriggerInfo {
  type: TriggerType;
  label: string;
  icon: LucideIcon;
  /** What it looks at. Null: the person chooses. */
  subject: Subject | null;
}

export const TRIGGERS: TriggerInfo[] = [
  { type: "schedule", label: "On a schedule", icon: AlarmClock, subject: null },
  { type: "task_created", label: "A task is added", icon: SquarePlus, subject: "tasks" },
  { type: "task_moved", label: "A task changes stage", icon: ArrowRightLeft, subject: "tasks" },
  { type: "project_created", label: "A project is added", icon: FolderPlus, subject: "projects" },
  { type: "file_uploaded", label: "A file is uploaded", icon: FilePlus, subject: "files" },
  { type: "webhook", label: "A webhook arrives", icon: Webhook, subject: "none" },
  { type: "manual", label: "Only when I press Run", icon: Hand, subject: null },
];
export const triggerInfo = (type: TriggerType) => TRIGGERS.find((t) => t.type === type) ?? TRIGGERS[0];

/* -------------------------------------------------------------------------- */
/* IF                                                                         */
/* -------------------------------------------------------------------------- */

/** How the value of a check or a step is entered. */
export type Input = "none" | "days" | "mb" | "word" | "text" | "project" | "payload" | readonly Option[];

export interface CheckInfo {
  /** field + op, unique */
  id: string;
  field: string;
  op: string;
  /** Reads after "the task…" */
  label: string;
  input: Input;
  initial: string;
  /** For the sentence. v is the value in words. */
  say: (v: string) => string;
}

const check = (field: string, op: string, label: string, input: Input, initial: string, say: (v: string) => string): CheckInfo => ({ id: `${field}:${op}`, field, op, label, input, initial, say });
const idle = check("idle", "over", "hasn't changed for", "days", "7", (v) => `hasn't changed for ${v} days`);
const titled = check("title", "contains", "has a name containing", "text", "", (v) => `has “${v}” in its name`);

export const CHECKS: Record<Subject, CheckInfo[]> = {
  tasks: [
    check("due", "overdue", "is late", "none", "", () => "is late"),
    check("due", "within", "is due within", "days", "1", (v) => (v === "0" ? "is due today" : `is due within ${v} ${v === "1" ? "day" : "days"}`)),
    check("due", "none", "has no due date", "none", "", () => "has no due date"),
    check("status", "is", "is in stage", STAGES, "in-progress", (v) => `is in ${v}`),
    check("status", "is_not", "is not in stage", STAGES, "done", (v) => (v === "Done" ? "isn't done" : `isn't in ${v}`)),
    check("priority", "at_least", "has at least priority", PRIORITIES, "high", (v) => `is ${v.toLowerCase()} priority or above`),
    check("priority", "is", "has priority", PRIORITIES, "medium", (v) => `is ${v.toLowerCase()} priority`),
    check("tag", "has", "has the tag", "word", "", (v) => `is tagged #${v}`),
    check("tag", "has_not", "doesn't have the tag", "word", "", (v) => `isn't tagged #${v}`),
    check("project", "is", "belongs to", "project", "", (v) => `belongs to ${v}`),
    titled,
    idle,
  ],
  projects: [
    check("status", "is", "has status", PROJECT_STATUSES, "wip", (v) => `is ${v.toLowerCase()}`),
    check("status", "is_not", "doesn't have status", PROJECT_STATUSES, "archived", (v) => `isn't ${v.toLowerCase()}`),
    check("missing", "is", "is missing", MISSING, "repo", (v) => `is missing ${v}`),
    check("tag", "has", "has the tag", "word", "", (v) => `is tagged #${v}`),
    titled,
    idle,
  ],
  files: [
    check("size", "over", "is bigger than", "mb", "10", (v) => `is bigger than ${v} MB`),
    check("kind", "is", "is", FILE_KINDS, "image/", (v) => `is ${v}`),
    titled,
  ],
  none: [
    check("payload", "is", "has a field equal to", "payload", "", (v) => v),
    check("payload", "is_not", "has a field other than", "payload", "", (v) => v),
    check("payload", "contains", "has a field containing", "payload", "", (v) => v),
  ],
};

export const checkInfo = (subject: Subject, c: Condition) => CHECKS[subject].find((i) => i.field === c.field && i.op === c.op);
export const newCheck = (info: CheckInfo): Condition => ({ field: info.field, op: info.op, value: info.initial, ...(info.field === "payload" && { path: "action" }) });

/* -------------------------------------------------------------------------- */
/* THEN                                                                       */
/* -------------------------------------------------------------------------- */

export interface StepInfo {
  type: ActionType;
  label: string;
  icon: LucideIcon;
  /** Which subjects it can follow. Absent: all of them. */
  only?: Subject[];
  initial: Action;
}

export const STEPS: StepInfo[] = [
  { type: "set_priority", label: "Set its priority", icon: Flag, only: ["tasks"], initial: { type: "set_priority", value: "urgent" } },
  { type: "set_status", label: "Move it to a stage", icon: ArrowRightLeft, only: ["tasks"], initial: { type: "set_status", value: "in-progress" } },
  { type: "add_tag", label: "Add a tag", icon: Tag, only: ["tasks"], initial: { type: "add_tag", value: "" } },
  { type: "remove_tag", label: "Remove a tag", icon: Tags, only: ["tasks"], initial: { type: "remove_tag", value: "" } },
  { type: "set_due", label: "Give it a due date", icon: CalendarClock, only: ["tasks"], initial: { type: "set_due", days: "3" } },
  { type: "set_project_status", label: "Change its status", icon: FolderKanban, only: ["projects"], initial: { type: "set_project_status", value: "archived" } },
  { type: "create_task", label: "Add a task", icon: ListPlus, initial: { type: "create_task", title: "", priority: "medium", days: "", tag: "" } },
  { type: "notify", label: "Send me a message", icon: Bell, initial: { type: "notify", message: "" } },
  { type: "webhook", label: "Call a webhook", icon: Send, initial: { type: "webhook", url: "", message: "" } },
  { type: "run_agent", label: "Run an agent", icon: Bot, only: ["none"], initial: { type: "run_agent", agent: "triage" } },
];
export const stepInfo = (type: ActionType) => STEPS.find((s) => s.type === type) ?? STEPS[0];
export const stepsFor = (subject: Subject) => STEPS.filter((s) => !s.only || s.only.includes(subject));

/** What {{…}} can stand for, so nobody has to guess. */
export function placeholders(draft: Pick<AutomationDraft, "trigger_type" | "subject">, once: boolean): string[] {
  if (draft.trigger_type === "webhook") return ["payload.action", "date"];
  if (draft.subject === "none") return ["date"];
  const oneRecord = triggerInfo(draft.trigger_type).subject !== null;
  // A message goes out once per run, so on a list it talks about the list
  return once && !oneRecord ? ["count", "list", "date"] : draft.subject === "tasks" ? ["title", "priority", "due", "date"] : ["title", "date"];
}

/* -------------------------------------------------------------------------- */
/* In words                                                                   */
/* -------------------------------------------------------------------------- */

const SUBJECT_WORD: Record<Subject, string> = { tasks: "task", projects: "project", files: "file", none: "" };

const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

/** "09:00" the way this reader writes the time: 9:00 AM or 09:00. */
function clock(at: string): string {
  const [h, m] = at.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** "Every weekday at 9:00 AM" */
export function whenWords(a: Pick<AutomationDraft, "trigger_type" | "trigger_config">): string {
  const c = a.trigger_config;
  switch (a.trigger_type) {
    case "schedule": {
      const at = `at ${clock(c.at ?? "09:00")}`;
      if (c.every === "hour") return "Every hour";
      if (c.every === "week") return `Every ${WEEKDAYS[c.day ?? 1]} ${at}`;
      if (c.every === "month") return `On the ${ordinal(c.day ?? 1)} of every month ${at}`;
      return `Every ${c.every === "weekday" ? "weekday" : "day"} ${at}`;
    }
    case "task_created":
      return "When a task is added";
    case "task_moved":
      return c.to && c.to !== "any" ? `When a task moves to ${labelOf(STAGES, c.to)}` : "When a task changes stage";
    case "project_created":
      return "When a project is added";
    case "file_uploaded":
      return "When a file is uploaded";
    case "webhook":
      return "When a webhook arrives";
    case "manual":
      return "When you press Run";
  }
}

function checkWords(subject: Subject, c: Condition, projects: Project[]): string {
  const info = checkInfo(subject, c);
  if (!info) return "";
  if (info.input === "payload") return `${c.path || "a field"} ${c.op === "is" ? "is" : c.op === "is_not" ? "isn't" : "contains"} “${c.value ?? ""}”`;
  if (info.input === "project") return info.say(projects.find((p) => p.id === c.value)?.title ?? "a project");
  return info.say(typeof info.input === "object" ? labelOf(info.input, c.value) : c.value || "…");
}

/** Placeholders read as what they stand for: {{payload.issue.title}} is "issue title". */
const plainWords = (text: string) => text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, path: string) => `[${path.replace(/^payload\./, "").replace(/[._]/g, " ")}]`);

function stepWords(a: Action): string {
  switch (a.type) {
    case "set_status":
      return `move it to ${labelOf(STAGES, a.value)}`;
    case "set_priority":
      return `make it ${a.value} priority`;
    case "add_tag":
      return `tag it #${a.value || "…"}`;
    case "remove_tag":
      return `take off #${a.value || "…"}`;
    case "set_due":
      return a.days === "0" ? "make it due that day" : `make it due ${a.days || "…"} ${a.days === "1" ? "day" : "days"} later`;
    case "set_project_status":
      return `mark it ${labelOf(PROJECT_STATUSES, a.value).toLowerCase()}`;
    case "create_task":
      return `add the task “${plainWords(a.title) || "…"}”`;
    case "notify":
      return "send you a message";
    case "webhook":
      return `call ${a.url.match(/^https:\/\/([^/]+)/)?.[1] ?? "a webhook"}`;
    case "run_agent":
      return `run ${getAgent(a.agent)?.name ?? "an agent"}`;
  }
}

const list = (parts: string[]) => (parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);

/** The whole automation as one sentence. */
export function describe(a: AutomationDraft, projects: Project[] = []): string {
  const own = triggerInfo(a.trigger_type).subject !== null;
  const checks = list(a.conditions.map((c) => checkWords(a.subject, c, projects)).filter(Boolean));
  const scope =
    a.subject === "none"
      ? checks && ` and ${checks}`
      : own
        ? checks && ` and it ${checks}`
        : `, for every ${SUBJECT_WORD[a.subject]}${checks ? ` that ${checks}` : ""}`;
  const steps = list(a.actions.map(stepWords)) || "do nothing yet";
  return `${whenWords(a)}${scope}: ${steps}.`;
}

/** "tomorrow at 9:00 AM", "Monday at 8:30 AM" */
export function whenNext(iso: string): string {
  const at = new Date(iso);
  const days = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
  const time = at.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const date = days === 0 ? "today" : days === 1 ? "tomorrow" : at.toLocaleDateString(undefined, days < 7 ? { weekday: "long" } : { day: "numeric", month: "short" });
  return `${date} at ${time}`;
}

/* -------------------------------------------------------------------------- */
/* Starting points                                                            */
/* -------------------------------------------------------------------------- */

export const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

export const emptyDraft = (): AutomationDraft => ({
  name: "",
  trigger_type: "schedule",
  trigger_config: { every: "weekday", at: "09:00" },
  timezone: browserZone(),
  subject: "tasks",
  conditions: [],
  actions: [],
  ask_first: true,
});

export interface Recipe {
  id: string;
  blurb: string;
  draft: Omit<AutomationDraft, "timezone">;
}

export const RECIPES: Recipe[] = [
  {
    id: "late",
    blurb: "Raises late tasks to urgent every morning.",
    draft: {
      name: "Flag late work",
      trigger_type: "schedule",
      trigger_config: { every: "weekday", at: "09:00" },
      subject: "tasks",
      conditions: [{ field: "due", op: "overdue", value: "" }],
      actions: [{ type: "set_priority", value: "urgent" }],
      ask_first: true,
    },
  },
  {
    id: "brief",
    blurb: "A message each morning with what is due by tomorrow.",
    draft: {
      name: "Morning brief",
      trigger_type: "schedule",
      trigger_config: { every: "weekday", at: "08:30" },
      subject: "tasks",
      conditions: [{ field: "due", op: "within", value: "1" }],
      actions: [{ type: "notify", message: "{{count}} due by tomorrow: {{list}}" }],
      ask_first: false,
    },
  },
  {
    id: "week",
    blurb: "Runs the planning agent on Monday morning.",
    draft: {
      name: "Monday plan",
      trigger_type: "schedule",
      trigger_config: { every: "week", at: "08:00", day: 1 },
      subject: "none",
      conditions: [],
      actions: [{ type: "run_agent", agent: "plan-week" }],
      ask_first: true,
    },
  },
  {
    id: "bugs",
    blurb: "Anything tagged bug becomes high priority on the spot.",
    draft: {
      name: "Bugs first",
      trigger_type: "task_created",
      trigger_config: {},
      subject: "tasks",
      conditions: [{ field: "tag", op: "has", value: "bug" }],
      actions: [
        { type: "set_priority", value: "high" },
        { type: "notify", message: "New bug: {{title}}" },
      ],
      ask_first: false,
    },
  },
  {
    id: "starter",
    blurb: "Gives every new project its first two tasks.",
    draft: {
      name: "Project starter kit",
      trigger_type: "project_created",
      trigger_config: {},
      subject: "projects",
      conditions: [],
      actions: [
        { type: "create_task", title: "Write the README for {{title}}", priority: "high", days: "3", tag: "docs" },
        { type: "create_task", title: "Put {{title}} online", priority: "medium", days: "7", tag: "portfolio" },
      ],
      ask_first: false,
    },
  },
  {
    id: "issues",
    blurb: "Turns new GitHub issues into tasks, through a webhook.",
    draft: {
      name: "GitHub issues to tasks",
      trigger_type: "webhook",
      trigger_config: {},
      subject: "none",
      conditions: [{ field: "payload", op: "is", path: "action", value: "opened" }],
      actions: [{ type: "create_task", title: "{{payload.issue.title}}", priority: "medium", days: "", tag: "github" }],
      ask_first: false,
    },
  },
];
