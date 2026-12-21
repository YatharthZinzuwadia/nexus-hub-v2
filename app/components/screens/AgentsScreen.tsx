"use client";

/**
 * AGENTS — run, watch and approve agent workflows.
 * Left: the agents and past runs. Right: the live run as a timeline of tool
 * calls, its findings, and the changes it proposes (nothing is written until
 * the user approves).
 */

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowUpRight,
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

const STATUS_COPY: Record<RunStatus, { label: string; cls: string }> = {
  running: { label: "Running", cls: "text-signal border-signal/30 bg-signal-soft" },
  applying: { label: "Applying", cls: "text-signal border-signal/30 bg-signal-soft" },
  "awaiting-approval": { label: "Needs your OK", cls: "text-[var(--warning)] border-[color-mix(in_oklch,var(--warning)_35%,transparent)] bg-[color-mix(in_oklch,var(--warning)_10%,transparent)]" },
  done: { label: "Done", cls: "text-[var(--success)] border-[color-mix(in_oklch,var(--success)_35%,transparent)] bg-[color-mix(in_oklch,var(--success)_10%,transparent)]" },
  failed: { label: "Failed", cls: "text-signal border-signal/30 bg-signal-soft" },
  discarded: { label: "Discarded", cls: "text-ink-3 border-line bg-surface-2" },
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
      <PageHeader
        eyebrow="05 · Agents"
        title="Agents"
        description="Small agents that read your workspace, explain what they found, and change nothing until you approve it."
      />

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
          <section aria-labelledby="agents-list" className="panel p-2">
            <h2 id="agents-list" className="eyebrow px-3 pb-2 pt-3">
              Agents
            </h2>
            <ul className="space-y-1">
              {WORKFLOWS.map((w) => {
                const live = runs.find((r) => r.workflowId === w.id && (r.status === "running" || r.status === "applying"));
                return (
                  <li key={w.id}>
                    <div className="group flex items-start gap-3 rounded-[var(--radius-sm)] p-3 transition-colors hover:bg-surface-2">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-sm)] border border-line bg-surface-2 text-signal">
                        <w.icon className="h-4 w-4" strokeWidth={1.75} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-ink">{w.name}</p>
                        <p className="mt-0.5 text-[13px] leading-snug text-ink-2">{w.blurb}</p>
                        <p className="mt-1.5 font-mono text-[11px] text-ink-3">
                          {w.plan.length} steps · {w.writes ? "asks before writing" : "read-only"}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm shrink-0"
                        disabled={!user}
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

          <section aria-labelledby="history" className="panel p-2">
            <div className="flex items-center justify-between px-3 pb-2 pt-3">
              <h2 id="history" className="eyebrow">
                History
              </h2>
              {runs.length > 0 && (
                <button type="button" className="btn btn-ghost btn-sm -my-1" onClick={clear}>
                  <Trash2 /> Clear
                </button>
              )}
            </div>
            {runs.length === 0 ? (
              <p className="px-3 pb-4 text-sm text-ink-3">No runs yet. Start one above or press ⌘K.</p>
            ) : (
              <ul className="space-y-0.5">
                {runs.map((r) => {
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
                        <wf.icon className="h-4 w-4 shrink-0 text-ink-3" />
                        <span className="min-w-0 flex-1 truncate text-sm text-ink">{wf.name}</span>
                        <span className={`chip ${s.cls}`}>{s.label}</span>
                        <span className="w-12 shrink-0 text-right font-mono text-[11px] text-ink-3">
                          {relativeTime(new Date(r.startedAt).toISOString())}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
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
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4">
        <span className="grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] bg-signal-soft text-signal">
          <wf.icon className="h-4 w-4" />
        </span>
        <div className="min-w-[10rem] flex-1">
          <h2 className="truncate text-base font-semibold text-ink">{wf.name}</h2>
          <p className="truncate font-mono text-[11px] text-ink-3">
            {run.id} · {elapsed}
          </p>
        </div>
        {/* Status + rerun wrap onto their own row on narrow screens */}
        <div className="flex items-center gap-2">
          <span className={`chip whitespace-nowrap ${status.cls}`} role="status" aria-live="polite">
            {(run.status === "running" || run.status === "applying") && <Loader2 className="h-3 w-3 animate-spin" />}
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
          <p className="eyebrow mb-4">Steps</p>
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
                <p className="mb-4 flex items-start gap-2 rounded-[var(--radius-sm)] border border-signal/30 bg-signal-soft p-3 text-sm text-ink">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-signal" /> {run.error}
                </p>
              )}
              {run.summary && <p className="text-[15px] leading-relaxed text-ink">{run.summary}</p>}

              {run.metrics.length > 0 && (
                <dl className="mt-4 grid grid-cols-3 gap-2">
                  {run.metrics.map((m) => (
                    <div key={m.label} className="rounded-[var(--radius-sm)] border border-line bg-surface-2/60 p-3">
                      <dt className="eyebrow truncate">{m.label}</dt>
                      <dd className="mt-2 truncate font-mono text-xl text-ink">{m.value}</dd>
                    </div>
                  ))}
                </dl>
              )}

              {run.findings.length > 0 && (
                <div className="mt-5">
                  <p className="eyebrow mb-2">Findings</p>
                  <ul className="space-y-1.5">
                    {run.findings.map((f, i) => (
                      <li key={i} className="flex items-start gap-2.5 text-sm">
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
                <p className="mt-5 flex items-center gap-2 text-sm text-ink">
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
            className="overflow-hidden border-t border-line bg-surface-0/50"
          >
            <fieldset className="p-5">
              <legend className="eyebrow mb-3 flex items-center gap-2">
                Proposed changes · {selected} of {run.actions.length} selected
              </legend>
              <ul className="space-y-1.5">
                {run.actions.map((a) => (
                  <li key={a.id}>
                    <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-[var(--radius-sm)] border border-line bg-surface-1 p-3 transition-colors hover:border-line-strong has-[:checked]:border-signal/35">
                      <input
                        type="checkbox"
                        checked={a.selected}
                        onChange={() => toggleAction(run.id, a.id)}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--signal)]"
                      />
                      <span className="min-w-0">
                        <span className="block text-sm text-ink">{a.title}</span>
                        <span className="block text-xs text-ink-3">{a.reason}</span>
                      </span>
                      <span className="chip ml-auto shrink-0">{a.kind === "create_task" ? "new task" : "edit"}</span>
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

function StepRow({ step, last }: { step: AgentStep; last: boolean }) {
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
        {step.status === "running" && <span className="ping-soft absolute inset-0 rounded-full bg-signal/40" />}
        <span
          className={`grid h-[19px] w-[19px] place-items-center rounded-full border ${
            step.status === "done"
              ? "border-transparent bg-[var(--success)] text-surface-0"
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
        <p className={`text-sm ${step.status === "pending" ? "text-ink-3" : "text-ink"}`}>{step.label}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 font-mono text-[11px] text-ink-3">
          <span className="text-ink-2">{step.tool}</span>
          {step.detail && <span>→ {step.detail}</span>}
          {step.ms !== undefined && <span className="opacity-70">{step.ms}ms</span>}
        </p>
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
  return live ? `${s.toFixed(1)}s elapsed` : `${s.toFixed(1)}s · ${relativeTime(new Date(run.startedAt).toISOString())}`;
}

/* -------------------------------------------------------------------------- */
/* Empty state: the loop every agent follows, as a small pulsing diagram       */
/* -------------------------------------------------------------------------- */

function HowItWorks() {
  const steps = useMemo(
    () => [
      { k: "Read", d: "Calls the same APIs as the app: tasks, projects, files." },
      { k: "Reason", d: "Checks dates, staleness and gaps against rules you can read." },
      { k: "Propose", d: "Drafts edits and new tasks, each with its reason." },
      { k: "You approve", d: "Untick anything you disagree with." },
      { k: "Apply", d: "Writes only what you kept, one logged step at a time." },
    ],
    [],
  );
  return (
    <div className="panel-raised p-5 sm:p-8">
      <p className="eyebrow mb-2">How every agent works</p>
      <h2 className="text-lg font-semibold text-ink sm:text-xl">Read, reason, propose. You stay in charge of writes.</h2>
      <ol className="relative mt-6 grid gap-0 sm:mt-8 sm:grid-cols-5 sm:gap-3">
        {/* Connector with a pulse travelling along it */}
        <span aria-hidden className="absolute left-[15px] top-4 bottom-4 w-px overflow-hidden bg-line sm:left-4 sm:right-4 sm:top-[15px] sm:bottom-auto sm:h-px sm:w-auto">
          <span className="absolute inset-x-0 top-0 h-1/4 bg-signal sm:hidden [animation:travel_3s_var(--ease-in-out)_infinite]" />
          <span className="absolute inset-y-0 hidden w-1/5 bg-signal sm:block [animation:slide-x_3s_var(--ease-in-out)_infinite]" />
        </span>
        {steps.map((s, i) => (
          <li key={s.k} className="relative flex gap-4 pb-6 last:pb-0 sm:block sm:pb-0">
            <span
              className={`relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full border font-mono text-xs ${
                i === 3 ? "border-signal bg-signal text-signal-ink" : "border-line-strong bg-surface-1 text-ink-2"
              }`}
            >
              {i + 1}
            </span>
            <div className="sm:mt-4">
              <p className="text-sm font-medium text-ink">{s.k}</p>
              <p className="mt-1 text-[13px] leading-snug text-ink-3">{s.d}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-8 flex items-center gap-2 text-sm text-ink-2">
        Pick an agent to start, or press <span className="kbd">⌘K</span> and type “what’s overdue”.
        <ArrowUpRight className="hidden h-4 w-4 lg:block lg:-rotate-90" />
      </p>
    </div>
  );
}
