"use client";

/**
 * ONE RUN, start to finish: what it looked at, what it found, and what it
 * changed or wants to change. A waiting run is answered here, a finished one
 * can be undone here.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, CircleDot, Info, RotateCcw, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { answerRun, getRun, undoRun } from "@/lib/api/automations";
import type { Change, FindingLevel, Run, RunStatus, RunWithChanges } from "@/lib/automation/types";
import { useReducedMotionPref } from "@/hooks/useMediaQuery";
import { Dialog, relativeTime } from "../ui/kit";
import { StepRow } from "./StepRow";

/** What each state is called, and the pad beside it. */
export const RUN_STATUS: Record<RunStatus, { label: string; filled: boolean; tone?: "signal" | "dim" }> = {
  running: { label: "Running", filled: false },
  waiting: { label: "Needs your OK", filled: false },
  done: { label: "Done", filled: true },
  failed: { label: "Failed", filled: true, tone: "signal" },
  discarded: { label: "Discarded", filled: false, tone: "dim" },
  replaced: { label: "Replaced by a newer run", filled: false, tone: "dim" },
  undone: { label: "Undone", filled: false, tone: "dim" },
};

const SOURCE: Record<Run["source"], string> = { manual: "You ran it", schedule: "Ran on schedule", event: "Set off by a change", webhook: "Set off by a webhook" };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

interface RunDialogProps {
  runId: string | null;
  /** Just started here: its steps are shown one after the other */
  fresh?: boolean;
  onClose: () => void;
  onRunAgain: (run: Run) => void;
}

export function RunDialog({ runId, fresh, onClose, onRunAgain }: RunDialogProps) {
  const qc = useQueryClient();
  const { data: run, isPending, error } = useQuery({ queryKey: ["automation-run", runId], queryFn: () => getRun(runId!), enabled: Boolean(runId) });
  const [busy, setBusy] = useState(false);
  // Ticks that differ from the suggestion, kept per run
  const [flipped, setFlipped] = useState<{ run: string | null; ids: string[] }>({ run: null, ids: [] });
  const flips = flipped.run === runId ? flipped.ids : [];
  const ticked = (c: Change) => c.suggested !== flips.includes(c.id);
  const flip = (id: string) => setFlipped({ run: runId, ids: flips.includes(id) ? flips.filter((x) => x !== id) : [...flips, id] });

  const total = run?.steps.length ?? 0;
  const shown = useStepsShown(runId, total, Boolean(fresh));
  const settled = shown >= total;

  const chosen = run?.changes.filter(ticked) ?? [];
  const canUndo = (run?.status === "done" || run?.status === "failed") && run.changes.some((c) => c.status === "applied" && c.kind !== "webhook");

  const refresh = () => Promise.all(["automation-run", "automation-runs", "automations", "tasks", "projects", "notifications"].map((key) => qc.invalidateQueries({ queryKey: [key] })));

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "That didn't work. Try again.");
    } finally {
      await refresh();
      setBusy(false);
    }
  };

  const undo = () =>
    act(async () => {
      const { undone, kept } = await undoRun(run!.id);
      if (!undone) toast("Nothing was undone. It has all been edited since.");
      else toast.success(`${plural(undone, "change")} undone${kept ? `. ${kept} left alone, because you edited ${kept === 1 ? "it" : "them"} since` : ""}`);
    });

  const apply = () =>
    act(async () => {
      await answerRun(run!.id, chosen.map((c) => c.id));
      const after = await getRun(run!.id);
      const made = after?.changes.filter((c) => c.status === "applied").length ?? 0;
      if (after?.status === "failed") return void toast.error(after.error ?? "Some changes didn't go through.");
      onClose();
      toast.success(`${plural(made, "change")} made`, { action: { label: "Undo", onClick: () => void undo() } });
    });

  const discard = () =>
    act(async () => {
      await answerRun(run!.id, []);
      onClose();
    });

  const footer =
    !run || !settled ? undefined : run.status === "waiting" ? (
      <>
        <button type="button" className="btn btn-ghost" onClick={discard} disabled={busy}>
          Discard
        </button>
        <button type="button" className="btn btn-primary" onClick={apply} disabled={busy || !chosen.length}>
          <Check aria-hidden /> Make {plural(chosen.length, "change")}
        </button>
      </>
    ) : (
      <>
        {canUndo && (
          <button type="button" className="btn btn-secondary" onClick={undo} disabled={busy}>
            <Undo2 aria-hidden /> Undo
          </button>
        )}
        <button type="button" className="btn btn-secondary" onClick={() => onRunAgain(run)} disabled={busy || (!run.agent && !run.automation_id)}>
          <RotateCcw aria-hidden /> Run again
        </button>
      </>
    );

  return (
    <Dialog
      open={Boolean(runId)}
      onClose={onClose}
      size="lg"
      title={run?.title ?? (error || (!isPending && !run) ? "Run not found" : "Opening the run…")}
      description={run && `${SOURCE[run.source]} ${relativeTime(run.started_at)}${run.about ? `, for “${run.about}”` : ""}. ${settled ? RUN_STATUS[run.status].label : "Running"}.`}
      footer={footer}
    >
      {run ? (
        <RunBody run={run} shown={shown} settled={settled} ticked={ticked} flip={flip} />
      ) : isPending && !error ? (
        <div className="space-y-3" role="status" aria-label="Loading">
          <div className="skeleton h-5 w-2/3" />
          <div className="skeleton h-28" />
        </div>
      ) : (
        <p className="text-ink-2">It may have been cleared from the history.</p>
      )}
    </Dialog>
  );
}

/** How many steps are visible: all, or one more every third of a second. */
function useStepsShown(runId: string | null, total: number, fresh: boolean) {
  const still = useReducedMotionPref();
  const [state, setState] = useState<{ run: string | null; n: number }>({ run: null, n: 0 });
  const n = state.run === runId ? state.n : 0;
  const play = fresh && !still;
  useEffect(() => {
    if (!play || !total || n >= total) return;
    const id = window.setTimeout(() => setState({ run: runId, n: n + 1 }), 340);
    return () => window.clearTimeout(id);
  }, [play, n, total, runId]);
  return play ? (total ? n : -1) : total;
}

function RunBody({ run, shown, settled, ticked, flip }: { run: RunWithChanges; shown: number; settled: boolean; ticked: (c: Change) => boolean; flip: (id: string) => void }) {
  const waiting = run.status === "waiting";
  return (
    <div className="grid gap-x-9 gap-y-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
      {run.steps.length > 0 && (
        <ol className="max-md:order-2" aria-label="Steps">
          {run.steps.map((step, i) => (
            <StepRow key={i} step={{ ...step, status: i < shown ? "done" : i === shown ? "running" : "pending" }} last={i === run.steps.length - 1} />
          ))}
        </ol>
      )}

      <div className={`min-w-0 max-md:order-1 ${run.steps.length ? "" : "md:col-span-2"}`}>
        {!settled ? (
          <div className="space-y-3" aria-hidden>
            <div className="skeleton h-5 w-3/4" />
            <div className="skeleton h-5 w-1/2" />
            <div className="skeleton mt-6 h-16" />
          </div>
        ) : (
          <div className="row-in space-y-6">
            {run.error && (
              <p className="flex items-start gap-2.5 border-l-2 border-signal bg-signal-soft px-3.5 py-2.5 text-ink">
                <AlertTriangle className="mt-1 h-4 w-4 shrink-0 text-signal" aria-hidden /> {run.error}
              </p>
            )}
            {run.summary && <p className="text-[18px] leading-relaxed text-ink">{run.summary}</p>}
            {run.metrics.length > 0 && (
              <dl className="flex flex-wrap gap-x-9 gap-y-3">
                {run.metrics.map((m) => (
                  <div key={m.label} className="flex flex-col-reverse">
                    <dt className="text-[15px] text-ink-2">{m.label}</dt>
                    <dd className="head text-[23px] leading-tight text-ink">{m.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {run.changes.length > 0 && (
              <fieldset>
                <legend className="mb-2 font-semibold text-ink">{waiting ? "Suggested changes" : "Changes"}</legend>
                <ul className="border-t border-line">
                  {run.changes.map((c) => (
                    <ChangeRow key={c.id} change={c} waiting={waiting} on={ticked(c)} flip={() => flip(c.id)} />
                  ))}
                </ul>
              </fieldset>
            )}
            {run.findings.length > 0 && (
              <div>
                <h3 className="mb-2 font-semibold text-ink">Found</h3>
                <ul className="space-y-1.5">
                  {run.findings.map((f, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-ink-2">
                      <FindingIcon level={f.level} />
                      {f.href ? (
                        <Link href={f.href} className="min-w-0 break-words underline-offset-4 hover:text-ink hover:underline">
                          {f.text}
                        </Link>
                      ) : (
                        <span className="min-w-0 break-words">{f.text}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const CHANGE_NOTE: Record<Change["status"], string> = { proposed: "", applied: "", rejected: "Not made", failed: "Failed", undone: "Undone" };

function ChangeRow({ change, waiting, on, flip }: { change: Change; waiting: boolean; on: boolean; flip: () => void }) {
  const dropped = !waiting && change.status !== "applied" && change.status !== "failed";
  const text = (
    <span className="min-w-0 flex-1">
      <span className={`block break-words ${dropped ? "text-ink-3" : "text-ink"}`}>{change.title}</span>
      {(change.error || change.reason) && <span className={`block break-words text-[15px] ${change.error ? "text-signal" : "text-ink-2"}`}>{change.error || change.reason}</span>}
    </span>
  );
  if (!waiting)
    return (
      <li className="flex items-start gap-3 border-b border-line py-2.5">
        <span className="pad mt-1" data-filled={change.status === "applied" || change.status === "failed"} data-tone={change.status === "failed" ? "signal" : dropped ? "dim" : undefined} aria-hidden />
        {text}
        {CHANGE_NOTE[change.status] && <span className="shrink-0 text-[15px] text-ink-3">{CHANGE_NOTE[change.status]}</span>}
      </li>
    );
  return (
    <li className="border-b border-line">
      <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5">
        <input type="checkbox" checked={on} onChange={flip} className="peer sr-only" />
        <span className="pad mt-1 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-[var(--ring)]" data-filled={on} aria-hidden />
        {text}
      </label>
    </li>
  );
}

function FindingIcon({ level }: { level: FindingLevel }) {
  if (level === "risk") return <AlertTriangle className="mt-1 h-4 w-4 shrink-0 text-signal" aria-label="Urgent" />;
  if (level === "warn") return <CircleDot className="mt-1 h-4 w-4 shrink-0 text-warning" aria-label="Look at this" />;
  return <Info className="mt-1 h-4 w-4 shrink-0 text-ink-3" aria-label="Good to know" />;
}
