"use client";

import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { updateTaskStatus } from "@/lib/api/tasks";
import { useAuthStore } from "@/lib/store/auth-store";
import type { Task, TaskPriority, TaskStatus } from "@/lib/types/database";
import { isOverdue } from "./useWorkspace";

export const PRIORITY_ORDER: Record<TaskPriority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

/** What to do next: late first, then the nearest date, then what matters most. */
export function nextUp(open: Task[]): Task[] {
  const due = (t: Task) => (t.due_date ? new Date(t.due_date).getTime() : Infinity);
  return [...open].sort(
    (a, b) =>
      Number(isOverdue(b)) - Number(isOverdue(a)) ||
      due(a) - due(b) ||
      PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority],
  );
}

/** "3 days late", "Due today", "Fri 26 Dec": the date as you'd say it. */
export function dueText(task: Task): string | null {
  if (!task.due_date) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${task.due_date.slice(0, 10)}T00:00:00`);
  const days = Math.round((due.getTime() - today.getTime()) / 86_400_000);
  if (task.status !== "done") {
    if (days < 0) return days === -1 ? "1 day late" : `${-days} days late`;
    if (days === 0) return "Due today";
    if (days === 1) return "Due tomorrow";
  }
  return due.toLocaleDateString(undefined, days > 0 && days < 7 ? { weekday: "long" } : { day: "numeric", month: "short" });
}

/**
 * Moves a task to another stage: on screen first, rolled back if the write
 * fails. Returns the function; `undo` offers a way back in the toast.
 */
export function useMoveTask() {
  const qc = useQueryClient();
  const uid = useAuthStore((s) => s.user?.id);
  return useCallback(
    async function move(task: Task, status: TaskStatus, undo?: string) {
      if (task.status === status) return;
      const replace = (next: Task) =>
        qc.setQueryData<Task[]>(["tasks", uid], (old = []) => old.map((t) => (t.id === next.id ? next : t)));
      replace({ ...task, status });
      try {
        const updated = await updateTaskStatus(task.id, status);
        replace(updated);
        if (undo) toast.success(undo, { action: { label: "Undo", onClick: () => void move(updated, task.status) } });
      } catch {
        replace(task);
        toast.error("Couldn't move the task. Try again.");
      }
    },
    [qc, uid],
  );
}
