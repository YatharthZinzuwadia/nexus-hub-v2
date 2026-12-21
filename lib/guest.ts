/**
 * GUEST MODE
 * ----------------------------------------------------------------------------
 * One click signs a visitor in with Supabase anonymous auth and seeds a small
 * sample workspace (projects + tasks with real-looking dates), so a portfolio
 * visitor lands on a dashboard that has something to show and agents that
 * have something to find. Requires "Anonymous Sign-Ins" to be enabled in the
 * Supabase dashboard (Authentication → Sign In / Providers).
 *
 * Guest data lives under the anonymous user's id, protected by the same RLS
 * policies as any account.
 */

import { createClient } from "@/lib/supabase/client";
import { createProject } from "@/lib/api/projects";
import { createTask } from "@/lib/api/tasks";
import type { TaskInsert } from "@/lib/types/database";

const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};

export async function startGuestSession() {
  const supabase = createClient();
  const { data, error } = await supabase.auth.signInAnonymously({
    options: {
      data: { name: "Guest", handle: `guest_${Math.random().toString(36).slice(2, 8)}` },
    },
  });
  if (error) {
    // The most common cause: the switch is off in the Supabase dashboard
    throw new Error(
      /anonymous/i.test(error.message)
        ? "Guest access is switched off right now. Create a free account instead."
        : error.message,
    );
  }
  const userId = data.user?.id;
  if (userId) await seedGuestWorkspace(userId).catch(() => undefined);
  return data.user;
}

/** Sample data: deliberately includes overdue and stale work for the agents. */
export async function seedGuestWorkspace(userId: string) {
  const base = {
    user_id: userId,
    readme: null,
    npm_url: null,
    featured_image: null,
    visibility: "public" as const,
    featured: false,
    language: null,
    last_commit_at: null,
    gradient: "",
  };

  const [nexus, ledger, pulse] = await Promise.all([
    createProject({
      ...base,
      title: "NexusHub",
      description:
        "A developer workspace with a 3D system map, a task board and agents that triage, audit and plan on real data.",
      status: "active",
      icon: "Code2",
      tags: ["nextjs", "three.js", "supabase"],
      tech_stack: ["Next.js", "React Three Fiber", "Supabase"],
      github_url: "https://github.com/YatharthZinzuwadia/nexus-hub-v2",
      demo_url: "https://nexus-hub-rho.vercel.app",
    }),
    createProject({
      ...base,
      title: "Ledger CLI",
      description: "Plain-text accounting from the terminal.",
      status: "wip",
      icon: "Database",
      tags: ["rust", "cli"],
      tech_stack: ["Rust"],
      github_url: null,
      demo_url: null,
    }),
    createProject({
      ...base,
      title: "Pulse",
      description:
        "Uptime checks for side projects, with a status page and alerts sent to a webhook when a site goes down.",
      status: "active",
      icon: "Zap",
      tags: [],
      tech_stack: ["Go", "SQLite"],
      github_url: "https://github.com/example/pulse",
      demo_url: null,
    }),
  ]);

  const tasks: Omit<TaskInsert, "user_id">[] = [
    { title: "Ship guest mode", status: "done", priority: "high", tags: ["auth"], project_id: nexus.id },
    { title: "Cap 3D pixel ratio on phones", status: "done", priority: "medium", tags: ["perf"], project_id: nexus.id },
    { title: "Write the case study", status: "in-progress", priority: "high", tags: ["portfolio"], due_date: day(-2), project_id: nexus.id },
    { title: "Record a 30-second demo video", status: "todo", priority: "urgent", tags: ["portfolio"], due_date: day(1), project_id: nexus.id },
    { title: "Fix CSV import rounding", status: "review", priority: "medium", tags: ["bug"], project_id: ledger.id },
    { title: "Add a README with install steps", status: "todo", priority: "high", tags: ["docs"], project_id: ledger.id },
    { title: "Alert when a check fails twice", status: "in-progress", priority: "medium", tags: ["feature"], due_date: day(4), project_id: pulse.id },
    { title: "Pick a status page domain", status: "todo", priority: "low", tags: [], due_date: day(-5), project_id: pulse.id },
    { title: "Renew TLS certificate", status: "todo", priority: "high", tags: ["ops"], due_date: day(6) },
    { title: "Reply to recruiter email", status: "todo", priority: "medium", tags: [], due_date: day(0) },
  ];

  // Sequential so positions in each column come out in order
  for (const t of tasks) await createTask({ ...t, user_id: userId });
}
