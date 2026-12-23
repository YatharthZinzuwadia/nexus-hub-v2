"use client";

/**
 * TASK BOARD: four stages on one bus. Each column is a trace running down
 * from its stage, and every task is tapped off it by a solder pad. The pad is
 * the state: it fills as the task moves along, and pressing it finishes the
 * task. Drag between columns on desktop, swipe between them on phones.
 * Shares the ["tasks", uid] cache, so every screen agrees on the numbers.
 */

import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRightLeft, Edit3, MoreHorizontal, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/lib/store/auth-store";
import { createTask, deleteTask, getTasks, updateTask } from "@/lib/api/tasks";
import { getProjects } from "@/lib/api/projects";
import { dueText, PRIORITY_ORDER, useMoveTask } from "@/lib/board/tasks";
import { isOverdue } from "@/lib/board/useWorkspace";
import type { Task, TaskStatus } from "@/lib/types/database";
import { TaskModal, type TaskFormData } from "../ui/TaskModal";
import { ConfirmDialog, EmptyState, Menu, PageHeader } from "../ui/kit";
import { TasksIcon } from "../ui/icons";

interface TaskManagerProps {
  onNavigate: (screen: string) => void;
}

const COLUMNS: { id: TaskStatus; label: string }[] = [
  { id: "todo", label: "To do" },
  { id: "in-progress", label: "In progress" },
  { id: "review", label: "Review" },
  { id: "done", label: "Done" },
];

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the route passes onNavigate to every screen
export default function TaskManager(_props: TaskManagerProps) {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const key = ["tasks", user?.id];
  const { data: tasks = [], isPending: isLoading } = useQuery({
    queryKey: key,
    queryFn: () => getTasks(user!.id),
    enabled: !!user,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ["projects", user?.id],
    queryFn: () => getProjects(user!.id),
    enabled: !!user,
  });
  const moveTask = useMoveTask();

  const [query, setQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<"all" | "focus">("all");
  const [modal, setModal] = useState<{ mode: "create" | "edit"; task: Task | null; status?: TaskStatus } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Task | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropCol, setDropCol] = useState<TaskStatus | null>(null);

  const setTasks = (fn: (t: Task[]) => Task[]) => qc.setQueryData<Task[]>(key, (old = []) => fn(old));

  /* ---- derived ---------------------------------------------------------- */
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks.filter(
      (t) =>
        (!q || t.title.toLowerCase().includes(q) || t.tags.some((tag) => tag.includes(q))) &&
        (priorityFilter === "all" || t.priority === "urgent" || t.priority === "high" || isOverdue(t)),
    );
  }, [tasks, query, priorityFilter]);

  const byStatus = useMemo(() => {
    const map = Object.fromEntries(COLUMNS.map((c) => [c.id, [] as Task[]])) as Record<TaskStatus, Task[]>;
    for (const t of visible) map[t.status]?.push(t);
    for (const c of COLUMNS) {
      map[c.id].sort((a, b) =>
        c.id === "done"
          ? +new Date(b.updated_at) - +new Date(a.updated_at)
          : PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || (a.position ?? 0) - (b.position ?? 0),
      );
    }
    return map;
  }, [visible]);

  const open = tasks.filter((t) => t.status !== "done");
  const overdue = tasks.filter(isOverdue);

  /* ---- mutations -------------------------------------------------------- */
  const handleSave = async (data: TaskFormData) => {
    if (!user || !modal) return;
    if (modal.mode === "create") {
      const created = await createTask({ user_id: user.id, ...data });
      setTasks((t) => [...t, created]);
      toast.success("Task created");
    } else if (modal.task) {
      const updated = await updateTask(modal.task.id, data);
      setTasks((t) => t.map((x) => (x.id === updated.id ? updated : x)));
      toast.success("Task saved");
    }
  };

  const bus = useRef<HTMLDivElement>(null);
  const handleMove = (task: Task, status: TaskStatus) => {
    if (task.status === status) return;
    // Current runs along the bus from the old stage to the new one
    const at = (id: TaskStatus) => `${COLUMNS.findIndex((c) => c.id === id) * 25}%`;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      bus.current?.animate(
        [
          { left: at(task.status), opacity: 1 },
          { left: at(status), opacity: 1, offset: 0.85 },
          { left: at(status), opacity: 0 },
        ],
        { duration: 620, easing: "cubic-bezier(0.77, 0, 0.175, 1)" },
      );
    void moveTask(task, status);
  };

  const handleDelete = async () => {
    const task = confirmDelete;
    if (!task) return;
    setConfirmDelete(null);
    setTasks((t) => t.filter((x) => x.id !== task.id));
    try {
      await deleteTask(task.id);
      toast.success("Task deleted");
    } catch {
      setTasks((t) => [...t, task]);
      toast.error("Couldn't delete the task.");
    }
  };

  const summary = isLoading
    ? "Reading your tasks…"
    : tasks.length === 0
      ? "Nothing here yet."
      : `${open.length} open, ${overdue.length ? `${overdue.length} late` : "none late"}, ${tasks.length - open.length} done.`;
  const filtered = Boolean(query) || priorityFilter !== "all";

  return (
    <div className="page">
      <PageHeader
        title="TASK_MANAGER"
        path={summary}
        actions={
          <>
            <label className="relative block w-full sm:w-56">
              <span className="sr-only">Search tasks</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search or #tag" className="field pl-9" />
            </label>
            <button
              type="button"
              className="btn btn-secondary"
              aria-pressed={priorityFilter === "focus"}
              onClick={() => setPriorityFilter((f) => (f === "focus" ? "all" : "focus"))}
              title="Show only late, urgent and high-priority tasks"
            >
              <span className="pad !h-3.5 !w-3.5 !border-2" data-filled={priorityFilter === "focus"} /> Focus
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setModal({ mode: "create", task: null })}>
              <Plus /> New task
            </button>
          </>
        }
      />

      {!isLoading && tasks.length === 0 ? (
        <EmptyState
          icon={TasksIcon}
          title="No tasks yet"
          body="Add your first one here, or press ⌘K anywhere and type “new task Ship demo !high due fri”."
          action={
            <button type="button" className="btn btn-primary" onClick={() => setModal({ mode: "create", task: null })}>
              <Plus /> New task
            </button>
          }
        />
      ) : (
        <div
          // Phones: one swipeable column at a time with the next one peeking in
          className="no-scrollbar -mx-[var(--gutter)] flex snap-x snap-mandatory overflow-x-auto scroll-px-[var(--gutter)] px-[var(--gutter)] pb-2 md:mx-0 md:grid md:snap-none md:grid-cols-2 md:gap-y-10 md:overflow-visible md:px-0 xl:relative xl:grid-cols-4"
        >
          {/* The pulse that runs along the bus when a task changes stage */}
          <span
            ref={bus}
            className="pointer-events-none absolute left-0 top-[17px] z-10 hidden h-1.5 w-9 -translate-x-2 bg-gold opacity-0 xl:block"
            aria-hidden
          />
          {COLUMNS.map((col, c) => {
            const items = byStatus[col.id];
            const isDrop = dropCol === col.id && dragId !== null;
            const wire = isDrop ? "bg-gold" : "bg-line-strong";
            return (
              <section
                key={col.id}
                data-build
                aria-labelledby={`col-${col.id}`}
                className="relative flex w-[min(86vw,360px)] shrink-0 snap-start flex-col pr-5 md:w-auto"
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropCol(col.id);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropCol(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const task = tasks.find((t) => t.id === dragId);
                  if (task) handleMove(task, col.id);
                  setDragId(null);
                  setDropCol(null);
                }}
              >
                {/* The bus to the next stage, and this stage's own trace */}
                {c < COLUMNS.length - 1 && (
                  <span className={`absolute left-[9px] right-0 top-[19px] h-0.5 bg-line-strong ${c === 1 ? "md:max-xl:hidden" : ""}`} aria-hidden />
                )}
                <span className={`absolute bottom-3 left-[8px] top-5 w-0.5 transition-colors ${wire}`} aria-hidden />

                <header className="relative mb-4 flex h-10 items-center">
                  <span className={`pad transition-colors ${isDrop ? "" : "!border-ink-3"}`} data-filled={isDrop} aria-hidden />
                  <h2 id={`col-${col.id}`} className="ml-2.5 bg-surface-0 px-2 font-trace text-[21px] leading-none text-ink">
                    {col.label} {!isLoading && <span className="text-ink-3">{items.length}</span>}
                  </h2>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon btn-sm ml-auto bg-surface-0"
                    aria-label={`Add task to ${col.label}`}
                    onClick={() => setModal({ mode: "create", task: null, status: col.id })}
                  >
                    <Plus />
                  </button>
                </header>

                <ul className="flex min-h-24 flex-1 flex-col gap-3 pb-6">
                  {isLoading
                    ? [0, 1].map((i) => <li key={i} className="skeleton ml-9 h-24" />)
                    : items.map((task) => (
                        <TaskCard
                          key={task.id}
                          task={task}
                          project={projects.find((p) => p.id === task.project_id)?.title}
                          overdue={isOverdue(task)}
                          dragging={dragId === task.id}
                          onDragStart={() => setDragId(task.id)}
                          onDragEnd={() => {
                            setDragId(null);
                            setDropCol(null);
                          }}
                          onEdit={() => setModal({ mode: "edit", task })}
                          onMove={(s) => handleMove(task, s)}
                          onDelete={() => setConfirmDelete(task)}
                        />
                      ))}
                  {!isLoading && (items.length === 0 || isDrop) && (
                    <li className={`footprint ml-9 grid min-h-20 place-items-center bg-surface-0 px-4 text-center ${isDrop ? "border-gold text-ink" : "text-ink-3"}`}>
                      {isDrop ? "Move here" : filtered ? "Nothing matches" : "Empty"}
                    </li>
                  )}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      <TaskModal
        task={modal?.task ?? null}
        isOpen={!!modal}
        onClose={() => setModal(null)}
        onSave={handleSave}
        mode={modal?.mode ?? "create"}
        defaultStatus={modal?.status}
        projects={projects}
      />
      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete this task?"
        body={
          <>
            <span className="font-semibold text-ink">“{confirmDelete?.title}”</span> will be removed for good.
          </>
        }
        onConfirm={handleDelete}
        onClose={() => setConfirmDelete(null)}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/** How full the pad is at each stage. Done is solid. */
const PAD_FILL: Record<TaskStatus, string> = {
  todo: "",
  "in-progress": "linear-gradient(0deg, var(--pad) 38%, transparent 38%)",
  review: "linear-gradient(0deg, var(--pad) 68%, transparent 68%)",
  done: "",
};

export function TaskCard({
  task,
  project,
  overdue,
  dragging,
  onDragStart,
  onDragEnd,
  onEdit,
  onMove,
  onDelete,
}: {
  task: Task;
  /** Name of the project it belongs to */
  project?: string;
  overdue: boolean;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onEdit: () => void;
  onMove: (s: TaskStatus) => void;
  onDelete: () => void;
}) {
  const done = task.status === "done";
  const due = dueText(task);
  const loud = !done && (task.priority === "urgent" || task.priority === "high");

  return (
    <li
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={`group relative flex cursor-grab transition-opacity duration-150 active:cursor-grabbing ${dragging ? "opacity-40" : ""}`}
    >
      {/* The tap: a pad on the trace and a short lead into the card */}
      <button
        type="button"
        onClick={() => onMove(done ? "todo" : "done")}
        aria-pressed={done}
        aria-label={`“${task.title}” done`}
        title={done ? "Put it back on the board" : "Mark as done"}
        className="relative -ml-3 flex w-12 shrink-0 items-start pl-3 pt-[15px]"
      >
        <span className="absolute left-[30px] right-0 top-[23px] h-0.5 bg-line-strong" aria-hidden />
        <span
          key={task.status}
          className="pad relative solder-flash"
          data-filled={done}
          data-tone={overdue ? "signal" : done ? "dim" : undefined}
          style={{ "--pad": overdue ? "var(--late)" : "var(--gold)", backgroundImage: PAD_FILL[task.status] } as React.CSSProperties}
        />
      </button>

      <div className="cut spot relative min-w-0 flex-1 border border-line bg-surface-1 transition-colors [--cut:9px] group-hover:border-line-strong">
        {/* The whole card opens the editor; the menu sits above it */}
        <button type="button" onClick={onEdit} className="block w-full py-3 pl-4 pr-11 text-left" aria-label={`Edit ${task.title}`}>
          <span className={`block font-semibold leading-snug ${done ? "text-ink-3 line-through decoration-line-strong" : "text-ink"}`}>{task.title}</span>
          {task.description && <span className="mt-1 line-clamp-2 block text-[15px] leading-snug text-ink-2">{task.description}</span>}
          <span className="mt-1.5 flex flex-wrap gap-x-3 text-[14.5px] leading-relaxed text-ink-2">
            {due && !done && <span className={overdue ? "font-semibold text-signal" : ""}>{due}</span>}
            {loud && <span className={`capitalize ${task.priority === "urgent" ? "font-semibold text-signal" : "text-warning"}`}>{task.priority}</span>}
            {project && <span>{project}</span>}
            {task.tags.slice(0, 2).map((tag) => (
              <span key={tag} className="text-ink-3">
                #{tag}
              </span>
            ))}
          </span>
        </button>
        <div className="reveal-on-hover absolute right-1.5 top-1.5 z-10">
          <Menu
            label={`Actions for ${task.title}`}
            trigger={<MoreHorizontal />}
            items={[
              { label: "Edit", icon: Edit3, onSelect: onEdit },
              "divider",
              ...COLUMNS.filter((c) => c.id !== task.status).map((c) => ({
                label: `Move to ${c.label}`,
                icon: ArrowRightLeft,
                onSelect: () => onMove(c.id),
              })),
              "divider",
              { label: "Delete", icon: Trash2, onSelect: onDelete, danger: true },
            ]}
          />
        </div>
      </div>
    </li>
  );
}
