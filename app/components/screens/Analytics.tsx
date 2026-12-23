"use client";

/**
 * ANALYTICS: how the work is going, from your own tasks. The red plate holds
 * a logic-analyser trace of what got finished each week; below it every task
 * is one pad, sorted by project and stage, so a clogged stage is a crowd.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { AnalyticsIcon } from "../ui/icons";
import { EmptyState, PageHeader } from "../ui/kit";
import { isOverdue, useWorkspace } from "@/lib/board/useWorkspace";
import { useClock } from "@/hooks/useMediaQuery";
import type { Task, TaskStatus } from "@/lib/types/database";

const WEEKS = 8;
const WEEK_MS = 7 * 86_400_000;
const STAGES: { id: TaskStatus; label: string }[] = [
  { id: "todo", label: "To do" },
  { id: "in-progress", label: "In progress" },
  { id: "review", label: "Review" },
  { id: "done", label: "Done" },
];

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Monday 00:00 of the week a moment falls in. */
function weekStart(at: number) {
  const d = new Date(at);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

export default function Analytics() {
  const { tasks, projects, open, overdue, loading } = useWorkspace();
  const now = useClock();

  const weeks = useMemo(() => {
    if (!now) return [];
    const current = weekStart(now);
    return Array.from({ length: WEEKS }, (_, i) => {
      // Rounded back to a Monday, so a clock change can't shift a week
      const from = weekStart(current - (WEEKS - 1 - i) * WEEK_MS + WEEK_MS / 14);
      const done = tasks.filter((t) => t.completed_at && weekStart(new Date(t.completed_at).getTime()) === from);
      return { from, done };
    });
  }, [tasks, now]);

  const finished = weeks.reduce((n, w) => n + w.done.length, 0);
  const summary = loading
    ? "Reading your tasks…"
    : tasks.length === 0
      ? "How much gets finished, week by week."
      : `${count(finished, "task")} finished in the last ${WEEKS} weeks. ${open.length} still open${overdue.length ? `, ${overdue.length} of them late` : ""}.`;

  const rows = useMemo(() => {
    const byProject = projects.map((p) => ({ id: p.id, title: p.title, tasks: tasks.filter((t) => t.project_id === p.id) }));
    const loose = tasks.filter((t) => !projects.some((p) => p.id === t.project_id));
    return [...byProject, { id: "none", title: "No project", tasks: loose }].filter((r) => r.tasks.length);
  }, [projects, tasks]);

  return (
    <div className="page">
      <PageHeader title="ANALYTICS" path={summary} />
      {loading ? (
        <div className="skeleton h-[340px]" role="status" aria-label="Loading" />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={AnalyticsIcon}
          title="Nothing to measure yet"
          body="Finish a few tasks and the weeks draw themselves here."
          action={
            <Link href="/tasks" className="btn btn-primary">
              Go to tasks
            </Link>
          }
        />
      ) : (
        <>
          {weeks.length > 0 && <Weeks weeks={weeks} />}
          <section aria-labelledby="where" data-build className="panel mt-8 p-5 sm:p-7">
            <h2 id="where" className="font-trace text-[23px] leading-tight text-ink">
              Where the work sits
            </h2>
            <p className="mt-1.5 text-ink-2">One pad for each task. Bright ones are late.</p>
            <div className="mt-6">
              <table className="w-full table-fixed border-collapse">
                <thead>
                  <tr className="text-left align-bottom text-[14px] leading-tight text-ink-2 sm:text-[15px]">
                    <th className="w-[29%] pb-3 sm:w-[26%] font-medium">Project</th>
                    {STAGES.map((s) => (
                      <th key={s.id} className="pb-3 pr-1 font-medium">
                        {s.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-t border-line">
                      <th scope="row" className="truncate py-4 pr-4 text-left font-semibold text-ink">
                        {row.title}
                      </th>
                      {STAGES.map((s) => (
                        <Pads key={s.id} tasks={row.tasks.filter((t) => t.status === s.id)} />
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

/** One cell: a pad per task, with the number in words for screen readers. */
function Pads({ tasks }: { tasks: Task[] }) {
  const late = tasks.filter(isOverdue).length;
  return (
    <td className="py-4 pr-3 align-middle">
      <span className="sr-only">{late ? `${tasks.length}, ${late} late` : tasks.length}</span>
      <span className="flex flex-wrap gap-1.5" aria-hidden>
        {tasks.map((t) => (
          <span key={t.id} title={t.title} className="pad" data-filled={t.status === "done" || isOverdue(t)} data-tone={isOverdue(t) ? "signal" : t.status === "done" ? "dim" : undefined} />
        ))}
      </span>
    </td>
  );
}

interface Week {
  from: number;
  done: Task[];
}

/** The trace: one level per week, stepping up and down like a digital signal. */
function Weeks({ weeks }: { weeks: Week[] }) {
  const [picked, setPicked] = useState(weeks.length - 1);
  const top = Math.max(3, ...weeks.map((w) => w.done.length));
  const y = (n: number) => 100 - (n / top) * 100;
  const path = weeks.map((w, i) => `${i ? "V" : "M0 "}${y(w.done.length)}H${i + 1}`).join("");
  const week = weeks[Math.min(picked, weeks.length - 1)];
  const day = (at: number) => new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const name = (i: number) => (i === weeks.length - 1 ? "This week" : i === weeks.length - 2 ? "Last week" : `Week of ${day(weeks[i].from)}`);

  return (
    <section aria-labelledby="weeks" data-build className="plate px-5 pb-6 pt-6 sm:px-8 sm:pt-7">
      <h2 id="weeks" className="font-trace text-[23px] leading-tight">
        Finished each week
      </h2>
      <div className="relative mt-7 h-[190px] sm:h-[230px]">
        {/* Only the ground line and the ceiling: every level is labelled on its week */}
        <svg viewBox={`0 0 ${WEEKS} 100`} preserveAspectRatio="none" className="absolute inset-x-0 bottom-9 top-6 h-[calc(100%-60px)] w-full overflow-visible" fill="none" aria-hidden>
          <path d={`M0 100H${WEEKS}`} stroke="var(--plate-line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <path d={`${path}V100H0Z`} fill="var(--plate-2)" />
          <path d={path} stroke="var(--plate-ink)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="absolute inset-0 flex">
          {weeks.map((w, i) => (
            <button
              key={w.from}
              type="button"
              onClick={() => setPicked(i)}
              onPointerEnter={(e) => e.pointerType === "mouse" && setPicked(i)}
              onFocus={() => setPicked(i)}
              aria-pressed={i === picked}
              aria-label={`${name(i)}, ${count(w.done.length, "task")} finished`}
              className="relative min-w-0 flex-1"
            >
              <span className="absolute inset-x-0 bottom-9 top-6" aria-hidden>
                <span
                  className={`pad absolute left-1/2 -translate-x-1/2 -translate-y-1/2 !transition-none ${i === picked ? "!h-5 !w-5" : ""}`}
                  data-filled={i === picked}
                  style={{ top: `${y(w.done.length)}%` }}
                />
              </span>
              <span className={`absolute bottom-0 left-1/2 -translate-x-1/2 whitespace-nowrap text-[15px] ${i === picked ? "font-semibold text-plate-ink" : "text-plate-ink-2"} ${(weeks.length - 1 - i) % 2 ? "max-sm:hidden" : ""}`} aria-hidden>
                {day(w.from)}
              </span>
            </button>
          ))}
        </div>
      </div>
      {/* Two lines are kept free so the page never moves while you point along */}
      <p className="mt-5 min-h-[3.2em] max-w-[80ch] text-[17px] leading-relaxed" aria-live="polite">
        <strong className="font-semibold">
          {name(Math.min(picked, weeks.length - 1))}: {week.done.length || "nothing"} finished.
        </strong>{" "}
        <span className="text-plate-ink-2">
          {week.done
            .slice(0, 4)
            .map((t) => t.title)
            .join(", ")}
          {week.done.length > 4 && ` and ${week.done.length - 4} more`}
        </span>
      </p>
    </section>
  );
}
