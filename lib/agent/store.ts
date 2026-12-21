/**
 * AGENT RUN STORE
 * ----------------------------------------------------------------------------
 * Runs a workflow step by step, keeps the live timeline in state, waits for
 * the user to approve proposed changes, then applies only the selected ones.
 * The last 12 runs persist to localStorage so history survives a reload.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { createTask, updateTask } from "@/lib/api/tasks";
import {
  getWorkflow,
  type AgentStep,
  type Finding,
  type ProposedAction,
  type WorkflowId,
} from "./workflows";

export type RunStatus = "running" | "awaiting-approval" | "applying" | "done" | "failed" | "discarded";

export interface AgentRun {
  id: string;
  workflowId: WorkflowId;
  status: RunStatus;
  startedAt: number;
  finishedAt?: number;
  steps: AgentStep[];
  summary?: string;
  findings: Finding[];
  actions: ProposedAction[];
  metrics: { label: string; value: string | number }[];
  applied?: number;
  error?: string;
}

interface AgentState {
  runs: AgentRun[];
  activeRunId: string | null;
  start: (workflowId: WorkflowId, userId: string) => Promise<string | null>;
  toggleAction: (runId: string, actionId: string) => void;
  apply: (runId: string, userId: string) => Promise<void>;
  discard: (runId: string) => void;
  select: (runId: string | null) => void;
  clear: () => void;
}

/** Keep each step on screen long enough to read (unless motion is reduced). */
const MIN_STEP_MS = 360;
const pace = async (started: number) => {
  if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const left = MIN_STEP_MS - (performance.now() - started);
  if (left > 0) await new Promise((r) => setTimeout(r, left));
};

export const useAgentStore = create<AgentState>()(
  persist(
    (set, get) => {
      const patchRun = (id: string, fn: (r: AgentRun) => AgentRun) =>
        set((s) => ({ runs: s.runs.map((r) => (r.id === id ? fn(r) : r)) }));

      const patchStep = (runId: string, index: number, step: Partial<AgentStep>) =>
        patchRun(runId, (r) => ({
          ...r,
          steps: r.steps.map((s, i) => (i === index ? { ...s, ...step } : s)),
        }));

      return {
        runs: [],
        activeRunId: null,

        async start(workflowId, userId) {
          const wf = getWorkflow(workflowId);
          if (!wf) return null;

          // One live run per workflow: re-focus it instead of starting twice
          const live = get().runs.find(
            (r) => r.workflowId === workflowId && (r.status === "running" || r.status === "applying"),
          );
          if (live) {
            set({ activeRunId: live.id });
            return live.id;
          }

          const id = `run_${Date.now().toString(36)}`;
          const run: AgentRun = {
            id,
            workflowId,
            status: "running",
            startedAt: Date.now(),
            steps: wf.plan.map((p, i) => ({ id: `${id}_${i}`, label: p.label, tool: p.tool, status: "pending" })),
            findings: [],
            actions: [],
            metrics: [],
          };
          set((s) => ({ runs: [run, ...s.runs].slice(0, 12), activeRunId: id }));

          try {
            const result = await wf.run({
              userId,
              async step(index, fn) {
                const t0 = performance.now();
                patchStep(id, index, { status: "running" });
                try {
                  const { value, detail } = await fn();
                  await pace(t0);
                  patchStep(id, index, { status: "done", detail, ms: Math.round(performance.now() - t0) });
                  return value;
                } catch (err) {
                  patchStep(id, index, {
                    status: "failed",
                    detail: err instanceof Error ? err.message : "Step failed",
                  });
                  throw err;
                }
              },
            });

            patchRun(id, (r) => ({
              ...r,
              ...result,
              status: result.actions.length ? "awaiting-approval" : "done",
              finishedAt: result.actions.length ? undefined : Date.now(),
            }));
          } catch (err) {
            patchRun(id, (r) => ({
              ...r,
              status: "failed",
              finishedAt: Date.now(),
              error: err instanceof Error ? err.message : "The agent stopped unexpectedly.",
            }));
          }
          return id;
        },

        toggleAction(runId, actionId) {
          patchRun(runId, (r) => ({
            ...r,
            actions: r.actions.map((a) => (a.id === actionId ? { ...a, selected: !a.selected } : a)),
          }));
        },

        async apply(runId, userId) {
          const run = get().runs.find((r) => r.id === runId);
          if (!run || run.status !== "awaiting-approval") return;
          const chosen = run.actions.filter((a) => a.selected);
          const base = run.steps.length;

          // Each write becomes a visible step on the same timeline
          patchRun(runId, (r) => ({
            ...r,
            status: "applying",
            steps: [
              ...r.steps,
              ...chosen.map((a, i) => ({
                id: `${runId}_w${i}`,
                label: a.title,
                tool: a.kind === "create_task" ? "tasks.create" : "tasks.update",
                status: "pending" as const,
              })),
            ],
          }));

          let ok = 0;
          for (let i = 0; i < chosen.length; i++) {
            const a = chosen[i];
            const t0 = performance.now();
            patchStep(runId, base + i, { status: "running" });
            try {
              if (a.kind === "create_task") await createTask({ ...a.insert, user_id: userId });
              else await updateTask(a.taskId, a.patch);
              ok++;
              await pace(t0 - MIN_STEP_MS / 2);
              patchStep(runId, base + i, { status: "done", detail: "applied", ms: Math.round(performance.now() - t0) });
            } catch (err) {
              patchStep(runId, base + i, {
                status: "failed",
                detail: err instanceof Error ? err.message : "Write failed",
              });
            }
          }

          patchRun(runId, (r) => ({
            ...r,
            status: ok === chosen.length ? "done" : "failed",
            applied: ok,
            finishedAt: Date.now(),
            error: ok === chosen.length ? undefined : `${chosen.length - ok} of ${chosen.length} changes failed.`,
          }));
        },

        discard(runId) {
          patchRun(runId, (r) => ({ ...r, status: "discarded", finishedAt: Date.now() }));
        },

        select(runId) {
          set({ activeRunId: runId });
        },

        clear() {
          set({ runs: [], activeRunId: null });
        },
      };
    },
    {
      name: "nexus-agent-runs",
      // A run interrupted by a reload can't resume: mark it failed on load
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        state.runs = state.runs.map((r) =>
          r.status === "running" || r.status === "applying"
            ? { ...r, status: "failed", error: "Interrupted by a page reload." }
            : r,
        );
      },
      partialize: (s) => ({ runs: s.runs, activeRunId: s.activeRunId }),
    },
  ),
);
