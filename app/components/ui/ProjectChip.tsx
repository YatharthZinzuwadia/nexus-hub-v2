"use client";

/**
 * PROJECT CHIP: a project drawn as a chip whose pins are its tasks.
 *
 * Copper pin = open task, bright pin = late, filled dim pin = done, outline =
 * nothing connected. So a glance across the tray shows which project is busy
 * and which one needs you. Point at a pin and the line under the name says
 * which task it is.
 *
 * Pins are numbered like a real chip's: from the cut corner, down the left
 * side and then anticlockwise.
 */

import { useState, type CSSProperties } from "react";
import { dueText } from "@/lib/board/tasks";
import { isOverdue } from "@/lib/board/useWorkspace";
import type { Project, Task } from "@/lib/types/database";

export const STATUS_WORD: Record<string, string> = {
  active: "Live",
  wip: "In progress",
  completed: "Finished",
  archived: "Archived",
};

/** Late first, then open, then done: the order pins fill in. */
const pinOrder = (t: Task) => (isOverdue(t) ? 0 : t.status === "done" ? 2 : 1);

/** "3 open, 1 late" and friends, for the etched line and the tray. */
export function pinSummary(tasks: Task[]) {
  if (!tasks.length) return "No tasks yet";
  const open = tasks.filter((t) => t.status !== "done").length;
  const late = tasks.filter(isOverdue).length;
  if (!open) return `All ${tasks.length} done`;
  return `${open} open${late ? `, ${late} late` : ""}`;
}

interface ProjectChipProps {
  project: Project;
  tasks: Task[];
  size?: "sm" | "lg";
}

export function ProjectChip({ project, tasks, size = "sm" }: ProjectChipProps) {
  const [pointed, setPointed] = useState<Task | null>(null);
  const sorted = [...tasks].sort((a, b) => pinOrder(a) - pinOrder(b));

  // Every side gets the same number of pins, enough for all the tasks
  const sides = { v: size === "lg" ? 7 : 5, h: size === "lg" ? 11 : 9 };
  while (2 * (sides.v + sides.h) < sorted.length) {
    sides.v++;
    sides.h += 2;
  }
  const total = 2 * (sides.v + sides.h);
  const pin = (n: number) => {
    const task: Task | undefined = sorted[n];
    const tone = !task
      ? "bg-transparent border border-[var(--pin-idle)]"
      : isOverdue(task)
        ? "bg-[var(--late)]"
        : task.status === "done"
          ? "bg-[var(--pin-idle)]"
          : "[background:var(--metal)]";
    return (
      <span
        key={n}
        onPointerEnter={() => setPointed(task ?? null)}
        className="chip-pin grid shrink-0 place-items-center"
        style={{ "--n": n / total } as CSSProperties}
      >
        <span className={`block h-full w-full rounded-[1px] ${tone}`} />
      </span>
    );
  };
  const range = (from: number, count: number) => Array.from({ length: count }, (_, i) => from + i);
  const left = range(0, sides.v);
  const bottom = range(sides.v, sides.h);
  const right = range(sides.v + sides.h, sides.v).reverse();
  const top = range(2 * sides.v + sides.h, sides.h).reverse();

  const pointedWhen = pointed && pointed.status !== "done" ? dueText(pointed) : null;

  return (
    <div className={`project-chip ${size === "lg" ? "project-chip-lg" : ""}`} onPointerLeave={() => setPointed(null)}>
      <div className="chip-side chip-side-h">{top.map(pin)}</div>
      <div className="flex">
        <div className="chip-side chip-side-v">{left.map(pin)}</div>
        <div className="chip-body">
          <span className={`line-clamp-2 head leading-[1.12] ${size === "lg" ? "text-[clamp(1.5rem,1rem+1.5vw,2.125rem)]" : "text-[21px]"}`}>
            {project.title}
          </span>
          <span className="block truncate text-[14.5px] text-[var(--chip-ink-2)]">{project.tags?.join(", ") || project.language}</span>
          <span className="mt-auto flex items-baseline justify-between gap-3 text-[14.5px]">
            <span className="truncate font-semibold">{pointed ? pointed.title : pinSummary(tasks)}</span>
            <span className="shrink-0 text-[var(--chip-ink-2)]">
              {pointed ? (pointed.status === "done" ? "Done" : pointedWhen) : (STATUS_WORD[project.status] ?? project.status)}
            </span>
          </span>
        </div>
        <div className="chip-side chip-side-v">{right.map(pin)}</div>
      </div>
      <div className="chip-side chip-side-h">{bottom.map(pin)}</div>
    </div>
  );
}
