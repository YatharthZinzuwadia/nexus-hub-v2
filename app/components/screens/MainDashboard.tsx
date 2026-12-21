"use client";

/**
 * DASHBOARD — the original NexusHub control room, decluttered:
 * a greeting with the live clock, four real readouts, and the 3D system map
 * as the whole stage. Everything else lives one click away (rail, ⌘K, or a
 * chip on the board).
 *
 * First visit of a session: the agent swarm assembles the page.
 */

import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import { Activity, CheckSquare, FolderGit2, HardDrive, Pause, Play, Search } from "lucide-react";
import { useAuthStore } from "@/lib/store/auth-store";
import { useUIStore } from "@/lib/store/ui-store";
import { useAgentStore } from "@/lib/agent/store";
import { getTasks } from "@/lib/api/tasks";
import { getProjects } from "@/lib/api/projects";
import { getStorageQuota } from "@/lib/api/files";
import type { BoardModule } from "../3d/MotherboardScene";
import { DecryptText, StatTile } from "../ui/kit";
import { useAgentSwarm } from "../effects/AgentSwarm";
import { useIsClient, usePhone } from "@/hooks/useMediaQuery";

const MotherboardScene = dynamic(() => import("../3d/MotherboardScene"), {
  ssr: false,
  loading: () => <SceneFallback label="BOOTING_SYSTEM_MAP" />,
});

interface MainDashboardProps {
  onNavigate: (screen: string) => void;
}

/** The original board: same modules, same places. */
const BASE_MODULES: BoardModule[] = [
  { id: "files", label: "File Storage", screen: "files", status: "online", position: { x: 15, y: 15 } },
  { id: "copilot", label: "AI Co-Pilot", screen: "copilot", status: "processing", position: { x: 50, y: 50 } },
  { id: "projects", label: "Projects Hub", screen: "projects", status: "online", position: { x: 85, y: 18 } },
  { id: "tasks", label: "Task Manager", screen: "tasks", status: "online", position: { x: 20, y: 45 } },
  { id: "analytics", label: "Analytics", screen: "analytics", status: "online", position: { x: 50, y: 12 } },
  { id: "automation", label: "Automation", screen: "agents", status: "processing", position: { x: 80, y: 48 } },
  { id: "calendar", label: "Calendar", screen: "calendar", status: "online", position: { x: 25, y: 75 } },
  { id: "config", label: "System Config", screen: "config", status: "idle", position: { x: 75, y: 78 } },
];

const fmtBytes = (b: number) => {
  if (!b) return "0 B";
  const u = ["B", "KB", "MB", "GB"];
  const i = Math.min(u.length - 1, Math.floor(Math.log(b) / Math.log(1024)));
  return `${(b / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
};

export default function MainDashboard({ onNavigate }: MainDashboardProps) {
  const { user } = useAuthStore();
  const isClient = useIsClient();
  const openCommand = useUIStore((s) => s.openCommand);
  const agentLive = useAgentStore((s) => s.runs.some((r) => r.status === "running" || r.status === "applying"));
  const phone = usePhone();
  const [hovered, setHovered] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useAgentSwarm(rootRef, isClient);

  const uid = user?.id;
  const tasksQ = useQuery({ queryKey: ["tasks", uid], queryFn: () => getTasks(uid!), enabled: !!uid });
  const projectsQ = useQuery({ queryKey: ["projects", uid], queryFn: () => getProjects(uid!), enabled: !!uid });
  const storageQ = useQuery({ queryKey: ["storage-quota", uid], queryFn: () => getStorageQuota(uid!), enabled: !!uid });

  const tasks = tasksQ.data ?? [];
  const projects = projectsQ.data ?? [];
  const loading = !uid || tasksQ.isLoading || projectsQ.isLoading;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const open = tasks.filter((t) => t.status !== "done");
  const overdue = open.filter((t) => t.due_date && new Date(t.due_date) < today);
  const inProgress = tasks.filter((t) => t.status === "in-progress");
  const liveProjects = projects.filter((p) => p.status === "active");

  const modules = useMemo(
    () =>
      BASE_MODULES.map((m) =>
        m.id === "automation" ? { ...m, status: (agentLive ? "processing" : "online") as BoardModule["status"] } : m,
      ),
    [agentLive],
  );

  const name =
    (user?.user_metadata?.name as string | undefined)?.split(" ")[0] ||
    (user?.is_anonymous ? "Guest" : user?.email?.split("@")[0]) ||
    "Developer";

  const status = loading
    ? "Reading your workspace…"
    : overdue.length
      ? `${overdue.length} overdue task${overdue.length === 1 ? "" : "s"} need attention.`
      : "All systems operational.";

  return (
    <div ref={rootRef} className="page">
      {/* Header: greeting left, search + clock right */}
      <header className="mb-6 flex flex-col gap-4 md:mb-8 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0" data-swarm="text">
          <h1 className="text-[28px] font-medium leading-tight tracking-tight text-ink sm:text-4xl">
            Welcome back, <span className="text-signal">{name}</span>
          </h1>
          <p className="mt-1.5 text-[15px] text-ink-2">{status}</p>
        </div>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => openCommand()}
            data-swarm
            className="hidden h-10 w-64 items-center gap-2.5 rounded-[var(--radius-sm)] border border-line bg-surface-1/80 px-3 text-left text-ink-3 transition-colors hover:border-line-strong hover:text-ink-2 md:flex"
          >
            <Search className="h-4 w-4" />
            <span className="flex-1 font-mono text-[13px]">Search or run…</span>
            <span className="kbd">⌘K</span>
          </button>
          {isClient && <Clock />}
        </div>
      </header>

      {/* Four real readouts */}
      <section aria-label="Workspace readouts" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <div data-swarm>
          <StatTile label="Open tasks" icon={CheckSquare} value={open.length} accent={overdue.length > 0} loading={loading} />
        </div>
        <div data-swarm>
          <StatTile label="In progress" icon={Activity} value={inProgress.length} loading={loading} />
        </div>
        <div data-swarm>
          <StatTile label="Live projects" icon={FolderGit2} value={`${liveProjects.length}/${projects.length}`} loading={loading} />
        </div>
        <div data-swarm>
          <StatTile label="Storage" icon={HardDrive} value={fmtBytes(storageQ.data?.used_bytes ?? 0)} loading={storageQ.isLoading} />
        </div>
      </section>

      {/* System map: the stage */}
      <section aria-labelledby="map-title" className="mt-8">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="map-title" className="font-mono text-base tracking-tight text-ink sm:text-lg">
            <DecryptText text="SYSTEM_MAP" />
          </h2>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-2 font-mono text-xs text-success sm:flex">
              <Activity className="h-3.5 w-3.5" />
              {phone ? "Tap a module to open it" : "Click a module to open it · drag to orbit"}
            </span>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="btn btn-ghost btn-icon btn-sm"
              aria-pressed={paused}
              aria-label={paused ? "Resume motion" : "Pause motion"}
            >
              {paused ? <Play /> : <Pause />}
            </button>
          </div>
        </div>
        <div
          data-swarm
          className="relative h-[min(62dvh,380px)] overflow-hidden rounded-[var(--radius-md)] border border-white/5 sm:h-[480px] md:h-[clamp(460px,calc(100dvh-330px),880px)]"
        >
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
        {/* Keyboard and screen-reader route to every module on the board */}
        <nav aria-label="System map modules" className="sr-only">
          <ul>
            {modules.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => onNavigate(m.screen)} onFocus={() => setHovered(m.id)} onBlur={() => setHovered(null)}>
                  {m.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </section>
    </div>
  );
}

/** Isolated so the 1s tick never re-renders the dashboard. */
function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="font-mono md:text-right" data-swarm="text">
      <div className="text-2xl tabular-nums leading-none text-ink">
        {now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", second: "2-digit" })}
      </div>
      <div className="mt-1.5 text-xs tabular-nums text-ink-3">
        {now.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
      </div>
    </div>
  );
}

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
    return this.state.failed ? <SceneFallback label="3D_MAP_UNAVAILABLE · use the rail to navigate" /> : this.props.children;
  }
}
