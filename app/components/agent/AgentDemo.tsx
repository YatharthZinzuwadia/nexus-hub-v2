"use client";

/**
 * A self-playing preview of the Agents screen for the signed-out pages:
 * steps tick through once, the proposals slide in, then it rests (replayable).
 * Same visual language as the real run panel, sample data only.
 */

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, ListChecks, RotateCcw } from "lucide-react";

const STEPS = [
  { label: "Read every task on the board", tool: "tasks.list", detail: "24 tasks · 17 open" },
  { label: "Check due dates against today", tool: "analyze.deadlines", detail: "3 overdue" },
  { label: "Look for work that stopped moving", tool: "analyze.staleness", detail: "2 stalled" },
  { label: "Draft fixes for review", tool: "plan.actions", detail: "5 proposed changes" },
];

const PROPOSALS = [
  { title: "Raise “Write the case study” to urgent", reason: "Due 2 days ago", on: true },
  { title: "Tag “Fix CSV import” as stalled", reason: "In review for 9 days", on: true },
  { title: "Give “Renew TLS cert” a due date", reason: "High priority, no date", on: false },
];

export default function AgentDemo() {
  const reduce = useReducedMotion();
  const [tickState, setTick] = useState(0);
  let tick = tickState; // 0..STEPS.length (done)
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const timers = STEPS.map((_, i) => window.setTimeout(() => setTick(i + 1), 700 + i * 650));
    return () => timers.forEach(clearTimeout);
  }, [run, reduce]);

  // Reduced motion shows the finished run as a still.
  if (reduce) tick = STEPS.length;
  const finished = tick >= STEPS.length;

  return (
    <div className="panel-raised overflow-hidden text-left" aria-label="Preview of an agent run">
      {/* window chrome */}
      <div className="flex items-center gap-2 border-b border-line bg-surface-2/60 px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-signal" />
        <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
        <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
        <span className="ml-2 truncate font-mono text-[11px] text-ink-3">nexushub ~/agents/triage</span>
        <button
          type="button"
          onClick={() => {
            setTick(0);
            setRun((r) => r + 1);
          }}
          className="btn btn-ghost btn-icon btn-sm ml-auto -my-1"
          aria-label="Replay preview"
        >
          <RotateCcw />
        </button>
      </div>

      <div className="flex items-center gap-3 px-4 pb-1 pt-4 sm:px-5">
        <span className="grid h-8 w-8 place-items-center rounded-[var(--radius-sm)] bg-signal-soft text-signal">
          <ListChecks className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">Triage my board</p>
          <p className="font-mono text-[11px] text-ink-3">{finished ? "finished · needs your OK" : "running…"}</p>
        </div>
      </div>

      <ol className="px-4 pt-3 sm:px-5">
        {STEPS.map((s, i) => {
          const state = i < tick ? "done" : i === tick ? "running" : "pending";
          return (
            <li key={s.label} className="relative flex gap-3 pb-3.5">
              {i < STEPS.length - 1 && <span className="absolute left-[8px] top-5 bottom-0 w-px bg-line" aria-hidden />}
              <span
                className={`relative mt-0.5 grid h-[17px] w-[17px] shrink-0 place-items-center rounded-full border transition-colors duration-300 ${
                  state === "done"
                    ? "border-transparent bg-[var(--success)] text-surface-0"
                    : state === "running"
                      ? "border-signal bg-surface-1"
                      : "border-line-strong bg-surface-1"
                }`}
              >
                {state === "done" && <Check className="h-2.5 w-2.5" strokeWidth={3.5} />}
                {state === "running" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-signal" />}
              </span>
              <div className="min-w-0">
                <p className={`text-[13px] transition-colors ${state === "pending" ? "text-ink-3" : "text-ink"}`}>{s.label}</p>
                <p className="truncate font-mono text-[10.5px] text-ink-3">
                  <span className="text-ink-2">{s.tool}</span>
                  {state === "done" && <span> → {s.detail}</span>}
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="border-t border-line bg-surface-0/40 px-4 py-3.5 sm:px-5">
        <AnimatePresence mode="wait">
          {finished ? (
            <motion.ul
              key="proposals"
              className="space-y-1.5"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
            >
              {PROPOSALS.map((p) => (
                <li key={p.title} className="flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-line bg-surface-1 px-3 py-2">
                  <span
                    className={`mt-0.5 grid h-3.5 w-3.5 shrink-0 place-items-center rounded-[3px] border ${
                      p.on ? "border-signal bg-signal text-signal-ink" : "border-line-strong"
                    }`}
                  >
                    {p.on && <Check className="h-2.5 w-2.5" strokeWidth={3.5} />}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[12.5px] text-ink">{p.title}</span>
                    <span className="block text-[11px] text-ink-3">{p.reason}</span>
                  </span>
                </li>
              ))}
              <li className="flex justify-end pt-1.5">
                <span className="btn btn-primary btn-sm pointer-events-none">
                  <Check /> Apply 2 changes
                </span>
              </li>
            </motion.ul>
          ) : (
            <motion.p key="wait" className="py-2 font-mono text-[11px] text-ink-3" exit={{ opacity: 0 }}>
              Nothing is written until you approve.
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
