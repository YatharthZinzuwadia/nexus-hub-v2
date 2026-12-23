"use client";

/**
 * TASK BOARD — four columns, drag between them on desktop, swipe between them
 * on phones (scroll-snap). Shares the ["tasks", uid] query cache with the
 * dashboard and agents so every screen agrees on the numbers.
 */

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckSquare,
  Clock,
  Edit3,
  MoreHorizontal,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/lib/store/auth-store";
import { createTask, deleteTask, getTasks, updateTask, updateTaskStatus } from "@/lib/api/tasks";
import type { Task, TaskPriority, TaskStatus } from "@/lib/types/database";
import { TaskModal, type TaskFormData } from "../ui/TaskModal";
import { ConfirmDialog, EmptyState, Menu, PageHeader, PRIORITY_STYLE, StatTile } from "../ui/kit";

interface TaskManagerProps {
  onNavigate: (screen: string) => void;
}

const COLUMNS: { id: TaskStatus; label: string }[] = [
  { id: "todo", label: "To do" },
  { id: "in-progress", label: "In progress" },
  { id: "review", label: "Review" },
  { id: "done", label: "Done" },
];

const PRIORITY_ORDER: Record<TaskPriority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the route passes onNavigate to every screen
export default function TaskManager(_props: TaskManagerProps) {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const key = ["tasks", user?.id];
  const { data: tasks = [], isLoading } = useQuery({
    queryKey: key,
    queryFn: () => getTasks(user!.id),
    enabled: !!user,
  });

  const [query, setQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<"all" | "focus">("all");
  const [modal, setModal] = useState<{ mode: "create" | "edit"; task: Task | null; status?: TaskStatus } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Task | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropCol, setDropCol] = useState<TaskStatus | null>(null);

  const setTasks = (fn: (t: Task[]) => Task[]) => qc.setQueryData<Task[]>(key, (old = []) => fn(old));

  /* ---- derived ---------------------------------------------------------- */
  const today = startOfToday();
  const isOverdue = (t: Task) => t.status !== "done" && !!t.due_date && new Date(t.due_date) < today;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks.filter(
      (t) =>
        (!q || t.title.toLowerCase().includes(q) || t.tags.some((tag) => tag.includes(q))) &&
        (priorityFilter === "all" || t.priority === "urgent" || t.priority === "high" || isOverdue(t)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const handleMove = async (task: Task, status: TaskStatus) => {
    if (task.status === status) return;
    // Optimistic: move first, roll back if the write fails
    setTasks((t) => t.map((x) => (x.id === task.id ? { ...x, status } : x)));
    try {
      const updated = await updateTaskStatus(task.id, status);
      setTasks((t) => t.map((x) => (x.id === task.id ? updated : x)));
    } catch {
      setTasks((t) => t.map((x) => (x.id === task.id ? task : x)));
      toast.error("Couldn't move the task. Try again.");
    }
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

  return (
    <div className="page">
      <PageHeader
        title="TASK_MANAGER"
        path="workflow_engine · drag cards between columns"
        actions={
          <>
            <label className="relative block w-full sm:w-56">
              <span className="sr-only">Search tasks</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search or #tag"
                className="field h-10 pl-9"
              />
            </label>
            <button
              type="button"
              className={`btn ${priorityFilter === "focus" ? "btn-primary" : "btn-secondary"}`}
              aria-pressed={priorityFilter === "focus"}
              onClick={() => setPriorityFilter((f) => (f === "focus" ? "all" : "focus"))}
              title="Only high-priority and overdue tasks"
            >
              <AlertTriangle /> Focus
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setModal({ mode: "create", task: null })}>
              <Plus /> New task
            </button>
          </>
        }
      />

      <section aria-label="Task numbers" className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatTile label="Total tasks" value={tasks.length} loading={isLoading} />
        <StatTile label="In progress" value={byStatus["in-progress"].length} loading={isLoading} />
        <StatTile label="Overdue" value={overdue.length} accent={overdue.length > 0} loading={isLoading} />
        <StatTile label="Completed" value={tasks.length - open.length} loading={isLoading} />
      </section>

      {!isLoading && tasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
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
          className="-mx-[var(--gutter)] flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-[var(--gutter)] px-[var(--gutter)] pb-2 no-scrollbar md:mx-0 md:grid md:snap-none md:grid-cols-2 md:gap-4 md:overflow-visible md:px-0 xl:grid-cols-4"
        >
          {COLUMNS.map((col) => {
            const items = byStatus[col.id];
            const isDrop = dropCol === col.id && dragId !== null;
            return (
              <section
                key={col.id}
                data-build
                aria-labelledby={`col-${col.id}`}
                className={`flex w-[min(86vw,360px)] shrink-0 snap-start flex-col rounded-[var(--radius-md)] border p-3 transition-colors md:w-auto ${
                  isDrop ? "border-signal/50 bg-signal-soft" : "border-line bg-surface-1/60"
                }`}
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
                  if (task) void handleMove(task, col.id);
                  setDragId(null);
                  setDropCol(null);
                }}
              >
                <header className="mb-3 flex items-center gap-2 px-1">
                  <span
                    className={`status-dot ${
                      col.id === "done" ? "bg-success" : col.id === "review" ? "bg-[var(--warning)]" : col.id === "in-progress" ? "bg-signal" : "bg-ink-3"
                    }`}
                  />
                  <h2 id={`col-${col.id}`} className="font-mono text-xs font-medium uppercase tracking-[0.12em] text-ink">
                    {col.label}
                  </h2>
                  <span className="font-mono text-xs text-ink-3">{items.length}</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon btn-sm ml-auto"
                    aria-label={`Add task to ${col.label}`}
                    onClick={() => setModal({ mode: "create", task: null, status: col.id })}
                  >
                    <Plus />
                  </button>
                </header>

                <ul className="flex min-h-24 flex-1 flex-col gap-2">
                  {isLoading
                    ? [0, 1].map((i) => <li key={i} className="skeleton h-24" />)
                    : items.map((task) => (
                        <TaskCard
                          key={task.id}
                          task={task}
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
                  {!isLoading && items.length === 0 && (
                    <li className="grid flex-1 place-items-center rounded-[var(--radius-sm)] border border-dashed border-line px-4 py-6 text-center text-xs text-ink-3">
                      {query || priorityFilter !== "all" ? "Nothing matches" : "Drop a card here"}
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
      />
      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete this task?"
        body={
          <>
            <span className="text-ink">“{confirmDelete?.title}”</span> will be removed for good.
          </>
        }
        onConfirm={handleDelete}
        onClose={() => setConfirmDelete(null)}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */

export function TaskCard({
  task,
  overdue,
  dragging,
  onDragStart,
  onDragEnd,
  onEdit,
  onMove,
  onDelete,
}: {
  task: Task;
  overdue: boolean;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onEdit: () => void;
  onMove: (s: TaskStatus) => void;
  onDelete: () => void;
}) {
  const due = task.due_date
    ? new Date(task.due_date).toLocaleDateString(undefined, { month: "short", day: "numeric" })
    : null;

  return (
    <li
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={`spot group rounded-[var(--radius-sm)] border bg-[linear-gradient(180deg,var(--panel-top),transparent_60px),var(--surface-1)] shadow-[inset_0_1px_0_var(--panel-top)] transition-[border-color,opacity,transform] duration-150 hover:border-line-strong ${
        dragging ? "scale-[0.98] opacity-40" : ""
      } ${overdue ? "border-signal/35" : "border-line"} cursor-grab active:cursor-grabbing`}
    >
      {/* Whole card opens the editor; the menu sits above it */}
      <button type="button" onClick={onEdit} className="block w-full p-3 pr-11 text-left" aria-label={`Edit ${task.title}`}>
        <span className={`block text-sm leading-snug ${task.status === "done" ? "text-ink-3 line-through decoration-line-strong" : "text-ink"}`}>
          {task.title}
        </span>
        {task.description && <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-ink-3">{task.description}</span>}
        <span className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className={`chip capitalize ${PRIORITY_STYLE[task.priority]}`}>{task.priority}</span>
          {due && (
            <span className={`chip ${overdue ? "border-signal/35 text-signal" : ""}`}>
              <Clock className="h-3 w-3" /> {due}
            </span>
          )}
          {task.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="chip border-transparent bg-transparent px-1 text-ink-3">
              #{tag}
            </span>
          ))}
        </span>
      </button>
      <div className="reveal-on-hover absolute right-1.5 top-1.5">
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
    </li>
  );
}
