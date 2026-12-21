/**
 * AGENT WORKFLOWS
 * ----------------------------------------------------------------------------
 * Each workflow is a small, deterministic agent: it plans a fixed set of
 * steps, calls "tools" (the same lib/api functions the screens use) against
 * the signed-in user's real data, reasons over the results, and ends with
 * findings plus *proposed* changes. Nothing is written until the user
 * approves the proposals (human in the loop), see lib/agent/store.ts.
 */

import type { LucideIcon } from "lucide-react";
import { CalendarRange, FolderSearch, HardDrive, ListChecks } from "lucide-react";
import { getTasks } from "@/lib/api/tasks";
import { getProjects } from "@/lib/api/projects";
import { getFiles, getStorageQuota } from "@/lib/api/files";
import type { Project, Task, TaskInsert, TaskPriority, TaskUpdate } from "@/lib/types/database";

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

export type StepStatus = "pending" | "running" | "done" | "failed";

export interface AgentStep {
  id: string;
  label: string;
  /** Tool name shown in the timeline, e.g. `tasks.list` */
  tool: string;
  status: StepStatus;
  /** One-line result, e.g. "24 tasks · 3 overdue" */
  detail?: string;
  ms?: number;
}

export type FindingLevel = "info" | "warn" | "risk";

export interface Finding {
  level: FindingLevel;
  text: string;
  /** Where the finding points, so the UI can link to it */
  href?: string;
}

export type ProposedAction =
  | {
      id: string;
      kind: "update_task";
      taskId: string;
      title: string;
      reason: string;
      patch: TaskUpdate;
      selected: boolean;
    }
  | {
      id: string;
      kind: "create_task";
      title: string;
      reason: string;
      insert: Omit<TaskInsert, "user_id">;
      selected: boolean;
    };

export interface WorkflowResult {
  summary: string;
  findings: Finding[];
  actions: ProposedAction[];
  /** Small numbers for the result header, e.g. { scanned: 24, flagged: 5 } */
  metrics: { label: string; value: string | number }[];
}

export interface StepContext {
  userId: string;
  /** Run one step: marks it running, times it, stores the detail line. */
  step<T>(index: number, fn: () => Promise<{ value: T; detail: string }>): Promise<T>;
}

export interface Workflow {
  id: WorkflowId;
  name: string;
  /** What the agent does, in one plain sentence */
  blurb: string;
  icon: LucideIcon;
  /** Words that route a command-bar query to this workflow */
  keywords: string[];
  /** Whether it can propose writes (shown as "Proposes changes") */
  writes: boolean;
  plan: { label: string; tool: string }[];
  run(ctx: StepContext): Promise<WorkflowResult>;
}

export type WorkflowId = "triage" | "plan-week" | "project-audit" | "storage-report";

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const DAY = 86_400_000;
const PRIORITY_RANK: Record<TaskPriority, number> = { low: 0, medium: 1, high: 2, urgent: 3 };
const uid = () => Math.random().toString(36).slice(2, 10);

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

const isOpen = (t: Task) => t.status !== "done";
const dueAt = (t: Task) => (t.due_date ? new Date(t.due_date).getTime() : null);
const isOverdue = (t: Task) => isOpen(t) && dueAt(t) !== null && dueAt(t)! < startOfToday();
const dueWithin = (t: Task, days: number) => {
  const d = dueAt(t);
  return isOpen(t) && d !== null && d >= startOfToday() && d < startOfToday() + days * DAY;
};
const daysSince = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / DAY);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Next Friday (or today if it's Friday) as yyyy-mm-dd */
const nextFriday = () => {
  const d = new Date();
  d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7));
  return isoDate(d.getTime());
};

/* -------------------------------------------------------------------------- */
/* 1. Triage my board                                                         */
/* -------------------------------------------------------------------------- */

const triage: Workflow = {
  id: "triage",
  name: "Triage my board",
  blurb: "Finds overdue, stalled and unscheduled work on your task board and proposes fixes.",
  icon: ListChecks,
  keywords: ["triage", "overdue", "board", "stalled", "late", "kanban", "clean"],
  writes: true,
  plan: [
    { label: "Read every task on the board", tool: "tasks.list" },
    { label: "Check due dates against today", tool: "analyze.deadlines" },
    { label: "Look for work that stopped moving", tool: "analyze.staleness" },
    { label: "Draft fixes for review", tool: "plan.actions" },
  ],
  async run(ctx) {
    const tasks = await ctx.step(0, async () => {
      const value = await getTasks(ctx.userId);
      return { value, detail: `${plural(value.length, "task")} · ${value.filter(isOpen).length} open` };
    });

    const { overdue, dueSoon } = await ctx.step(1, async () => {
      const overdue = tasks.filter(isOverdue);
      const dueSoon = tasks.filter((t) => dueWithin(t, 3));
      return {
        value: { overdue, dueSoon },
        detail: `${overdue.length} overdue · ${dueSoon.length} due in 3 days`,
      };
    });

    const { stalled, unscheduled } = await ctx.step(2, async () => {
      const stalled = tasks.filter(
        (t) => (t.status === "in-progress" || t.status === "review") && daysSince(t.updated_at) >= 7,
      );
      const unscheduled = tasks.filter(
        (t) => isOpen(t) && !t.due_date && PRIORITY_RANK[t.priority] >= PRIORITY_RANK.high,
      );
      return {
        value: { stalled, unscheduled },
        detail: `${stalled.length} stalled · ${unscheduled.length} high-priority without a date`,
      };
    });

    const actions = await ctx.step(3, async () => {
      const out: ProposedAction[] = [];
      for (const t of overdue) {
        if (PRIORITY_RANK[t.priority] < PRIORITY_RANK.urgent) {
          out.push({
            id: uid(),
            kind: "update_task",
            taskId: t.id,
            title: `Raise “${t.title}” to urgent`,
            reason: `Due ${t.due_date}, now ${daysSince(t.due_date!)}d late.`,
            patch: { priority: "urgent" },
            selected: true,
          });
        }
      }
      for (const t of stalled) {
        if (!t.tags.includes("stalled")) {
          out.push({
            id: uid(),
            kind: "update_task",
            taskId: t.id,
            title: `Tag “${t.title}” as stalled`,
            reason: `In ${t.status} with no change for ${daysSince(t.updated_at)} days.`,
            patch: { tags: [...t.tags, "stalled"] },
            selected: true,
          });
        }
      }
      const inThreeDays = isoDate(startOfToday() + 3 * DAY);
      for (const t of unscheduled) {
        out.push({
          id: uid(),
          kind: "update_task",
          taskId: t.id,
          title: `Give “${t.title}” a due date`,
          reason: `${t.priority} priority with no date. Suggest ${inThreeDays}.`,
          patch: { due_date: inThreeDays },
          selected: false,
        });
      }
      return { value: out, detail: plural(out.length, "proposed change") };
    });

    const findings: Finding[] = [
      ...overdue.slice(0, 6).map((t) => ({
        level: "risk" as const,
        text: `“${t.title}” is ${daysSince(t.due_date!)}d overdue.`,
        href: "/tasks",
      })),
      ...stalled.slice(0, 4).map((t) => ({
        level: "warn" as const,
        text: `“${t.title}” has sat in ${t.status} for ${daysSince(t.updated_at)} days.`,
        href: "/tasks",
      })),
      ...dueSoon.slice(0, 4).map((t) => ({
        level: "info" as const,
        text: `“${t.title}” is due ${t.due_date}.`,
        href: "/tasks",
      })),
    ];

    const open = tasks.filter(isOpen).length;
    return {
      summary:
        tasks.length === 0
          ? "Your board is empty, so there is nothing to triage yet. Add a few tasks and run me again."
          : overdue.length + stalled.length === 0
            ? `Board looks healthy: ${plural(open, "open task")}, nothing overdue or stuck.`
            : `${plural(overdue.length, "task")} overdue and ${stalled.length} stalled out of ${open} open. Review the fixes below before I apply them.`,
      findings,
      actions,
      metrics: [
        { label: "Scanned", value: tasks.length },
        { label: "Overdue", value: overdue.length },
        { label: "Stalled", value: stalled.length },
      ],
    };
  },
};

/* -------------------------------------------------------------------------- */
/* 2. Plan my week                                                            */
/* -------------------------------------------------------------------------- */

/** Higher score = should be in this week's focus list */
const focusScore = (t: Task) => {
  let s = PRIORITY_RANK[t.priority] * 10;
  if (isOverdue(t)) s += 25;
  else if (dueWithin(t, 7)) s += 15;
  if (t.status === "in-progress") s += 8;
  if (t.status === "review") s += 6;
  return s;
};

const planWeek: Workflow = {
  id: "plan-week",
  name: "Plan my week",
  blurb: "Ranks your open tasks, picks a focus list of five and books a Friday review.",
  icon: CalendarRange,
  keywords: ["plan", "week", "focus", "priorit", "schedule", "today", "next"],
  writes: true,
  plan: [
    { label: "Read tasks and projects", tool: "tasks.list + projects.list" },
    { label: "Count what shipped in the last 7 days", tool: "analyze.velocity" },
    { label: "Score open work by urgency and momentum", tool: "rank.focus" },
    { label: "Draft this week's focus list", tool: "plan.actions" },
  ],
  async run(ctx) {
    const { tasks, projects } = await ctx.step(0, async () => {
      const [tasks, projects] = await Promise.all([getTasks(ctx.userId), getProjects(ctx.userId)]);
      return {
        value: { tasks, projects },
        detail: `${plural(tasks.length, "task")} · ${plural(projects.length, "project")}`,
      };
    });

    const shipped = await ctx.step(1, async () => {
      const value = tasks.filter(
        (t) => t.status === "done" && t.completed_at && daysSince(t.completed_at) <= 7,
      );
      return { value, detail: `${value.length} done this week` };
    });

    const ranked = await ctx.step(2, async () => {
      const value = tasks
        .filter(isOpen)
        .map((t) => ({ t, score: focusScore(t) }))
        .sort((a, b) => b.score - a.score);
      return { value, detail: ranked_detail(value.length) };
    });

    const focus = ranked.slice(0, 5).map((r) => r.t);
    const projectName = (id: string | null) => projects.find((p) => p.id === id)?.title;

    const actions = await ctx.step(3, async () => {
      const out: ProposedAction[] = focus
        .filter((t) => !t.tags.includes("this-week"))
        .map((t) => ({
          id: uid(),
          kind: "update_task" as const,
          taskId: t.id,
          title: `Add “${t.title}” to this week`,
          reason: [
            `${t.priority} priority`,
            isOverdue(t) ? "overdue" : t.due_date ? `due ${t.due_date}` : null,
            t.status !== "todo" ? t.status : null,
            projectName(t.project_id),
          ]
            .filter(Boolean)
            .join(" · "),
          patch: { tags: [...t.tags, "this-week"] },
          selected: true,
        }));
      if (focus.length) {
        out.push({
          id: uid(),
          kind: "create_task",
          title: "Book a Friday review",
          reason: `Creates “Weekly review” due ${nextFriday()} to close the loop on the focus list.`,
          insert: {
            title: "Weekly review",
            description: `Review this week's focus list:\n${focus.map((t) => `- ${t.title}`).join("\n")}`,
            priority: "medium",
            status: "todo",
            tags: ["review", "this-week"],
            due_date: nextFriday(),
          },
          selected: true,
        });
      }
      return { value: out, detail: plural(out.length, "proposed change") };
    });

    return {
      summary: focus.length
        ? `You shipped ${shipped.length} last week. Here are the five tasks that matter most right now.`
        : "Nothing open on your board, so there is no week to plan. Enjoy it.",
      findings: focus.map((t, i) => ({
        level: (isOverdue(t) ? "risk" : i < 2 ? "warn" : "info") as FindingLevel,
        text: `${i + 1}. ${t.title}${projectName(t.project_id) ? ` — ${projectName(t.project_id)}` : ""}`,
        href: "/tasks",
      })),
      actions,
      metrics: [
        { label: "Shipped (7d)", value: shipped.length },
        { label: "Open", value: ranked.length },
        { label: "Focus", value: focus.length },
      ],
    };
  },
};

function ranked_detail(n: number) {
  return `${plural(n, "open task")} ranked`;
}

/* -------------------------------------------------------------------------- */
/* 3. Audit my projects                                                       */
/* -------------------------------------------------------------------------- */

interface Gap {
  project: Project;
  missing: string;
  task: string;
}

const projectAudit: Workflow = {
  id: "project-audit",
  name: "Audit my projects",
  blurb: "Checks every project for a repo link, live demo, description and tags, then drafts tasks to fill the gaps.",
  icon: FolderSearch,
  keywords: ["audit", "project", "repo", "readme", "portfolio", "github", "demo", "health"],
  writes: true,
  plan: [
    { label: "Read every project", tool: "projects.list" },
    { label: "Check links, copy and tags", tool: "analyze.completeness" },
    { label: "Spot projects that went quiet", tool: "analyze.activity" },
    { label: "Draft tasks to close the gaps", tool: "plan.actions" },
  ],
  async run(ctx) {
    const projects = await ctx.step(0, async () => {
      const value = await getProjects(ctx.userId);
      return { value, detail: plural(value.length, "project") };
    });

    const gaps = await ctx.step(1, async () => {
      const value: Gap[] = [];
      for (const p of projects) {
        if (p.status === "archived") continue;
        if (!p.github_url)
          value.push({ project: p, missing: "repository link", task: `Link the repo for ${p.title}` });
        if (!p.demo_url && p.status === "active")
          value.push({ project: p, missing: "live demo", task: `Ship a live demo for ${p.title}` });
        if (!p.description || p.description.trim().length < 40)
          value.push({ project: p, missing: "real description", task: `Write a two-line pitch for ${p.title}` });
        if (!p.tags?.length)
          value.push({ project: p, missing: "tags", task: `Tag ${p.title} with its stack` });
      }
      return { value, detail: plural(value.length, "gap") };
    });

    const quiet = await ctx.step(2, async () => {
      const value = projects.filter((p) => p.status === "wip" && daysSince(p.updated_at) > 30);
      return { value, detail: `${value.length} quiet for 30+ days` };
    });

    const actions = await ctx.step(3, async () => {
      const value: ProposedAction[] = gaps.slice(0, 8).map((g) => ({
        id: uid(),
        kind: "create_task" as const,
        title: g.task,
        reason: `${g.project.title} has no ${g.missing}.`,
        insert: {
          title: g.task,
          description: `Found by the project audit: ${g.project.title} is missing a ${g.missing}.`,
          priority: g.missing === "repository link" ? "high" : "medium",
          status: "todo",
          tags: ["portfolio"],
          project_id: g.project.id,
        },
        selected: g.missing !== "tags",
      }));
      return { value, detail: plural(value.length, "task") + " drafted" };
    });

    const complete = projects.filter(
      (p) => p.status !== "archived" && !gaps.some((g) => g.project.id === p.id),
    ).length;

    return {
      summary:
        projects.length === 0
          ? "No projects yet. Add one on the Projects screen and I'll audit it."
          : gaps.length === 0
            ? `All ${plural(projects.length, "project")} have a repo, demo, description and tags.`
            : `${complete} of ${projects.filter((p) => p.status !== "archived").length} live projects are complete. ${plural(gaps.length, "gap")} found across the rest.`,
      findings: [
        ...gaps.slice(0, 8).map((g) => ({
          level: (g.missing === "repository link" ? "risk" : "warn") as FindingLevel,
          text: `${g.project.title}: no ${g.missing}.`,
          href: "/projects",
        })),
        ...quiet.map((p) => ({
          level: "info" as const,
          text: `${p.title} is marked in progress but hasn't changed in ${daysSince(p.updated_at)} days.`,
          href: "/projects",
        })),
      ],
      actions,
      metrics: [
        { label: "Projects", value: projects.length },
        { label: "Complete", value: complete },
        { label: "Gaps", value: gaps.length },
      ],
    };
  },
};

/* -------------------------------------------------------------------------- */
/* 4. Storage report (read-only)                                              */
/* -------------------------------------------------------------------------- */

const fmtBytes = (b: number) => {
  if (!b) return "0 B";
  const u = ["B", "KB", "MB", "GB"];
  const i = Math.min(u.length - 1, Math.floor(Math.log(b) / Math.log(1024)));
  return `${(b / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
};

const storageReport: Workflow = {
  id: "storage-report",
  name: "Storage report",
  blurb: "Measures your quota, finds the heaviest files and breaks usage down by type. Read-only.",
  icon: HardDrive,
  keywords: ["storage", "file", "space", "quota", "disk", "large", "size"],
  writes: false,
  plan: [
    { label: "Read quota", tool: "storage.quota" },
    { label: "List files at the top level", tool: "files.list" },
    { label: "Group by type and size", tool: "analyze.breakdown" },
  ],
  async run(ctx) {
    const quota = await ctx.step(0, async () => {
      const value = await getStorageQuota(ctx.userId);
      const pct = value.quota_bytes ? (value.used_bytes / value.quota_bytes) * 100 : 0;
      return { value, detail: `${fmtBytes(value.used_bytes)} of ${fmtBytes(value.quota_bytes)} (${pct.toFixed(1)}%)` };
    });

    const files = await ctx.step(1, async () => {
      const value = await getFiles(ctx.userId, null);
      return {
        value,
        detail: `${value.filter((f) => f.type === "file").length} files · ${value.filter((f) => f.type === "folder").length} folders`,
      };
    });

    const { largest, byType } = await ctx.step(2, async () => {
      const onlyFiles = files.filter((f) => f.type === "file");
      const largest = [...onlyFiles].sort((a, b) => b.size_bytes - a.size_bytes).slice(0, 5);
      const byType = new Map<string, number>();
      for (const f of onlyFiles) {
        const kind = (f.mime_type?.split("/")[0] || "other").replace("application", "documents");
        byType.set(kind, (byType.get(kind) ?? 0) + f.size_bytes);
      }
      return { value: { largest, byType }, detail: `${byType.size} file types` };
    });

    const pct = quota.quota_bytes ? (quota.used_bytes / quota.quota_bytes) * 100 : 0;
    return {
      summary:
        pct > 80
          ? `You've used ${pct.toFixed(0)}% of your storage. The five files below are the quickest wins.`
          : `Plenty of room: ${fmtBytes(quota.quota_bytes - quota.used_bytes)} free.`,
      findings: [
        ...largest.map((f) => ({
          level: (f.size_bytes > 3 * 1024 * 1024 ? "warn" : "info") as FindingLevel,
          text: `${f.name} — ${fmtBytes(f.size_bytes)}`,
          href: "/files",
        })),
        ...[...byType.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([k, v]) => ({ level: "info" as const, text: `${k}: ${fmtBytes(v)}` })),
      ],
      actions: [],
      metrics: [
        { label: "Used", value: fmtBytes(quota.used_bytes) },
        { label: "Quota", value: `${pct.toFixed(1)}%` },
        { label: "Files", value: files.filter((f) => f.type === "file").length },
      ],
    };
  },
};

/* -------------------------------------------------------------------------- */

export const WORKFLOWS: Workflow[] = [triage, planWeek, projectAudit, storageReport];

export const getWorkflow = (id: string) => WORKFLOWS.find((w) => w.id === id);

/** Pick a workflow from free text ("what's overdue?" → triage). */
export function matchWorkflow(query: string): Workflow | undefined {
  const q = query.toLowerCase();
  let best: { w: Workflow; hits: number } | undefined;
  for (const w of WORKFLOWS) {
    const hits = w.keywords.filter((k) => q.includes(k)).length;
    if (hits && (!best || hits > best.hits)) best = { w, hits };
  }
  return best?.w;
}
