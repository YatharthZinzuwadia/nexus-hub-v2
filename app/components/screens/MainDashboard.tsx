"use client";

/**
 * DASHBOARD — the control center.
 * Real numbers from Supabase (tasks, projects, storage, activity), the 3D
 * system map as the hero, an accessible module list that mirrors it, and the
 * agent launcher.
 */

import { Component, useMemo, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { motion } from "motion/react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  CheckSquare,
  Clock,
  Cpu,
  FolderGit2,
  FolderOpen,
  HardDrive,
  Pause,
  Play,
  Plus,
  Sparkles,
  User,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { useAuthStore } from "@/lib/store/auth-store";
import { useUIStore } from "@/lib/store/ui-store";
import { useAgentStore } from "@/lib/agent/store";
import { WORKFLOWS } from "@/lib/agent/workflows";
import { getTasks } from "@/lib/api/tasks";
import { getProjects } from "@/lib/api/projects";
import { getStorageQuota } from "@/lib/api/files";
import { getRecentActivity } from "@/lib/api/profile-stats";
import type { Task } from "@/lib/types/database";
import type { BoardModule } from "../3d/MotherboardScene";
import { PageHeader, PRIORITY_STYLE, StatTile, enter, relativeTime } from "../ui/kit";
import { useIsClient, usePhone } from "@/hooks/useMediaQuery";

const MotherboardScene = dynamic(() => import("../3d/MotherboardScene"), {
  ssr: false,
  loading: () => <SceneFallback label="Booting system map…" />,
});

interface MainDashboardProps {
  onNavigate: (screen: string) => void;
}

/** Board layout (percent of board) and the copy for each module */
const MODULE_META: Record<string, { icon: LucideIcon; label: string; code: string; x: number; y: number }> = {
  copilot: { icon: Bot, label: "Co-Pilot", code: "NEURAL_CORE", x: 50, y: 50 },
  projects: { icon: FolderGit2, label: "Projects", code: "DEV_ARRAY", x: 22.5, y: 25 },
  tasks: { icon: CheckSquare, label: "Tasks", code: "WORKFLOW", x: 77.5, y: 25 },
  files: { icon: FolderOpen, label: "Files", code: "STORAGE", x: 22.5, y: 75 },
  agents: { icon: Workflow, label: "Agents", code: "AUTOPILOT", x: 77.5, y: 75 },
  profile: { icon: User, label: "Profile", code: "IDENTITY", x: 50, y: 12.5 },
  design: { icon: Cpu, label: "Design System", code: "TOKENS", x: 50, y: 87.5 },
};

const fmtBytes = (b: number) => {
  if (!b) return "0 B";
  const u = ["B", "KB", "MB", "GB"];
  const i = Math.min(u.length - 1, Math.floor(Math.log(b) / Math.log(1024)));
  return `${(b / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
};

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? "Working late" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
};

const NO_RUNS: ReturnType<typeof useAgentStore.getState>["runs"] = [];

export default function MainDashboard({ onNavigate }: MainDashboardProps) {
  const { user } = useAuthStore();
  const isClient = useIsClient();
  const openCommand = useUIStore((s) => s.openCommand);
  const storedRuns = useAgentStore((s) => s.runs);
  const runs = isClient ? storedRuns : NO_RUNS;
  const startRun = useAgentStore((s) => s.start);
  const phone = usePhone();
  const [hovered, setHovered] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);

  const uid = user?.id;
  const tasksQ = useQuery({ queryKey: ["tasks", uid], queryFn: () => getTasks(uid!), enabled: !!uid });
  const projectsQ = useQuery({ queryKey: ["projects", uid], queryFn: () => getProjects(uid!), enabled: !!uid });
  const storageQ = useQuery({ queryKey: ["storage-quota", uid], queryFn: () => getStorageQuota(uid!), enabled: !!uid });
  const activityQ = useQuery({ queryKey: ["activity", uid], queryFn: () => getRecentActivity(uid!, 6), enabled: !!uid });

  const tasks = tasksQ.data ?? [];
  const projects = projectsQ.data ?? [];
  const loading = !uid || tasksQ.isLoading || projectsQ.isLoading;

  /* ---- derived numbers ---------------------------------------------------- */
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const open = tasks.filter((t) => t.status !== "done");
  const overdue = open.filter((t) => t.due_date && new Date(t.due_date) < today);
  const inProgress = tasks.filter((t) => t.status === "in-progress");
  const activeProjects = projects.filter((p) => p.status === "active");
  const stars = projects.reduce((s, p) => s + (p.stars || 0), 0);
  const used = storageQ.data?.used_bytes ?? 0;
  const quota = storageQ.data?.quota_bytes ?? 1;
  const dueSoon = open
    .filter((t) => t.due_date)
    .sort((a, b) => +new Date(a.due_date!) - +new Date(b.due_date!))
    .slice(0, 5);

  const agentLive = runs.some((r) => r.status === "running" || r.status === "applying");
  const modules: BoardModule[] = useMemo(
    () =>
      Object.entries(MODULE_META).map(([id, m]) => ({
        id,
        label: m.label,
        screen: id,
        status: id === "copilot" || (id === "agents" && agentLive) ? "processing" : "online",
        position: { x: m.x, y: m.y },
      })),
    [agentLive],
  );

  const moduleCount: Record<string, string> = {
    projects: `${projects.length} total`,
    tasks: `${open.length} open`,
    files: fmtBytes(used),
    agents: runs[0] ? `last run ${relativeTime(new Date(runs[0].startedAt).toISOString())}` : `${WORKFLOWS.length} ready`,
    copilot: "chat",
    profile: "you",
    design: "type & colour",
  };

  const name =
    (user?.user_metadata?.name as string | undefined)?.split(" ")[0] ||
    (user?.is_anonymous ? "guest" : user?.email?.split("@")[0]) ||
    "developer";

  const summary = loading
    ? "Reading your workspace…"
    : tasks.length + projects.length === 0
      ? "Your workspace is empty. Add a project or a task, or ask an agent where to start."
      : `${open.length} open task${open.length === 1 ? "" : "s"}${
          overdue.length ? `, ${overdue.length} overdue` : ""
        }, across ${activeProjects.length} active project${activeProjects.length === 1 ? "" : "s"}.`;

  // The page is prerendered, so clock-based text waits for the client.
  const dateLabel = isClient
    ? ` · ${new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}`
    : "";

  return (
    <div className="page">
      <PageHeader
        eyebrow={`01 · Dashboard${dateLabel}`}
        title={
          <>
            {isClient ? greeting() : "Welcome back"}, <span className="text-signal">{name}</span>
          </>
        }
        description={summary}
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => openCommand("new task ")}>
              <Plus /> New task
            </button>
            <button type="button" className="btn btn-primary" onClick={() => openCommand()}>
              <Sparkles /> Ask an agent
              <span className="kbd hidden border-white/30 bg-white/10 text-current lg:inline-flex">⌘K</span>
            </button>
          </>
        }
      />

      {/* ---- Stat row ---------------------------------------------------- */}
      <motion.section aria-label="Workspace numbers" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" {...enter(0.05)}>
        <StatTile label="Open tasks" icon={CheckSquare} value={open.length} hint={overdue.length ? `${overdue.length} overdue` : "none late"} accent={overdue.length > 0} loading={loading} />
        <StatTile label="In progress" icon={Clock} value={inProgress.length} hint={`of ${tasks.length}`} loading={loading} />
        <StatTile label="Active projects" icon={FolderGit2} value={activeProjects.length} hint={`★ ${stars.toLocaleString()}`} loading={loading} />
        <StatTile label="Storage" icon={HardDrive} value={fmtBytes(used)} hint={`${((used / quota) * 100).toFixed(1)}%`} loading={!uid || storageQ.isLoading} />
      </motion.section>

      {/* ---- System map + module list ----------------------------------- */}
      <motion.section aria-labelledby="map-title" className="mt-6 grid gap-4 lg:mt-8 xl:grid-cols-12" {...enter(0.1)}>
        <div className="panel relative overflow-hidden xl:col-span-8">
          <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-3 bg-gradient-to-b from-black/70 to-transparent px-4 pb-8 pt-3 sm:px-5">
            <div className="min-w-0">
              <h2 id="map-title" className="font-mono text-xs font-semibold tracking-[0.16em] text-white/90">
                SYSTEM_MAP
              </h2>
              <p className="mt-1 truncate text-xs text-white/55">
                {phone ? "Tap a chip to open it." : "Every chip is a screen. Click to open, drag to tilt."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="btn btn-sm btn-icon shrink-0 border-white/15 bg-black/40 text-white/80 hover:bg-black/60"
              aria-label={paused ? "Resume motion" : "Pause motion"}
              aria-pressed={paused}
            >
              {paused ? <Play /> : <Pause />}
            </button>
          </div>
          <div className="h-[clamp(300px,58vw,420px)] sm:h-[clamp(360px,48vw,520px)] xl:h-[clamp(460px,38vw,600px)]">
            <SceneBoundary>
              <MotherboardScene
                modules={modules}
                onNavigate={onNavigate}
                hoveredModule={hovered}
                setHoveredModule={setHovered}
                compact={phone}
                paused={paused}
              />
            </SceneBoundary>
          </div>
        </div>

        {/* The accessible twin of the 3D map: same modules, keyboard reachable */}
        <nav aria-label="Modules" className="panel p-2 xl:col-span-4">
          <p className="eyebrow px-3 pb-2 pt-3">Modules</p>
          <ul className="grid gap-0.5 sm:grid-cols-2 xl:grid-cols-1">
            {modules.map((m) => {
              const meta = MODULE_META[m.id];
              const Icon = meta.icon;
              const active = hovered === m.id;
              return (
                <li key={m.id}>
                  <Link
                    href={`/${m.screen}`}
                    onMouseEnter={() => setHovered(m.id)}
                    onMouseLeave={() => setHovered(null)}
                    onFocus={() => setHovered(m.id)}
                    onBlur={() => setHovered(null)}
                    className={`group flex min-h-[52px] items-center gap-3 rounded-[var(--radius-sm)] px-3 py-2 transition-colors ${
                      active ? "bg-surface-2" : "hover:bg-surface-2"
                    }`}
                  >
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-[var(--radius-xs)] border transition-colors ${
                        active ? "border-signal/40 bg-signal-soft text-signal" : "border-line bg-surface-2 text-ink-2"
                      }`}
                    >
                      <Icon className="h-4 w-4" strokeWidth={1.75} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">{meta.label}</span>
                      <span className="block truncate font-mono text-[11px] text-ink-3">
                        {meta.code} · {moduleCount[m.id]}
                      </span>
                    </span>
                    <span
                      className={`status-dot ${m.status === "processing" ? "bg-signal" : "bg-success"}`}
                      aria-label={m.status}
                    />
                    <ArrowRight className="h-4 w-4 shrink-0 -translate-x-1 text-ink-3 opacity-0 transition-[opacity,transform] group-hover:translate-x-0 group-hover:opacity-100" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </motion.section>

      {/* ---- Agents, due soon, activity ---------------------------------- */}
      <motion.div className="mt-6 grid grid-cols-1 gap-4 lg:mt-8 lg:grid-cols-2 xl:grid-cols-12 [&>*]:min-w-0" {...enter(0.15)}>
        <section aria-labelledby="agents-title" className="panel p-5 lg:col-span-2 xl:col-span-5">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 id="agents-title" className="text-base font-semibold text-ink">
                Agents
              </h2>
              <p className="mt-0.5 text-sm text-ink-2">They read your data, then ask before changing anything.</p>
            </div>
            <Link href="/agents" className="btn btn-ghost btn-sm shrink-0">
              All runs <ArrowUpRight />
            </Link>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {WORKFLOWS.map((w) => {
              const last = runs.find((r) => r.workflowId === w.id);
              return (
                <li key={w.id}>
                  <button
                    type="button"
                    disabled={!uid}
                    onClick={() => {
                      if (!uid) return;
                      onNavigate(`agents?run=${w.id}`);
                      void startRun(w.id, uid);
                    }}
                    className="card-link group flex h-full w-full items-start gap-3 rounded-[var(--radius-sm)] border border-line bg-surface-2/60 p-3 text-left"
                  >
                    <w.icon className="mt-0.5 h-4 w-4 shrink-0 text-signal" strokeWidth={1.75} />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-ink">{w.name}</span>
                      <span className="mt-0.5 block font-mono text-[11px] text-ink-3">
                        {last ? `${last.status.replace("-", " ")} · ${relativeTime(new Date(last.startedAt).toISOString())}` : w.writes ? "proposes changes" : "read-only"}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="due-title" className="panel p-5 xl:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="due-title" className="text-base font-semibold text-ink">
              Due next
            </h2>
            <Link href="/tasks" className="btn btn-ghost btn-sm">
              Board <ArrowUpRight />
            </Link>
          </div>
          {loading ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton h-11" />
              ))}
            </div>
          ) : dueSoon.length ? (
            <ul className="divide-y divide-line">
              {dueSoon.map((t) => (
                <DueRow key={t.id} task={t} today={today} />
              ))}
            </ul>
          ) : (
            <p className="py-6 text-sm text-ink-3">Nothing has a due date yet. Add one with “due fri” in the command bar.</p>
          )}
        </section>

        <section aria-labelledby="activity-title" className="panel p-5 xl:col-span-3">
          <h2 id="activity-title" className="mb-3 text-base font-semibold text-ink">
            Activity
          </h2>
          {activityQ.isLoading || !uid ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton h-9" />
              ))}
            </div>
          ) : activityQ.data?.length ? (
            <ol className="relative space-y-3 border-l border-line pl-4">
              {activityQ.data.map((a, i) => (
                <li key={i} className="relative">
                  <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full border border-line-strong bg-surface-1" />
                  <p className="text-sm text-ink">
                    {a.action} <span className="text-ink-2">{a.repo}</span>
                  </p>
                  <p className="font-mono text-[11px] text-ink-3">{a.time}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="py-6 text-sm text-ink-3">New projects and finished tasks will show up here.</p>
          )}
        </section>
      </motion.div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function DueRow({ task, today }: { task: Task; today: Date }) {
  const due = new Date(task.due_date!);
  const days = Math.round((+due - +today) / 86_400_000);
  const when = days < 0 ? `${-days}d late` : days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days}d`;
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className={`chip shrink-0 ${PRIORITY_STYLE[task.priority]}`}>{task.priority}</span>
      <span className="min-w-0 flex-1 truncate text-sm text-ink">{task.title}</span>
      <span className={`shrink-0 font-mono text-xs ${days < 0 ? "text-signal" : "text-ink-3"}`}>{when}</span>
    </li>
  );
}

/** Still frame shown while the 3D chunk loads, or if WebGL is unavailable */
function SceneFallback({ label }: { label: string }) {
  return (
    <div className="relative grid h-full w-full place-items-center overflow-hidden bg-[#0b0909]">
      <div className="absolute inset-0 opacity-60 [background-image:linear-gradient(#2a1514_1px,transparent_1px),linear-gradient(90deg,#2a1514_1px,transparent_1px)] [background-size:24px_24px] [mask-image:radial-gradient(ellipse_at_center,#000_30%,transparent_75%)]" />
      <div className="relative flex items-center gap-2 font-mono text-xs tracking-[0.14em] text-white/60">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#ff3b30]" /> {label}
      </div>
    </div>
  );
}

/** If WebGL fails (old GPU, blocked context) keep the page usable */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <SceneFallback label="3D map unavailable · use the module list" /> : this.props.children;
  }
}
