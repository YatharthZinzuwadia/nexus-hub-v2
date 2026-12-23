"use client";

/**
 * AUTOMATION: what runs by itself, what waits for you, and what happened.
 * The red plate holds the suggestions that need an answer. Below it every
 * automation is drawn as its circuit, with a switch. The four agents and the
 * history sit beside them. Everything runs in the database, so this screen
 * only shows and steers.
 *
 * The address carries the state, so links and the back button work:
 *   ?edit=new|<id>  the editor       ?run=<id>  one run
 *   ?start=<agent or automation id>  runs it, then shows the run
 */

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, Edit3, Link2, Loader2, MoreHorizontal, Play, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { NotInstalledError, clearRuns, createAutomation, deleteAutomation, runAgent, runAutomation, updateAutomation } from "@/lib/api/automations";
import { AGENTS, getAgent } from "@/lib/automation/agents";
import { RECIPES, browserZone, describe, emptyDraft, whenNext, type Recipe } from "@/lib/automation/catalog";
import { useAutomations } from "@/lib/automation/hooks";
import type { Automation, AutomationDraft, Run } from "@/lib/automation/types";
import { useWorkspace } from "@/lib/board/useWorkspace";
import { useAuthStore } from "@/lib/store/auth-store";
import type { Project } from "@/lib/types/database";
import { Circuit } from "../automation/Circuit";
import { Editor, copyHook } from "../automation/Editor";
import { RUN_STATUS, RunDialog } from "../automation/RunDialog";
import { AutomationIcon } from "../ui/icons";
import { ConfirmDialog, EmptyState, Menu, PageHeader, relativeTime } from "../ui/kit";

export default function AgentsScreen() {
  // useSearchParams needs a Suspense boundary for static rendering
  return (
    <Suspense>
      <Automation />
    </Suspense>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Only the parts a person decides, e.g. to copy or edit one. */
const draftOf = ({ name, trigger_type, trigger_config, timezone, subject, conditions, actions, ask_first }: AutomationDraft): AutomationDraft => ({
  name,
  trigger_type,
  trigger_config,
  timezone,
  subject,
  conditions,
  actions,
  ask_first,
});

function Automation() {
  const uid = useAuthStore((s) => s.user?.id);
  const params = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  const { projects } = useWorkspace();
  const { automations, runs, waiting, loading, error, refetch } = useAutomations();
  /** Ids of agents and automations on their way */
  const [busy, setBusy] = useState<string[]>([]);
  const [freshRun, setFreshRun] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Automation | null>(null);

  const edit = params.get("edit");
  const from = params.get("from");
  const runId = params.get("run");
  const wanted = params.get("start");

  const go = useCallback((query: string) => router.push(`/agents${query}`, { scroll: false }), [router]);
  const refresh = useCallback(() => Promise.all(["automations", "automation-runs", "tasks", "projects"].map((key) => qc.invalidateQueries({ queryKey: [key] }))), [qc]);

  /** Runs an agent or an automation and opens the result. */
  const start = useCallback(
    async (id: string) => {
      setBusy((b) => [...b, id]);
      try {
        const agent = getAgent(id);
        const run = agent ? await runAgent(agent.id, browserZone()) : await runAutomation(id);
        setFreshRun(run);
        // Replace, so Back from a ?start= link doesn't run it a second time
        router.replace(`/agents?run=${run}`, { scroll: false });
        await refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Couldn't run it. Try again.");
      } finally {
        setBusy((b) => b.filter((x) => x !== id));
      }
    },
    [refresh, router],
  );

  // Links from the command bar. The ref keeps one link from running twice.
  const started = useRef<string | null>(null);
  useEffect(() => {
    if (!wanted) started.current = null;
    if (!wanted || !uid || started.current === wanted) return;
    started.current = wanted;
    router.replace("/agents", { scroll: false });
    void start(wanted);
  }, [wanted, uid, start, router]);

  // The editor and the overview share one address, so moving between them would
  // keep the scroll position of the other. Opening a run doesn't change it.
  const shownEdit = useRef(edit);
  useEffect(() => {
    if (shownEdit.current !== edit) window.scrollTo(0, 0);
    shownEdit.current = edit;
  }, [edit]);

  const toggle = async (a: Automation) => {
    const key = ["automations", uid];
    const put = (row: Automation) => qc.setQueryData<Automation[]>(key, (old = []) => old.map((x) => (x.id === row.id ? row : x)));
    put({ ...a, is_active: !a.is_active, next_run_at: null });
    try {
      put(await updateAutomation(a.id, { is_active: !a.is_active }));
    } catch (err) {
      put(a);
      toast.error(err instanceof Error ? err.message : "Couldn't change it. Try again.");
    }
  };

  const duplicate = async (a: Automation) => {
    if (!uid) return;
    try {
      const copy = await createAutomation(uid, { ...draftOf(a), name: `${a.name.slice(0, 73)} (copy)` });
      await updateAutomation(copy.id, { is_active: false });
      await refresh();
      toast.success("Copied. The copy is switched off until you want it.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't copy it.");
    }
  };

  const remove = async () => {
    if (!deleting) return;
    const { id, name } = deleting;
    setDeleting(null);
    try {
      await deleteAutomation(id);
      await refresh();
      toast.success(`Deleted “${name}”`);
    } catch {
      toast.error("Couldn't delete it. Try again.");
    }
  };

  /* The editor --------------------------------------------------------------- */
  const existing = edit && edit !== "new" ? automations.find((a) => a.id === edit) : undefined;
  if (edit && uid && (edit === "new" || existing)) {
    const recipe = RECIPES.find((r) => r.id === from);
    const initial = existing ? draftOf(existing) : recipe ? { ...recipe.draft, timezone: browserZone() } : emptyDraft();
    return <Editor key={`${edit}-${from}`} initial={initial} existing={existing} projects={projects} userId={uid} onDone={() => go("")} />;
  }

  /* The overview -------------------------------------------------------------- */
  const on = automations.filter((a) => a.is_active);
  const next = on.filter((a) => a.next_run_at).sort((a, b) => a.next_run_at!.localeCompare(b.next_run_at!))[0];
  const summary = loading
    ? "Reading your automations…"
    : error
      ? "Chores that do themselves."
      : automations.length
        ? `${on.length} of ${automations.length} switched on.${next ? ` Next: ${next.name}, ${whenNext(next.next_run_at!)}.` : ""}`
        : "Chores that do themselves. You choose when, and they can ask you first.";

  return (
    <div className="page">
      <PageHeader
        title="AUTOMATION"
        path={summary}
        actions={
          !error && (
            <button type="button" className="btn btn-primary" onClick={() => go("?edit=new")}>
              <Plus aria-hidden /> New automation
            </button>
          )
        }
      />

      {error ? (
        <Unavailable error={error} onRetry={() => void refetch()} />
      ) : loading ? (
        <div className="space-y-4" role="status" aria-label="Loading">
          <div className="skeleton h-28" />
          <div className="skeleton h-72" />
        </div>
      ) : (
        <>
          {waiting.length > 0 && <Waiting runs={waiting} onReview={(id) => go(`?run=${id}`)} />}

          <div className="grid items-start gap-x-10 gap-y-10 lg:grid-cols-[minmax(0,1.75fr)_minmax(300px,1fr)]">
            <div className="min-w-0 space-y-10">
              {automations.length > 0 && (
                <section aria-labelledby="mine" data-build>
                  <h2 id="mine" className="head text-[21px] leading-tight text-ink">
                    Your automations
                  </h2>
                  <ul className="panel mt-4">
                    {automations.map((a) => (
                      <AutomationRow
                        key={a.id}
                        automation={a}
                        projects={projects}
                        running={busy.includes(a.id)}
                        onToggle={() => void toggle(a)}
                        onRun={() => void start(a.id)}
                        onEdit={() => go(`?edit=${a.id}`)}
                        onCopy={() => void duplicate(a)}
                        onDelete={() => setDeleting(a)}
                      />
                    ))}
                  </ul>
                </section>
              )}
              <Recipes taken={automations.map((a) => a.name)} lead={automations.length === 0} onPick={(r) => go(`?edit=new&from=${r.id}`)} />
            </div>

            <div className="min-w-0 space-y-10">
              <section aria-labelledby="agents" data-build>
                <h2 id="agents" className="head text-[21px] leading-tight text-ink">
                  Agents
                </h2>
                <p className="mt-1 text-ink-2">Run one now. They suggest, you decide.</p>
                <ul className="mt-3 border-t border-line">
                  {AGENTS.map((agent) => (
                    <li key={agent.id} className="flex items-center gap-3.5 border-b border-line py-3">
                      <agent.icon className="h-5 w-5 shrink-0 text-ink-2" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-ink">{agent.name}</p>
                        <p className="text-[15px] leading-snug text-ink-2">{agent.blurb}</p>
                      </div>
                      <button type="button" className="btn btn-secondary btn-sm shrink-0" disabled={busy.includes(agent.id)} onClick={() => void start(agent.id)} aria-label={`Run ${agent.name}`}>
                        {busy.includes(agent.id) ? <Loader2 className="animate-spin" aria-hidden /> : <Play aria-hidden />} Run
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
              <History
                runs={runs}
                onOpen={(id) => go(`?run=${id}`)}
                onClear={async () => {
                  try {
                    await clearRuns(uid!);
                    await refresh();
                  } catch {
                    toast.error("Couldn't clear the history. Try again.");
                  }
                }}
              />
            </div>
          </div>
        </>
      )}

      <RunDialog
        runId={runId}
        fresh={freshRun === runId}
        onClose={() => go("")}
        onRunAgain={(run) => void start(run.agent ?? run.automation_id!)}
      />
      <ConfirmDialog open={Boolean(deleting)} title={`Delete “${deleting?.name ?? ""}”?`} body="It stops for good. What it already did stays in the history." onConfirm={() => void remove()} onClose={() => setDeleting(null)} />
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/** The plate: what needs an answer. */
function Waiting({ runs, onReview }: { runs: Run[]; onReview: (id: string) => void }) {
  return (
    <section aria-labelledby="waiting" data-build className="plate mb-10 px-6 pb-3 pt-6">
      <h2 id="waiting" className="head text-[21px] leading-tight">
        Waiting for your OK
      </h2>
      <ul className="mt-3">
        {runs.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line py-4 first:border-t-0">
            <div className="min-w-0 flex-1 basis-64">
              <p className="break-words font-semibold">
                {r.title}
                {r.about && <span className="font-normal text-plate-ink-2">, for “{r.about}”</span>}
              </p>
              <p className="text-plate-ink-2">
                {r.summary} Ran {relativeTime(r.started_at)}.
              </p>
            </div>
            <button type="button" className="btn btn-primary" onClick={() => onReview(r.id)}>
              Review {plural(r.change_count, "change")}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AutomationRow({
  automation: a,
  projects,
  running,
  onToggle,
  onRun,
  onEdit,
  onCopy,
  onDelete,
}: {
  automation: Automation;
  projects: Project[];
  running: boolean;
  onToggle: () => void;
  onRun: () => void;
  onEdit: () => void;
  onCopy: () => void;
  onDelete: () => void;
}) {
  const stopped = !a.is_active && a.fail_count >= 5;
  const facts = [
    stopped ? "Switched off after failing five times" : !a.is_active ? "Off" : a.next_run_at ? `Next: ${whenNext(a.next_run_at)}` : null,
    a.last_run_at ? `Last ran ${relativeTime(a.last_run_at)}` : "Hasn't run yet",
  ].filter(Boolean);
  return (
    <li className="flex flex-wrap items-start gap-x-5 gap-y-3 border-b border-line px-5 py-5 last:border-b-0 sm:px-6">
      <div className="min-w-0 flex-1 basis-72">
        <button type="button" onClick={onEdit} className="head block max-w-full break-words text-left text-[18px] leading-snug text-ink underline-offset-4 hover:underline">
          {a.name}
        </button>
        <p className="mt-1 max-w-[68ch] break-words text-ink-2">{describe(a, projects)}</p>
        <div className="mt-3.5">
          <Circuit automation={a} live={a.is_active} running={running} />
        </div>
        <p className={`mt-3 text-[15px] ${stopped ? "text-signal" : "text-ink-3"}`}>{facts.join(". ")}.</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button type="button" role="switch" aria-checked={a.is_active} aria-label={`${a.name}, on or off`} onClick={onToggle} className="grid h-11 place-items-center px-1.5">
          <span className="dip" data-on={a.is_active} aria-hidden />
        </button>
        {a.trigger_type !== "webhook" && (
          <button type="button" className="btn btn-secondary btn-sm" disabled={running} onClick={onRun} aria-label={`Run ${a.name} now`}>
            {running ? <Loader2 className="animate-spin" aria-hidden /> : <Play aria-hidden />} Run
          </button>
        )}
        <Menu
          label={`More for ${a.name}`}
          trigger={<MoreHorizontal />}
          items={[
            { label: "Edit", icon: Edit3, onSelect: onEdit },
            { label: "Make a copy", icon: Copy, onSelect: onCopy },
            ...(a.hook_token ? [{ label: "Copy webhook address", icon: Link2, onSelect: () => void copyHook(a.hook_token!) }] : []),
            "divider" as const,
            { label: "Delete", icon: Trash2, onSelect: onDelete, danger: true },
          ]}
        />
      </div>
    </li>
  );
}

/** Ready-made circuits. The ones already in use step aside. */
function Recipes({ taken, lead, onPick }: { taken: string[]; lead: boolean; onPick: (r: Recipe) => void }) {
  const left = RECIPES.filter((r) => !taken.includes(r.draft.name));
  if (!left.length) return null;
  return (
    <section aria-labelledby="recipes" data-build>
      <h2 id="recipes" className="head text-[21px] leading-tight text-ink">
        {lead ? "Start with one of these" : "More ideas"}
      </h2>
      <p className="mt-1 text-ink-2">Each one opens in the editor first, so you can change it.</p>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2">
        {left.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => onPick(r)} className="footprint card-link flex h-full w-full flex-col items-start p-5 text-left hover:border-gold">
              <Circuit automation={r.draft} />
              <span className="mt-4 block font-semibold text-ink">{r.draft.name}</span>
              <span className="mt-0.5 block text-[15px] text-ink-2">{r.blurb}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function History({ runs, onOpen, onClear }: { runs: Run[]; onOpen: (id: string) => void; onClear: () => void }) {
  const [all, setAll] = useState(false);
  const past = runs.filter((r) => r.status !== "waiting");
  if (!past.length) return null;
  const shown = all ? past : past.slice(0, 7);
  return (
    <section aria-labelledby="history">
      <div className="flex items-center justify-between gap-4">
        <h2 id="history" className="head text-[21px] leading-tight text-ink">
          History
        </h2>
        <button type="button" className="btn btn-ghost btn-sm -mr-3" onClick={onClear}>
          Clear
        </button>
      </div>
      <ul className="mt-2 border-t border-line">
        {shown.map((r) => {
          const s = RUN_STATUS[r.status];
          return (
            <li key={r.id} className="border-b border-line">
              <button type="button" onClick={() => onOpen(r.id)} className="group flex min-h-11 w-full items-start gap-3 py-2.5 text-left -outline-offset-2">
                <span className="pad mt-1" data-filled={s.filled} data-tone={s.tone} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-ink underline-offset-4 group-hover:underline">{r.title}</span>
                  <span className="block truncate text-[15px] text-ink-2">{r.status === "done" ? r.about || r.summary : r.error || s.label}</span>
                </span>
                <span className="shrink-0 text-[15px] text-ink-3">{relativeTime(r.started_at)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {past.length > 7 && (
        <button type="button" className="btn btn-ghost btn-sm -ml-3 mt-2" onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer" : `Show all ${past.length}`}
        </button>
      )}
    </section>
  );
}

function Unavailable({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const setup = error instanceof NotInstalledError;
  return (
    <EmptyState
      icon={AutomationIcon}
      title={setup ? "Automation isn't set up yet" : "Couldn't load your automations"}
      body={setup ? "This workspace's database still needs the automation update. Everything else works as usual." : error.message}
      action={
        <button type="button" className="btn btn-primary" onClick={onRetry}>
          Try again
        </button>
      }
    />
  );
}
