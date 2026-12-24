"use client";

/**
 * DASHBOARD: the 3D board is the page, edge to edge. Over it: one sentence
 * that says how things stand, and the red plate with what to do next. Every
 * chip on the board is a screen; picking one flies into it.
 *
 * Phones get the same three things stacked: the sentence, the board, the plate.
 * First visit of a session: the agent swarm assembles the page.
 */

import { Component, useEffect, useMemo, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Pause, Play, RotateCcw } from "lucide-react";
import { useAuthStore } from "@/lib/store/auth-store";
import { useUIStore } from "@/lib/store/ui-store";
import { useAutomations } from "@/lib/automation/hooks";
import { formatSize, isOverdue, useWorkspace } from "@/lib/board/useWorkspace";
import { dueText, nextUp, useMoveTask } from "@/lib/board/tasks";
import type { BoardModule, SceneInset } from "../3d/MotherboardScene";
import { SearchIcon } from "../ui/icons";
import { Headline } from "../ui/Headline";
import { useBoardMotion } from "@/hooks/useBoardMotion";
import { useIsClient, useMediaQuery, usePhone } from "@/hooks/useMediaQuery";
import type { Task } from "@/lib/types/database";

const MotherboardScene = dynamic(() => import("../3d/MotherboardScene"), { ssr: false });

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

/** Tasks on the plate. The rest are one click away. */
const ON_PLATE = 5;

// Kept outside the component: the scene re-fits the camera when these change
const INSET_WIDE: SceneInset = { top: 150, right: 372, bottom: 20, left: 118 };
const INSET_DESK: SceneInset = { top: 170, right: 0, bottom: 20, left: 110 };
const INSET_PHONE: SceneInset = { top: 34, right: 0, bottom: 0, left: 0 };

export default function MainDashboard({ onNavigate }: MainDashboardProps) {
  const user = useAuthStore((s) => s.user);
  const isClient = useIsClient();
  const { automations, waiting } = useAutomations();
  const switchedOn = automations.filter((a) => a.is_active).length;
  const phone = usePhone();
  const wide = useMediaQuery("(min-width: 1180px)");
  const [hovered, setHovered] = useState<string | null>(null);
  const board = useBoardMotion();
  // Has the user turned or zoomed the board, and how often they asked for the start view
  const [moved, setMoved] = useState(false);
  const [home, setHome] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const { tasks, projects, open, overdue, activeProjects, storage, loading, storageLoading } = useWorkspace();

  /** Each chip carries its own live number. */
  const modules = useMemo(() => {
    const dueSoon = open.filter((t) => t.due_date && !isOverdue(t)).length;
    const values: Record<string, Partial<BoardModule>> = {
      files: { value: storageLoading ? undefined : `${formatSize(storage)} used` },
      copilot: { value: "Ask a question" },
      projects: { value: loading ? undefined : `${activeProjects.length} active` },
      tasks: { value: loading ? undefined : overdue.length ? `${overdue.length} overdue` : `${open.length} open`, alert: overdue.length > 0 },
      analytics: { value: loading ? undefined : `${tasks.length - open.length} done` },
      automation: { value: waiting.length ? `${waiting.length} to approve` : switchedOn ? `${switchedOn} on` : "Set one up", status: switchedOn ? "processing" : "online" },
      calendar: { value: loading ? undefined : `${dueSoon} coming up` },
      config: { value: "Board colour" },
    };
    return BASE_MODULES.map((m) => ({ ...m, ...values[m.id] }));
  }, [open, overdue, activeProjects, tasks, storage, waiting.length, switchedOn, loading, storageLoading]);

  const name =
    (user?.user_metadata?.name as string | undefined)?.split(" ")[0] ||
    (user?.is_anonymous ? "Guest" : user?.email?.split("@")[0]) ||
    "Developer";

  /** Everything laid over the board steps aside while the camera dives. */
  const overlay = `transition-opacity duration-300 ${leaving ? "opacity-0" : ""}`;

  return (
    <div className="page max-w-none md:flex md:min-h-[calc(100dvh-92px)] md:flex-col">
      <header className={`pointer-events-none relative z-10 flex items-start justify-between gap-8 ${overlay}`}>
        <div className="min-w-0" data-build>
          <h1 data-trace-target className="w-fit text-[clamp(1.75rem,0.95rem+2.9vw,3.25rem)] leading-[1.12] text-ink">
            <Headline draw quietUntil={2}>{`Welcome back, ${name}`}</Headline>
          </h1>
          <p className="pointer-events-auto mt-2.5 max-w-[44ch] text-[17px] text-ink-2 sm:text-[19px]">
            <Standing loading={loading} open={open.length} overdue={overdue.length} active={activeProjects.length} projects={projects.length} />
          </p>
        </div>
        <div className="pointer-events-auto hidden shrink-0 items-center gap-5 md:flex" data-build>
          <SearchButton />
          {isClient && <Clock />}
        </div>
      </header>

      <section
        aria-label="System map"
        data-stage
        className="relative -mx-[var(--gutter)] mt-3 h-[min(54svh,460px)] sm:h-[58svh] max-md:[mask-image:linear-gradient(transparent,#000_9%,#000_91%,transparent)] md:fixed md:inset-0 md:mx-0 md:mt-0 md:h-auto"
      >
        <SceneBoundary>
          <MotherboardScene
            modules={modules}
            onNavigate={onNavigate}
            onDive={() => setLeaving(true)}
            onMoved={setMoved}
            home={home}
            hoveredModule={hovered}
            setHoveredModule={setHovered}
            compact={phone}
            motion={board.moving ? "on" : "off"}
            inset={wide ? INSET_WIDE : phone ? INSET_PHONE : INSET_DESK}
          />
        </SceneBoundary>
        {/* Phones: right corner, reset to the left of play. Wider: left corner, the other way round */}
        <div className={`absolute bottom-2 right-3 flex flex-row-reverse gap-2 md:bottom-5 md:left-[126px] md:right-auto md:flex-row ${overlay}`}>
          {/* A still board looks broken if nothing says why, so then the button spells it out */}
          <button
            type="button"
            onClick={board.toggle}
            className={`btn ${board.moving ? "btn-ghost btn-icon" : "btn-secondary"}`}
            aria-label={board.moving ? "Pause motion" : undefined}
          >
            {board.moving ? <Pause /> : <Play />}
            {!board.moving && "Resume motion"}
          </button>
          {moved && (
            <button type="button" onClick={() => setHome((n) => n + 1)} className="btn btn-ghost btn-icon" aria-label="Reset the view of the board">
              <RotateCcw />
            </button>
          )}
        </div>
        {/* Keyboard and screen-reader route to every module on the board */}
        <nav aria-label="System map modules" className="sr-only">
          <ul>
            {modules.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => onNavigate(m.screen)} onFocus={() => setHovered(m.id)} onBlur={() => setHovered(null)}>
                  {m.label}
                  {m.value && `, ${m.value}`}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </section>

      <div className={`relative z-10 mt-5 md:mt-auto md:w-[348px] md:self-end md:pt-[52dvh] xl:pt-6 ${overlay}`}>
        <NextUp tasks={open} loading={loading} />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/** How things stand, as one sentence whose numbers are links. */
function Standing({
  loading,
  open,
  overdue,
  active,
  projects,
}: {
  loading: boolean;
  open: number;
  overdue: number;
  active: number;
  projects: number;
}) {
  const link = "font-semibold text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-gold";
  if (loading) return <>Reading your workspace…</>;
  if (!open && !projects) return <>Nothing on the board yet. Pick a chip to get going.</>;
  return (
    <>
      <Link href="/tasks" className={link}>
        {open} open {open === 1 ? "task" : "tasks"}
      </Link>
      {overdue > 0 && (
        <>
          , <span className="font-semibold text-signal">{overdue} of them late</span>,
        </>
      )}{" "}
      across{" "}
      <Link href="/projects" className={link}>
        {active} active {active === 1 ? "project" : "projects"}
      </Link>
      .
    </>
  );
}

/** The red plate: what to do next, with pads you can fill right here. */
function NextUp({ tasks, loading }: { tasks: Task[]; loading: boolean }) {
  const move = useMoveTask();
  // A finished task keeps its place for a moment, so you see the pad fill
  const [finishing, setFinishing] = useState<Task[]>([]);
  const queue = nextUp([...tasks, ...finishing.filter((f) => !tasks.some((t) => t.id === f.id))]);
  const shown = queue.slice(0, ON_PLATE);

  const finish = (task: Task) => {
    setFinishing((f) => [...f, task]);
    void move(task, "done", `Done: ${task.title}`);
    window.setTimeout(() => setFinishing((f) => f.filter((t) => t.id !== task.id)), 900);
  };

  return (
    <section aria-labelledby="next-title" className="plate px-5 pb-3 pt-5 shadow-[var(--elevation-3)]" data-build>
      <h2 id="next-title" className="head text-[20px] leading-tight">
        Next up
      </h2>
      {loading ? (
        <div className="mt-4 space-y-3 pb-3" role="status" aria-label="Loading tasks">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-10" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <>
          <p className="mt-2 text-plate-ink-2">No open tasks. Add one and it will wait here for you.</p>
          <Link href="/tasks" className="btn btn-primary my-4">
            Add a task
          </Link>
        </>
      ) : (
        <>
          <ul className="mt-2.5">
            {shown.map((task) => {
              const done = finishing.some((f) => f.id === task.id);
              const late = isOverdue(task);
              const when = dueText(task);
              return (
                <li key={task.id} className="flex items-center border-t border-line first:border-t-0">
                  <button
                    type="button"
                    onClick={() => finish(task)}
                    disabled={done}
                    className="-ml-3 grid h-14 w-12 shrink-0 place-items-center"
                    aria-label={`Mark “${task.title}” done`}
                  >
                    <span className={`pad ${done ? "solder-flash" : ""}`} data-filled={done} />
                  </button>
                  <div className="min-w-0 flex-1 py-2.5">
                    <p className={`truncate text-[16px] font-semibold leading-snug ${done ? "text-plate-ink-2 line-through" : ""}`}>{task.title}</p>
                    {when && <p className={`text-[14.5px] leading-snug ${late ? "font-semibold text-gold" : "text-plate-ink-2"}`}>{when}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
          <Link href="/tasks" className="flex h-12 items-center border-t border-line text-[15px] font-semibold underline-offset-4 hover:underline">
            {queue.length > ON_PLATE ? `All ${tasks.length} open tasks` : "Open the task board"}
          </Link>
        </>
      )}
    </section>
  );
}

function SearchButton() {
  const openCommand = useUIStore((s) => s.openCommand);
  return (
    <button
      type="button"
      onClick={() => openCommand()}
      className="flex h-11 w-56 items-center gap-2.5 rounded-[var(--radius-sm)] border border-line-strong bg-surface-1 px-3 text-left text-[15px] text-ink-2 transition-colors hover:border-ink-3 hover:text-ink"
    >
      <SearchIcon width={18} height={18} />
      <span className="flex-1">Search or run</span>
      <span className="font-mono text-[13px] text-ink-3">⌘K</span>
    </button>
  );
}

/** Isolated so the tick never re-renders the dashboard. */
function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <time dateTime={now.toISOString()} className="block text-right head text-ink">
      <span className="block whitespace-nowrap text-[26px] leading-none">
        {now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false })}
      </span>
      <span className="mt-1.5 block whitespace-nowrap font-sans text-[14.5px] leading-none text-ink-2">
        {now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}
      </span>
    </time>
  );
}

/** If WebGL fails (old GPU, blocked context) the drawn board stays and the rail works. */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <p className="grid h-full place-items-center px-6 text-center text-ink-2 md:pl-32">
        The 3D board can&apos;t run on this device. The menu still goes everywhere.
      </p>
    );
  }
}
