"use client";

/**
 * CALENDAR: tasks by the day they're due. Today is the red plate. Fill a pad
 * to finish a task, press its name to change it, or drag it to another day.
 * Phones get the same month as a list of the days that hold something.
 */

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";
import { createTask, updateTask } from "@/lib/api/tasks";
import { useMoveTask } from "@/lib/board/tasks";
import { isOverdue, useWorkspace } from "@/lib/board/useWorkspace";
import { useAuthStore } from "@/lib/store/auth-store";
import type { Task } from "@/lib/types/database";
import { useClock } from "@/hooks/useMediaQuery";
import { PageHeader } from "../ui/kit";
import { TaskModal, type TaskFormData } from "../ui/TaskModal";

const pad2 = (n: number) => String(n).padStart(2, "0");
/** Local "2026-12-23", the form due dates are stored in. */
const keyOf = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/** Whole weeks, Monday first, covering a month. */
function monthDays(year: number, month: number) {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const cells = Math.ceil((lead + new Date(year, month + 1, 0).getDate()) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => new Date(year, month, 1 - lead + i));
}

export default function CalendarScreen() {
  const now = useClock();
  const uid = useAuthStore((s) => s.user?.id);
  const qc = useQueryClient();
  const move = useMoveTask();
  const { tasks, projects, open, overdue, loading } = useWorkspace();
  const [offset, setOffset] = useState(0); // months from this one
  const [editing, setEditing] = useState<Task | null>(null);
  const [dragged, setDragged] = useState<Task | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const byDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) {
      if (!t.due_date) continue;
      const day = t.due_date.slice(0, 10);
      map.set(day, [...(map.get(day) ?? []), t]);
    }
    for (const list of map.values()) list.sort((a, b) => Number(a.status === "done") - Number(b.status === "done"));
    return map;
  }, [tasks]);

  if (!now || loading)
    return (
      <div className="page">
        <PageHeader title="CALENDAR" path="Reading your dates…" />
        <div className="skeleton h-[480px]" role="status" aria-label="Loading" />
      </div>
    );

  const today = new Date(now);
  const shown = new Date(today.getFullYear(), today.getMonth() + offset, 1);
  const days = monthDays(shown.getFullYear(), shown.getMonth());
  const monthName = shown.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const undated = open.filter((t) => !t.due_date);
  const weekEnd = keyOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 6));
  const soon = open.filter((t) => t.due_date && t.due_date.slice(0, 10) >= keyOf(today) && t.due_date.slice(0, 10) <= weekEnd).length;
  const summary = `${soon || "Nothing"} due in the next 7 days${overdue.length ? `, ${overdue.length} late` : ""}.`;

  const replace = (task: Task) => qc.setQueryData<Task[]>(["tasks", uid], (old = []) => old.map((t) => (t.id === task.id ? task : t)));

  /** On screen first, put back if the write fails. */
  const reschedule = async (task: Task, day: string | null) => {
    if ((task.due_date?.slice(0, 10) ?? null) === day) return;
    replace({ ...task, due_date: day });
    try {
      replace(await updateTask(task.id, { due_date: day }));
    } catch {
      replace(task);
      toast.error("Couldn't change the date. Try again.");
    }
  };

  const save = async (data: TaskFormData) => {
    if (editing) replace(await updateTask(editing.id, data));
    else if (uid) {
      const created = await createTask({ user_id: uid, ...data });
      qc.setQueryData<Task[]>(["tasks", uid], (old = []) => [...old, created]);
    }
    toast.success(editing ? "Task saved" : "Task created");
  };

  const drop = (day: string | null) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!dragged) return;
      e.preventDefault();
      setOver(day ?? "none");
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      if (dragged) void reschedule(dragged, day);
      setOver(null);
    },
  });

  const item = (task: Task) => (
    <li key={task.id} draggable onDragStart={() => setDragged(task)} onDragEnd={() => (setDragged(null), setOver(null))} className={`flex items-center ${dragged?.id === task.id ? "opacity-40" : ""}`}>
      <button
        type="button"
        onClick={() => void move(task, task.status === "done" ? "todo" : "done", task.status === "done" ? undefined : `Done: ${task.title}`)}
        aria-label={task.status === "done" ? `Reopen “${task.title}”` : `Mark “${task.title}” done`}
        className="-ml-2 grid h-11 w-10 shrink-0 place-items-center md:h-9 md:w-8"
      >
        <span className="pad md:!h-4 md:!w-4" data-filled={task.status === "done"} data-tone={isOverdue(task) ? "signal" : task.status === "done" ? "dim" : undefined} />
      </button>
      <button type="button" onClick={() => setEditing(task)} title={task.title} className={`min-h-11 min-w-0 flex-1 truncate text-left text-[15px] underline-offset-4 hover:underline md:min-h-9 ${task.status === "done" ? "text-ink-3 line-through" : "text-ink"}`}>
        {task.title}
      </button>
    </li>
  );

  return (
    <div className="page">
      <PageHeader
        title="CALENDAR"
        path={summary}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
            <Plus aria-hidden /> New task
          </button>
        }
      />

      <div className="mb-4 flex items-center gap-2">
        <h2 className="mr-auto font-trace text-[25px] leading-tight text-ink" aria-live="polite">
          {monthName}
        </h2>
        {offset !== 0 && (
          <button type="button" className="btn btn-ghost" onClick={() => setOffset(0)}>
            Today
          </button>
        )}
        <button type="button" className="btn btn-secondary btn-icon" aria-label="Previous month" onClick={() => setOffset((o) => o - 1)}>
          <ChevronLeft />
        </button>
        <button type="button" className="btn btn-secondary btn-icon" aria-label="Next month" onClick={() => setOffset((o) => o + 1)}>
          <ChevronRight />
        </button>
      </div>

      {/* Weekday names, for the grid only */}
      <div className="hidden grid-cols-7 pb-2 text-[15px] text-ink-2 md:grid" aria-hidden>
        {days.slice(0, 7).map((d) => (
          <span key={d.getDay()} className="pl-3">
            {d.toLocaleDateString(undefined, { weekday: "short" })}
          </span>
        ))}
      </div>
      <ol data-build className="panel grid md:grid-cols-7 md:gap-px md:!bg-line">
        {days.map((d) => {
          const day = keyOf(d);
          const list = byDay.get(day) ?? [];
          const isToday = day === keyOf(today);
          const outside = d.getMonth() !== shown.getMonth();
          return (
            <li
              key={day}
              {...drop(day)}
              aria-current={isToday ? "date" : undefined}
              className={`min-w-0 px-3 py-2 md:min-h-[118px] ${isToday ? "plate" : "bg-surface-1"} ${
                (list.length === 0 && !isToday) || outside ? "max-md:hidden" : "max-md:border-b max-md:border-line max-md:px-4 max-md:py-3"
              } ${over === day ? "outline-2 -outline-offset-2 outline-gold" : ""}`}
            >
              <time dateTime={day} className={`font-trace text-[21px] leading-none ${outside ? "text-ink-3 opacity-55" : "text-ink"}`}>
                {d.getDate()}
                <span className="ml-2 font-sans text-[15px] text-ink-2 md:sr-only">{d.toLocaleDateString(undefined, { weekday: "long" })}</span>
              </time>
              {list.length > 0 ? <ul className="mt-1.5">{list.map(item)}</ul> : isToday && <p className="mt-2 text-[15px] text-ink-2">Nothing due</p>}
            </li>
          );
        })}
      </ol>

      {(undated.length > 0 || dragged) && (
        <section aria-labelledby="undated" className="mt-9" {...drop(null)}>
          <h2 id="undated" className="font-trace text-[23px] leading-tight text-ink">
            No date yet
          </h2>
          <p className="mt-1 hidden text-ink-2 md:block">Drag one onto a day.</p>
          <ul className={`footprint mt-3 grid gap-x-8 bg-surface-0 px-5 py-3 sm:grid-cols-2 lg:grid-cols-3 ${over === "none" ? "border-gold" : ""}`}>
            {undated.map(item)}
            {!undated.length && <li className="py-2 text-ink-3">Drop here to clear the date</li>}
          </ul>
        </section>
      )}

      <TaskModal
        task={editing}
        isOpen={!!editing || adding}
        mode={editing ? "edit" : "create"}
        onClose={() => {
          setEditing(null);
          setAdding(false);
        }}
        onSave={save}
        projects={projects}
      />
    </div>
  );
}
