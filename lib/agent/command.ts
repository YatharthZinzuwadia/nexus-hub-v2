/**
 * COMMAND PARSER
 * Turns what the user types into the command bar into intents:
 *   "new task Fix login !high #auth due fri" → create a task
 *   "what's overdue?"                         → run the Triage agent
 *   "go to files" / "files"                   → navigate
 *   "red board" / "dark mode"                 → change the board colour
 * Pure functions, no React, so it is trivially testable.
 */

import type { TaskPriority } from "@/lib/types/database";
import type { Mask } from "@/lib/store/theme-store";
import { matchAgent } from "@/lib/automation/agents";
import type { AgentId } from "@/lib/automation/types";

export interface NavTarget {
  label: string;
  href: string;
  keywords: string[];
  /** Second key of the "G then key" jump (hooks/useGoKeys.ts) */
  go: string;
}

export const NAV_TARGETS: NavTarget[] = [
  { label: "Dashboard", href: "/dashboard", keywords: ["dashboard", "home", "overview", "board map"], go: "d" },
  { label: "Projects", href: "/projects", keywords: ["projects", "repos", "portfolio"], go: "p" },
  { label: "Tasks", href: "/tasks", keywords: ["tasks", "todo", "kanban"], go: "t" },
  { label: "Files", href: "/files", keywords: ["files", "uploads", "documents"], go: "f" },
  { label: "Automation", href: "/agents", keywords: ["agents", "automation", "runs"], go: "a" },
  { label: "Co-Pilot", href: "/copilot", keywords: ["copilot", "co-pilot", "chat", "assistant"], go: "c" },
  { label: "Profile", href: "/profile", keywords: ["profile", "account", "me", "settings"], go: "u" },
  { label: "Design System", href: "/design", keywords: ["design", "tokens", "system"], go: "s" },
];

export interface TaskDraft {
  title: string;
  priority: TaskPriority;
  tags: string[];
  due_date: string | null;
}

export type Intent =
  | { kind: "create-task"; draft: TaskDraft }
  | { kind: "run"; agent: AgentId; label: string }
  | { kind: "new-automation" }
  | { kind: "navigate"; href: string; label: string }
  | { kind: "theme"; theme: Mask };

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** "today" | "tomorrow" | "fri" | "2026-01-31" → yyyy-mm-dd */
export function parseDue(word: string): string | null {
  const w = word.toLowerCase();
  const d = new Date();
  if (/^\d{4}-\d{2}-\d{2}$/.test(w)) return w;
  if (w === "today") return d.toISOString().slice(0, 10);
  if (w === "tomorrow" || w === "tmrw") {
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  }
  const idx = DAYS.findIndex((day) => w.startsWith(day));
  if (idx >= 0) {
    const delta = (idx - d.getDay() + 7) % 7 || 7;
    d.setDate(d.getDate() + delta);
    return d.toISOString().slice(0, 10);
  }
  return null;
}

/** Parse "Fix login !high #auth due fri" */
export function parseTaskDraft(text: string): TaskDraft {
  let priority: TaskPriority = "medium";
  const tags: string[] = [];
  let due_date: string | null = null;

  let rest = text.replace(/!(urgent|high|medium|low)\b/gi, (_, p: string) => {
    priority = p.toLowerCase() as TaskPriority;
    return "";
  });
  rest = rest.replace(/#([\w-]+)/g, (_, t: string) => {
    tags.push(t.toLowerCase());
    return "";
  });
  rest = rest.replace(/\b(?:due|by|on)\s+(\S+)/i, (m, w: string) => {
    const parsed = parseDue(w);
    if (parsed) {
      due_date = parsed;
      return "";
    }
    return m;
  });

  return { title: rest.replace(/\s+/g, " ").trim(), priority, tags, due_date };
}

/** Every intent the query could mean, best first. */
export function parseCommand(raw: string): Intent[] {
  const q = raw.trim();
  const lower = q.toLowerCase();
  const out: Intent[] = [];
  if (!q) return out;

  // 1. Create a task: "new task …", "add …", "todo: …", "task …"
  const create = q.match(/^(?:new task|add task|create task|add|todo:?|task:?)\s+(.+)$/i);
  if (create) {
    const draft = parseTaskDraft(create[1]);
    if (draft.title) out.push({ kind: "create-task", draft });
  }

  // 2. An agent run: matched by keywords
  const agent = matchAgent(lower);
  const wantsAutomation = /^(new|add|create|make)( an?)? automation/.test(lower);
  if (wantsAutomation) return [{ kind: "new-automation" }];
  if (agent && !create) out.push({ kind: "run", agent: agent.id, label: agent.name });

  // 3. Theme
  const mask = lower.match(/\b(light|white|dark|black|red)\b/)?.[1];
  if (mask && (lower === mask || /\b(mode|theme|board|mask|switch)\b/.test(lower))) {
    out.push({ kind: "theme", theme: mask === "red" ? "red" : mask === "light" || mask === "white" ? "light" : "dark" });
  }

  // 4. Navigation
  const target = lower.replace(/^(go to|open|show|goto)\s+/, "");
  for (const nav of NAV_TARGETS) {
    if (nav.keywords.some((k) => k.startsWith(target) || target.includes(k))) {
      out.push({ kind: "navigate", href: nav.href, label: nav.label });
    }
  }

  // 5. Nothing matched but it reads like a task: offer to create it
  if (!out.length && q.length > 3) {
    out.push({ kind: "create-task", draft: parseTaskDraft(q) });
  }
  return out;
}
