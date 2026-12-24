/**
 * THE FOUR AGENTS: names and faces. What they do lives in the database
 * (automation.agent_* functions), so a schedule can run them with no browser
 * open. Keep the ids in step with automation.agent_name().
 */

import { CalendarRange, FolderSearch, HardDrive, ListChecks, type LucideIcon } from "lucide-react";
import type { AgentId } from "./types";

export interface Agent {
  id: AgentId;
  name: string;
  /** What it does, in one plain sentence */
  blurb: string;
  icon: LucideIcon;
  /** Words in the command bar that lead here */
  keywords: string[];
  /** False when it only reads */
  writes: boolean;
}

export const AGENTS: Agent[] = [
  {
    id: "triage",
    name: "Triage my board",
    blurb: "Finds late, stuck and undated work, and suggests fixes.",
    icon: ListChecks,
    keywords: ["triage", "overdue", "board", "stalled", "late", "kanban", "clean"],
    writes: true,
  },
  {
    id: "plan-week",
    name: "Plan my week",
    blurb: "Picks the five tasks that matter most and adds a Friday review.",
    icon: CalendarRange,
    keywords: ["plan", "week", "focus", "priorit", "schedule", "today", "next"],
    writes: true,
  },
  {
    id: "project-audit",
    name: "Audit my projects",
    blurb: "Looks for missing links, descriptions and tags, and drafts the tasks.",
    icon: FolderSearch,
    keywords: ["audit", "project", "repo", "readme", "portfolio", "github", "demo", "health"],
    writes: true,
  },
  {
    id: "storage-report",
    name: "Storage report",
    blurb: "Measures your space and finds the heaviest files. Only reads.",
    icon: HardDrive,
    keywords: ["storage", "file", "space", "quota", "disk", "large", "size"],
    writes: false,
  },
];

export const getAgent = (id: string | null | undefined) => AGENTS.find((a) => a.id === id);

/** Picks an agent from free text ("what's overdue?" is triage). */
export function matchAgent(query: string): Agent | undefined {
  const q = query.toLowerCase();
  let best: { agent: Agent; hits: number } | undefined;
  for (const agent of AGENTS) {
    const hits = agent.keywords.filter((k) => q.includes(k)).length;
    if (hits && (!best || hits > best.hits)) best = { agent, hits };
  }
  return best?.agent;
}
