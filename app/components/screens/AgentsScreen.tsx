"use client";

/**
 * AUTOMATION: run, watch and approve agent workflows.
 * Left: the agents and past runs. Right: the live run as a timeline of tool
 * calls, its findings, and the changes it proposes (nothing is written until
 * the user approves).
 */

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  CircleDot,
  Info,
  Loader2,
  Play,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { useAuthStore } from "@/lib/store/auth-store";
import { useAgentStore, type AgentRun, type RunStatus } from "@/lib/agent/store";
import { WORKFLOWS, getWorkflow, type AgentStep, type FindingLevel } from "@/lib/agent/workflows";
import { EASE_OUT, PageHeader, enter, relativeTime } from "../ui/kit";

interface AgentsScreenProps {
  onNavigate: (screen: string) => void;
}

/** cls colours the word, dot the pad beside it. Gold waits for you, bright red went wrong. */
const STATUS_COPY: Record<RunStatus, { label: string; cls: string; dot: string }> = {
  running: { label: "Running", cls: "text-ink", dot: "bg-gold animate-pulse" },
  applying: { label: "Applying", cls: "text-ink", dot: "bg-gold animate-pulse" },
  "awaiting-approval": { label: "Needs your OK", cls: "text-ink", dot: "bg-gold" },
  done: { label: "Done", cls: "text-ink-2", dot: "bg-success" },
  failed: { label: "Failed", cls: "text-signal", dot: "bg-signal" },
  discarded: { label: "Discarded", cls: "text-ink-3", dot: "bg-ink-3" },
};

export default function AgentsScreen(props: AgentsScreenProps) {
  // useSearchParams needs a Suspense boundary for static rendering
  return (
    <Suspense>
      <AgentsInner {...props} />
    </Suspense>
  );
}

function AgentsInner({ onNavigate }: AgentsScreenProps) {
  const { user } = useAuthStore();
  const router = useRouter();
  const params = useSearchParams();
  const { runs, activeRunId, start, select, clear } = useAgentStore();
  const started = useRef(false);

  // Deep link: /agents?run=triage starts that agent (unless it just started)
  useEffect(() => {
    const wanted = params.get("run");
    if (!wanted || !user || started.current) return;
    started.current = true;
    const wf = getWorkflow(wanted);
    if (wf) {
      const recent = useAgentStore.getState().runs.find(
        (r) => r.workflowId === wf.id && Date.now() - r.startedAt < 5000,
      );
      if (recent) select(recent.id);
      else void start(wf.id, user.id);
    }
    router.replace("/agents", { scroll: false });
  }, [params, user, start, select, router]);

  const active = runs.find((r) => r.id === activeRunId) ?? null;

  return (
    <div className="page">
      <PageHeader title="AUTOMATION" path="Agents read your workspace and suggest changes. Nothing is written until you say so." />

      <div className="grid gap-4 lg:grid-cols-12 lg:gap-6">
        {/* On phones a live run comes first; with no run, the agent list does. */}
        <motion.section
          aria-label="Current run"
          className={`${active ? "order-1" : "order-2"} lg:order-2 lg:col-span-7 xl:col-span-8`}
          {...enter(0.05)}
        >
          {active ? <RunPanel key={active.id} run={active} userId={user?.id} onNavigate={onNavigate} /> : <HowItWorks />}
        </motion.section>

        <motion.div className={`${active ? "order-2" : "order-1"} space-y-4 lg:order-1 lg:col-span-5 xl:col-span-4`} {...enter(0.1)}>
          <section aria-labelledby="agents-list" className="panel p-2.5">
            <h2 id="agents-list" className="px-3 pb-2 pt-3 font-trace text-[23px] leading-tight text-ink">
              Agents
            </h2>
            <ul>
              {WORKFLOWS.map((w) => {
                const live = runs.find((r) => r.workflowId === w.id && (r.status === "running" || r.status === "applying"));
                return (
                  <li key={w.id}>
                    <div className="flex items-center gap-3 rounded-[var(--radius-sm)] px-3 py-2.5 transition-colors hover:bg-surface-2">
                      <w.icon className="h-5 w-5 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-ink">{w.name}</p>
                        <p className="line-clamp-2 text-[15px] leading-snug text-ink-2">
                          {w.blurb}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm shrink-0"
                        disabled={!user || !!live}
                        onClick={() => user && start(w.id, user.id)}
                        aria-label={`Run ${w.name}`}
                      >
                        {live ? <Loader2 className="animate-spin" /> : <Play />}
                        <span className="hidden sm:inline">{live ? "Running" : "Run"}</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {runs.length > 0 && (
            <section aria-labelledby="history" className="panel p-2.5">
              <div className="flex items-center justify-between px-3 pb-1 pt-2.5">
                <h2 id="history" className="font-trace text-[23px] leading-tight text-ink">
                  Recent runs
                </h2>
                <button type="button" className="btn btn-ghost btn-sm -my-1" onClick={clear} aria-label="Clear run history">
                  <Trash2 />
                </button>
              </div>
              <ul>
                {runs.slice(0, 6).map((r) => {
                  const wf = getWorkflow(r.workflowId)!;
                  const s = STATUS_COPY[r.status];
                  return (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => select(r.id)}
                        aria-current={r.id === activeRunId}
                        className={`flex min-h-11 w-full items-center gap-3 rounded-[var(--radius-sm)] px-3 py-2 text-left transition-colors ${
                          r.id === activeRunId ? "bg-surface-3" : "hover:bg-surface-2"
                        }`}
                      >
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${s.dot}`} aria-hidden />
                        <span className="min-w-0 flex-1 truncate text-ink">{wf.name}</span>
                        <span className="sr-only">{s.label}</span>
                        <span className="shrink-0 text-[15px] text-ink-3">
                          {relativeTime(new Date(r.startedAt).toISOString())}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </motion.div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Run panel                                                                  */
/* -------------------------------------------------------------------------- */

function RunPanel({ run, userId, onNavigate }: { run: AgentRun; userId?: string; onNavigate: (s: string) => void }) {
  const wf = getWorkflow(run.workflowId)!;
  const { toggleAction, apply, discard, start } = useAgentStore();
  const queryClient = useQueryClient();
  const status = STATUS_COPY[run.status];
  const selected = run.actions.filter((a) => a.selected).length;
  const elapsed = useElapsed(run);
  const done = run.status !== "running";

  return (
    <div className="panel-raised overflow-hidden">
      {/* Header */}
      <div className="plate flex flex-wrap items-center gap-4 px-5 py-4">
        <wf.icon className="h-6 w-6 shrink-0" strokeWidth={1.75} aria-hidden />
        <div className="min-w-[10rem] flex-1">
          <h2 className="truncate font-trace text-[23px] leading-tight">{wf.name}</h2>
          <p className="truncate text-[15px] text-plate-ink-2">
            {elapsed}
          </p>
        </div>
        {/* Status + rerun wrap onto their own row on narrow screens */}
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-2.5 whitespace-nowrap font-semibold" role="status" aria-live="polite">
            {run.status === "running" || run.status === "applying" ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <span className={`h-2.5 w-2.5 rounded-full ${status.dot}`} aria-hidden />
            )}
            {status.label}
          </span>
          {done && userId && (
            <button type="button" className="btn btn-ghost btn-sm whitespace-nowrap" onClick={() => start(run.workflowId, userId)}>
              <RotateCcw /> Run again
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        {/* Timeline of tool calls */}
        <div className="border-b border-line p-5 md:border-b-0 md:border-r">
          <h3 className="mb-4 font-semibold text-ink">Steps</h3>
          <ol className="relative">
            {run.steps.map((s, i) => (
              <StepRow key={s.id} step={s} last={i === run.steps.length - 1} />
            ))}
          </ol>
        </div>

        {/* Result */}
        <div className="min-w-0 p-5">
          {run.status === "running" ? (
            <div className="space-y-3" aria-hidden>
              <div className="skeleton h-4 w-3/4" />
              <div className="skeleton h-4 w-1/2" />
              <div className="mt-6 grid grid-cols-3 gap-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="skeleton h-16" />
                ))}
              </div>
            </div>
          ) : (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE_OUT }}>
              {run.error && (
                <p className="mb-4 flex items-start gap-2 rounded-[var(--radius-sm)] border border-signal/30 bg-signal-soft p-3 text-ink">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-signal" /> {run.error}
                </p>
              )}
              {run.summary && <p className="text-[17px] leading-relaxed text-ink">{run.summary}</p>}

              {run.metrics.length > 0 && (
<dl className="mt-5 flex flex-wrap gap-x-9 gap-y-3">
                  {run.metrics.map((m) => (
                    <div key={m.label} className="flex flex-col-reverse">
                      <dt className="text-[15px] text-ink-2">{m.label}</dt>
                      <dd className="font-trace text-[28px] leading-tight text-ink">{m.value}</dd>
                    </div>
                  ))}
                </dl>
              )}

              {run.findings.length > 0 && (
                <div className="mt-5">
                  <h3 className="mb-2 font-semibold text-ink">Findings</h3>
                  <ul className="space-y-1.5">
                    {run.findings.map((f, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <FindingIcon level={f.level} />
                        {f.href ? (
                          <Link href={f.href} className="min-w-0 text-ink-2 underline-offset-4 hover:text-ink hover:underline">
                            {f.text}
                          </Link>
                        ) : (
                          <span className="min-w-0 text-ink-2">{f.text}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {run.applied !== undefined && (
                <p className="mt-5 flex items-center gap-2 text-ink">
                  <ShieldCheck className="h-4 w-4 text-[var(--success)]" />
                  Applied {run.applied} change{run.applied === 1 ? "" : "s"}.
                  <button type="button" className="text-signal underline-offset-4 hover:underline" onClick={() => onNavigate("tasks")}>
                    Open the board
                  </button>
                </p>
              )}
            </motion.div>
          )}
        </div>
      </div>

      {/* Proposed changes + approval */}
      <AnimatePresence initial={false}>
        {run.status === "awaiting-approval" && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
            className="overflow-hidden border-t border-line bg-surface-0"
          >
            <fieldset className="p-5">
              <legend className="mb-3 font-semibold text-ink">
                {selected} of {run.actions.length} changes selected
              </legend>
              <ul className="space-y-1.5">
                {run.actions.map((a) => (
                  <li key={a.id}>
                    <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-[var(--radius-sm)] border border-line bg-surface-1 p-3 transition-colors hover:border-line-strong has-[:checked]:border-gold">
                      <input
                        type="checkbox"
                        checked={a.selected}
                        onChange={() => toggleAction(run.id, a.id)}
                        className="peer sr-only"
                      />
                      <span className="pad mt-1 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold" data-filled={a.selected} aria-hidden />
                      <span className="min-w-0">
                        <span className="block font-semibold text-ink">{a.title}</span>
                        <span className="block text-[15px] text-ink-2">{a.reason}</span>
                      </span>
                      <span className="chip ml-auto shrink-0">{a.kind === "create_task" ? "New task" : "Edit"}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
                <button type="button" className="btn btn-ghost" onClick={() => discard(run.id)}>
                  <X /> Discard
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!selected || !userId}
                  onClick={async () => {
                    if (!userId) return;
                    await apply(run.id, userId);
                    queryClient.invalidateQueries({ queryKey: ["tasks", userId] });
                  }}
                >
                  <Check /> Apply {selected} change{selected === 1 ? "" : "s"}
                </button>
              </div>
            </fieldset>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function StepRow({ step, last }: { step: AgentStep; last: boolean }) {
  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      {!last && (
        <span className="absolute left-[9px] top-6 bottom-0 w-px overflow-hidden bg-line" aria-hidden>
          {step.status === "running" && (
            <span className="absolute inset-x-0 top-0 h-1/3 bg-signal [animation:travel_1.2s_var(--ease-in-out)_infinite]" />
          )}
        </span>
      )}
      <span className="relative mt-0.5 grid h-[19px] w-[19px] shrink-0 place-items-center">
                <span
          className={`grid h-[19px] w-[19px] place-items-center rounded-full border ${
            step.status === "done"
              ? "border-gold bg-gold text-gold-ink"
              : step.status === "failed"
                ? "border-transparent bg-signal text-signal-ink"
                : step.status === "running"
                  ? "border-signal bg-surface-1"
                  : "border-line-strong bg-surface-1"
          }`}
        >
          {step.status === "done" ? (
            <Check className="h-3 w-3" strokeWidth={3} />
          ) : step.status === "failed" ? (
            <X className="h-3 w-3" strokeWidth={3} />
          ) : step.status === "running" ? (
            <span className="h-1.5 w-1.5 rounded-full bg-signal" />
          ) : null}
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <p className={`${step.status === "pending" ? "text-ink-3" : "text-ink"}`}>{step.label}</p>
{step.detail && <p className="mt-0.5 text-[15px] text-ink-2">{step.detail}</p>}
      </div>
    </li>
  );
}

function FindingIcon({ level }: { level: FindingLevel }) {
  if (level === "risk") return <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-signal" aria-label="Risk" />;
  if (level === "warn") return <CircleDot className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" aria-label="Warning" />;
  return <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" aria-label="Note" />;
}

function useElapsed(run: AgentRun) {
  const [now, setNow] = useState(() => Date.now());
  const live = run.status === "running" || run.status === "applying";
  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [live]);
  const end = live ? now : run.finishedAt ?? now;
  const s = Math.max(0, (end - run.startedAt) / 1000);
  return live ? `${s.toFixed(1)}s so far` : `${s.toFixed(1)}s, ${relativeTime(new Date(run.startedAt).toISOString())}`;
}

/* -------------------------------------------------------------------------- */
/* Nothing running: the loop every agent follows, drawn as one trace           */
/* -------------------------------------------------------------------------- */

function HowItWorks() {
  const steps = ["Read", "Think", "Suggest", "You approve", "Write"];
  return (
    <div className="panel p-6 sm:p-9">
      <h2 className="font-trace text-[clamp(1.5rem,1.1rem+1.4vw,2.125rem)] leading-tight text-ink">Pick an agent to start</h2>
      <p className="mt-2 max-w-[52ch] text-[17px] text-ink-2">Each one works the same way, and stops at the fourth step until you say yes.</p>
      <ol className="relative mt-9 flex flex-col gap-5 sm:flex-row sm:gap-0">
        <span className="absolute bottom-3 left-[7px] top-3 w-0.5 bg-line-strong sm:inset-x-[10%] sm:bottom-auto sm:top-[8px] sm:h-0.5 sm:w-auto" aria-hidden />
        {steps.map((step, i) => (
          <li key={step} className={`relative flex items-center gap-4 sm:flex-1 sm:flex-col sm:gap-3 ${i === 3 ? "font-semibold text-ink" : "text-ink-2"}`}>
            <span className="pad" data-filled={i === 3} aria-hidden />
            {step}
          </li>
        ))}
      </ol>
      <p className="mt-9 text-ink-2">
        You can also press <span className="kbd">⌘K</span> and type “what’s overdue”.
      </p>
    </div>
  );
}
