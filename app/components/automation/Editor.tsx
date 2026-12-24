"use client";

/**
 * THE EDITOR: three stations on one trace, When, If and Then. The red plate
 * beside them says the whole thing back as a sentence and shows what it would
 * match at this moment, so there is no guessing before switching it on.
 */

import { useMemo, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Copy, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { createAutomation, previewAutomation, updateAutomation } from "@/lib/api/automations";
import {
  CHECKS,
  EVERY,
  PRIORITIES,
  PROJECT_STATUSES,
  STAGES,
  TRIGGERS,
  WEEKDAYS,
  browserZone,
  checkInfo,
  describe,
  newCheck,
  placeholders,
  stepInfo,
  stepsFor,
  triggerInfo,
  type Input,
  type Option,
} from "@/lib/automation/catalog";
import { AGENTS } from "@/lib/automation/agents";
import type { Action, Automation, AutomationDraft, Condition, Every, Subject, TriggerConfig, TriggerType } from "@/lib/automation/types";
import type { Project } from "@/lib/types/database";
import { useDebounced } from "@/hooks/useDebounced";
import { ConfirmDialog, PageHeader } from "../ui/kit";
import { Circuit } from "./Circuit";

const SUBJECTS: { value: Subject; label: string }[] = [
  { value: "tasks", label: "Tasks" },
  { value: "projects", label: "Projects" },
  { value: "files", label: "Files" },
  { value: "none", label: "Nothing" },
];

/** The address other services call. */
export const hookAddress = (token: string) => `${window.location.origin}/api/hooks/${token}`;

export async function copyHook(token: string) {
  try {
    await navigator.clipboard.writeText(hookAddress(token));
    toast.success("Webhook address copied");
  } catch {
    toast.error("Couldn't copy. Open the automation and copy the address by hand.");
  }
}

/** The first thing still missing, in words, or null when it can be saved. */
function missing(d: AutomationDraft): string | null {
  if (!d.name.trim()) return "Give it a name.";
  for (const c of d.conditions) {
    const input = checkInfo(d.subject, c)?.input;
    if (input === "payload" ? !c.path?.trim() : input !== "none" && !c.value?.trim()) return "One of the checks is empty.";
  }
  if (!d.actions.length) return "Add at least one step under Then.";
  for (const a of d.actions) {
    if ((a.type === "add_tag" || a.type === "remove_tag") && !a.value.trim()) return "Name the tag.";
    if (a.type === "create_task" && !a.title.trim()) return "Give the new task a title.";
    if (a.type === "notify" && !a.message.trim()) return "Write the message to send.";
    if (a.type === "webhook" && !/^https:\/\/\S+\.\S+/.test(a.url)) return "The webhook needs an https:// address.";
    if (a.type === "set_due" && !/^\d{1,3}$/.test(a.days)) return "Say how many days later the task is due.";
  }
  return null;
}

/** Tags are stored without the # and as one word. */
const cleanTag = (v: string) => v.replace(/[#,\s]/g, "").toLowerCase().slice(0, 30);

interface EditorProps {
  /** Where it starts: a recipe, a blank, or what is saved */
  initial: AutomationDraft;
  /** Set when changing one that exists */
  existing?: Automation;
  projects: Project[];
  userId: string;
  onDone: () => void;
}

export function Editor({ initial, existing, projects, userId, onDone }: EditorProps) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(existing);
  const [baseline, setBaseline] = useState(() => JSON.stringify(initial));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const dirty = JSON.stringify(draft) !== baseline;
  const gap = missing(draft);

  const patch = (p: Partial<AutomationDraft>) => {
    setProblem(null);
    setDraft((d) => ({ ...d, ...p }));
  };

  /** What it looks at decides which checks and steps still make sense. */
  const look = (subject: Subject, more: Partial<AutomationDraft> = {}) =>
    patch({
      ...more,
      subject,
      conditions: more.conditions ?? (subject === draft.subject ? draft.conditions : []),
      actions: draft.actions.filter((a) => stepsFor(subject).some((s) => s.type === a.type)),
    });

  const pickTrigger = (type: TriggerType) => {
    if (type === draft.trigger_type) return;
    const config: TriggerConfig = type === "schedule" ? { every: "weekday", at: "09:00" } : type === "task_moved" ? { to: "done" } : {};
    // Webhook checks look into the payload, everything else into a record
    const reset = type === "webhook" || draft.trigger_type === "webhook" ? { conditions: [] } : {};
    look(triggerInfo(type).subject ?? draft.subject, { trigger_type: type, trigger_config: config, ...reset });
  };

  const save = async () => {
    if (gap) return setProblem(gap);
    setSaving(true);
    try {
      const clean = { ...draft, name: draft.name.trim(), timezone: browserZone() };
      const row = saved ? await updateAutomation(saved.id, clean) : await createAutomation(userId, clean);
      await qc.invalidateQueries({ queryKey: ["automations", userId] });
      // A new webhook needs its address copied, so stay and show it
      if (row.hook_token && !saved?.hook_token) {
        setSaved(row);
        setDraft(clean);
        setBaseline(JSON.stringify(clean));
        toast.success("Saved. Now copy its address into the other service.");
      } else {
        toast.success(saved ? "Automation saved" : "Automation is on");
        onDone();
      }
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const setCheck = (i: number, c: Condition | null) => patch({ conditions: c ? draft.conditions.map((x, n) => (n === i ? c : x)) : draft.conditions.filter((_, n) => n !== i) });
  const setStep = (i: number, a: Action | null) => patch({ actions: a ? draft.actions.map((x, n) => (n === i ? a : x)) : draft.actions.filter((_, n) => n !== i) });

  const trigger = triggerInfo(draft.trigger_type);
  const hasSubject = trigger.subject === null;
  const checks = draft.subject === "none" && draft.trigger_type !== "webhook" ? [] : CHECKS[draft.subject];
  const writes = draft.actions.some((a) => a.type !== "notify");

  return (
    <div className="page">
      <PageHeader
        title={saved ? "EDIT_AUTOMATION" : "NEW_AUTOMATION"}
        path="Pick what sets it off, what to check, and what to do."
        actions={
          <button type="button" className="btn btn-ghost" onClick={() => (dirty ? setLeaving(true) : onDone())}>
            <ArrowLeft aria-hidden /> All automations
          </button>
        }
      />

      <form
        className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="min-w-0">
          <div className="mb-8 max-w-[520px]">
            <label htmlFor="a-name" className="field-label">
              Name
            </label>
            <input id="a-name" className="field" maxLength={80} value={draft.name} placeholder="Flag late work" onChange={(e) => patch({ name: e.target.value })} />
          </div>

          <Station title="When" ready>
            <div role="radiogroup" aria-label="What sets it off" className="grid grid-cols-1 gap-x-6 min-[480px]:grid-cols-2 xl:grid-cols-3">
              {TRIGGERS.map((t) => {
                const on = t.type === draft.trigger_type;
                return (
                  <label key={t.type} className={`flex min-h-11 cursor-pointer items-center gap-3 border-b border-line py-2.5 ${on ? "font-semibold text-ink" : "text-ink-2 hover:text-ink"}`}>
                    <input type="radio" name="trigger" checked={on} onChange={() => pickTrigger(t.type)} className="peer sr-only" />
                    <span className="pad peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-[var(--ring)]" data-filled={on} aria-hidden />
                    {t.label}
                  </label>
                );
              })}
            </div>
            <TriggerFields draft={draft} onChange={(trigger_config) => patch({ trigger_config })} />
            {draft.trigger_type === "webhook" && <HookAddress token={saved?.hook_token} />}
            {hasSubject && (
              <div className="mt-6">
                <p className="field-label" id="a-subject">
                  Look at
                </p>
                <div className="segmented" role="group" aria-labelledby="a-subject">
                  {SUBJECTS.map((s) => (
                    <button key={s.value} type="button" aria-pressed={draft.subject === s.value} onClick={() => look(s.value)}>
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Station>

          {checks.length > 0 && (
            <Station title="If" hint={draft.conditions.length ? "All of these have to be true." : "Optional. Without checks it takes everything."} ready={draft.conditions.length > 0}>
              <ul className="space-y-3">
                {draft.conditions.map((c, i) => (
                  <CheckRow key={i} subject={draft.subject} condition={c} projects={projects} onChange={(next) => setCheck(i, next)} />
                ))}
              </ul>
              {draft.conditions.length < 8 && (
                <button type="button" className={`btn btn-secondary ${draft.conditions.length ? "mt-3" : ""}`} onClick={() => patch({ conditions: [...draft.conditions, newCheck(checks[0])] })}>
                  <Plus aria-hidden /> Add a check
                </button>
              )}
            </Station>
          )}

          <Station title="Then" ready={draft.actions.length > 0}>
            <ul className="space-y-3">
              {draft.actions.map((a, i) => (
                <ActionRow key={i} action={a} draft={draft} onChange={(next) => setStep(i, next)} />
              ))}
            </ul>
            {draft.actions.length < 6 && (
              <label className={`relative block max-w-[260px] ${draft.actions.length ? "mt-3" : ""}`}>
                <span className="sr-only">Add a step</span>
                <select
                  className="field cursor-pointer font-semibold"
                  value=""
                  onChange={(e) => {
                    const info = stepsFor(draft.subject).find((s) => s.type === e.target.value);
                    if (info) patch({ actions: [...draft.actions, info.initial] });
                  }}
                >
                  <option value="">Add a step</option>
                  {stepsFor(draft.subject).map((s) => (
                    <option key={s.type} value={s.type}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </Station>
        </div>

        <aside className="plate p-6 lg:sticky lg:top-9" aria-label="Summary">
          <Circuit automation={draft} />
          <p className="mt-5 text-[18px] leading-relaxed" aria-live="polite">
            {describe(draft, projects)}
          </p>
          {hasSubject && draft.subject !== "none" && <Preview draft={draft} />}

          {writes && (
            <button type="button" role="switch" aria-checked={draft.ask_first} onClick={() => patch({ ask_first: !draft.ask_first })} className="mt-5 flex w-full items-center gap-5 border-t border-line pt-5 text-left">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Ask me first</span>
                <span className="block text-[15px] text-plate-ink-2">{draft.ask_first ? "Changes wait for your OK." : "Changes are made right away. You can undo them."}</span>
              </span>
              <span className="dip" data-on={draft.ask_first} aria-hidden />
            </button>
          )}

          {problem && (
            <p role="alert" className="mt-5 font-semibold">
              {problem}
            </p>
          )}
          <button type="submit" className="btn btn-primary mt-5 w-full" disabled={saving || (Boolean(saved) && !dirty)}>
            {saving ? "Saving…" : saved ? (dirty ? "Save changes" : "Saved") : "Save and switch on"}
          </button>
        </aside>
      </form>

      <ConfirmDialog open={leaving} title="Leave without saving?" body="What you changed here will be lost." confirmLabel="Leave" onConfirm={onDone} onClose={() => setLeaving(false)} />
    </div>
  );
}

/** One stop on the trace. The line below it lights up once it is filled in. */
function Station({ title, hint, ready, children }: { title: string; hint?: string; ready: boolean; children: ReactNode }) {
  return (
    <section className="station pb-10" data-ready={ready}>
      <span className="pad" data-filled={ready} aria-hidden />
      <h2 className="head text-[21px] leading-tight text-ink">{title}</h2>
      {hint && <p className="mt-1 text-ink-2">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* When                                                                       */
/* -------------------------------------------------------------------------- */

function TriggerFields({ draft, onChange }: { draft: AutomationDraft; onChange: (c: TriggerConfig) => void }) {
  const c = draft.trigger_config;
  if (draft.trigger_type === "task_moved")
    return (
      <div className="mt-5">
        <Select label="To" value={c.to ?? "any"} options={[{ value: "any", label: "Any stage" }, ...STAGES]} onChange={(to) => onChange({ to: to as TriggerConfig["to"] })} />
      </div>
    );
  if (draft.trigger_type !== "schedule") return null;
  const every = c.every ?? "weekday";
  return (
    <div className="mt-5">
      <div className="flex flex-wrap gap-3">
        <Select label="How often" value={every} options={EVERY} onChange={(v) => onChange({ every: v as Every, at: c.at ?? "09:00", ...((v === "week" || v === "month") && { day: 1 }) })} />
        {every === "week" && <Select label="Day" value={String(c.day ?? 1)} options={WEEKDAYS.map((label, i) => ({ value: String(i), label }))} onChange={(v) => onChange({ ...c, day: Number(v) })} />}
        {every === "month" && (
          <Select label="Day of the month" value={String(c.day ?? 1)} options={Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))} onChange={(v) => onChange({ ...c, day: Number(v) })} />
        )}
        {every !== "hour" && (
          <label className="block">
            <span className="field-label">Time</span>
            <input type="time" required className="field !w-[132px]" value={c.at ?? "09:00"} onChange={(e) => e.target.value && onChange({ ...c, at: e.target.value.slice(0, 5) })} />
          </label>
        )}
      </div>
      <p className="mt-2.5 text-[15px] text-ink-2">On your clock, {browserZone().replaceAll("_", " ")}. It runs with this page closed too.</p>
    </div>
  );
}

function HookAddress({ token }: { token: string | null | undefined }) {
  if (!token) return <p className="mt-4 text-ink-2">You get a private address when you save. Any service that can send JSON can call it.</p>;
  return (
    <div className="mt-5 max-w-[640px]">
      <label htmlFor="a-hook" className="field-label">
        Send a POST request here
      </label>
      <div className="flex gap-2">
        <input id="a-hook" readOnly className="field min-w-0 flex-1 font-mono !text-[14px]" value={hookAddress(token)} onFocus={(e) => e.target.select()} />
        <button type="button" className="btn btn-secondary !h-11" onClick={() => void copyHook(token)}>
          <Copy aria-hidden /> Copy
        </button>
      </div>
      <p className="mt-2 text-[15px] text-ink-2">Keep it private: anyone who has the address can set this off.</p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* If                                                                         */
/* -------------------------------------------------------------------------- */

function CheckRow({ subject, condition, projects, onChange }: { subject: Subject; condition: Condition; projects: Project[]; onChange: (c: Condition | null) => void }) {
  const infos = CHECKS[subject];
  const info = checkInfo(subject, condition) ?? infos[0];
  return (
    <li className="row-in flex items-start gap-2">
      <div className="flex min-w-0 flex-1 flex-wrap gap-2">
        <select
          aria-label="Check"
          className="field !w-auto min-w-0 max-w-full max-sm:!w-full sm:min-w-[230px]"
          value={info.id}
          onChange={(e) => {
            const next = infos.find((i) => i.id === e.target.value)!;
            // Same kind of value: keep what was typed
            onChange(next.input === info.input ? { ...condition, field: next.field, op: next.op } : newCheck(next));
          }}
        >
          {infos.map((i) => (
            <option key={i.id} value={i.id}>
              {i.label}
            </option>
          ))}
        </select>
        <ValueInput input={info.input} condition={condition} projects={projects} onChange={onChange} />
      </div>
      <RemoveButton label="Remove this check" onClick={() => onChange(null)} />
    </li>
  );
}

function ValueInput({ input, condition: c, projects, onChange }: { input: Input; condition: Condition; projects: Project[]; onChange: (c: Condition) => void }) {
  const set = (value: string) => onChange({ ...c, value });
  if (input === "none") return null;
  if (input === "days" || input === "mb")
    return (
      <span className="flex items-center gap-2.5 text-ink-2">
        <NumberField label={input === "days" ? "Days" : "Megabytes"} value={c.value ?? ""} onChange={set} />
        {input === "days" ? "days" : "MB"}
      </span>
    );
  if (input === "payload")
    return (
      <>
        <input aria-label="Field in the payload" className="field !w-auto min-w-0 flex-1 basis-36 font-mono" placeholder="issue.state" value={c.path ?? ""} onChange={(e) => onChange({ ...c, path: e.target.value.replace(/[^\w.-]/g, "") })} />
        <input aria-label="Value" className="field !w-auto min-w-0 flex-1 basis-36" placeholder="opened" value={c.value ?? ""} onChange={(e) => set(e.target.value)} />
      </>
    );
  if (input === "word" || input === "text")
    return (
      <input
        aria-label={input === "word" ? "Tag" : "Text"}
        className="field !w-auto min-w-0 flex-1 basis-40"
        placeholder={input === "word" ? "bug" : "invoice"}
        maxLength={80}
        value={c.value ?? ""}
        onChange={(e) => set(input === "word" ? cleanTag(e.target.value) : e.target.value)}
      />
    );
  const options: readonly Option[] = input === "project" ? [{ value: "", label: "Choose a project" }, ...projects.map((p) => ({ value: p.id, label: p.title }))] : input;
  return <Select hidden label="Value" value={c.value ?? ""} options={options} onChange={set} />;
}

/** Counts matches a moment after the last keystroke. */
function Preview({ draft }: { draft: AutomationDraft }) {
  const ready = draft.conditions.every((c) => checkInfo(draft.subject, c)?.input === "none" || c.value?.trim());
  const asked = useDebounced(JSON.stringify([draft.subject, draft.conditions]), 300);
  const { data, isError } = useQuery({
    queryKey: ["automation-preview", asked],
    queryFn: () => {
      const [subject, conditions] = JSON.parse(asked) as [Subject, Condition[]];
      return previewAutomation(subject, conditions, browserZone());
    },
    enabled: ready,
    placeholderData: keepPreviousData,
    staleTime: 10_000,
    retry: false,
  });
  const word = draft.subject.slice(0, -1);
  const more = data ? data.count - data.titles.length : 0;
  return (
    // Its height is kept, so the switch and button below don't move while typing
    <div className="mt-5 min-h-[86px] border-t border-line pt-5" aria-live="polite">
      {!ready ? (
        <p className="text-plate-ink-2">Fill in the check to see what matches.</p>
      ) : isError ? (
        <p className="text-plate-ink-2">Can&apos;t count the matches right now.</p>
      ) : data ? (
        <>
          <p className="font-semibold">{data.count === 0 ? `No ${word} matches right now` : `${data.count} ${word}${data.count === 1 ? " matches" : "s match"} right now`}</p>
          {data.count > 0 && (
            <p className="mt-1 break-words text-[15px] text-plate-ink-2">
              {data.titles.join(", ")}
              {more > 0 && ` and ${more} more`}
            </p>
          )}
        </>
      ) : (
        <p className="text-plate-ink-2">Counting…</p>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Then                                                                       */
/* -------------------------------------------------------------------------- */

function ActionRow({ action: a, draft, onChange }: { action: Action; draft: AutomationDraft; onChange: (a: Action | null) => void }) {
  const info = stepInfo(a.type);
  const hints = useMemo(() => placeholders(draft, a.type === "notify" || a.type === "webhook"), [draft, a.type]);
  return (
    <li className="row-in panel px-4 pb-4 pt-2.5">
      <div className="flex items-center gap-3">
        <info.icon className="h-[18px] w-[18px] shrink-0 text-ink-2" aria-hidden />
        <h3 className="min-w-0 flex-1 font-semibold text-ink">{info.label}</h3>
        <RemoveButton label={`Remove “${info.label}”`} onClick={() => onChange(null)} />
      </div>
      <div className="mt-2 flex flex-wrap items-end gap-3">
        {a.type === "set_status" && <Select hidden label="Stage" value={a.value} options={STAGES} onChange={(v) => onChange({ ...a, value: v as typeof a.value })} />}
        {a.type === "set_priority" && <Select hidden label="Priority" value={a.value} options={PRIORITIES} onChange={(v) => onChange({ ...a, value: v as typeof a.value })} />}
        {a.type === "set_project_status" && <Select hidden label="Status" value={a.value} options={PROJECT_STATUSES} onChange={(v) => onChange({ ...a, value: v as typeof a.value })} />}
        {(a.type === "add_tag" || a.type === "remove_tag") && <input aria-label="Tag" className="field max-w-[260px]" placeholder="follow-up" value={a.value} onChange={(e) => onChange({ ...a, value: cleanTag(e.target.value) })} />}
        {a.type === "set_due" && (
          <span className="flex items-center gap-2.5 text-ink-2">
            <NumberField label="Days" value={a.days} onChange={(days) => onChange({ ...a, days })} /> days after it runs
          </span>
        )}
        {a.type === "run_agent" && (
          <div className="min-w-0">
            <Select hidden label="Agent" value={a.agent} options={AGENTS.map((x) => ({ value: x.id, label: x.name }))} onChange={(v) => onChange({ ...a, agent: v as typeof a.agent })} />
            <p className="mt-2 text-[15px] text-ink-2">{AGENTS.find((x) => x.id === a.agent)?.blurb}</p>
          </div>
        )}
        {a.type === "create_task" && (
          <>
            <TemplateField label="Title" value={a.title} placeholder="Follow up on {{title}}" hints={hints} onChange={(title) => onChange({ ...a, title })} max={200} />
            <Select label="Priority" value={a.priority} options={PRIORITIES} onChange={(v) => onChange({ ...a, priority: v as typeof a.priority })} />
            <label className="block">
              <span className="field-label">Due in days</span>
              <NumberField label="Due in days" value={a.days} placeholder="No date" onChange={(days) => onChange({ ...a, days })} />
            </label>
            <label className="block">
              <span className="field-label">Tag</span>
              <input className="field !w-[140px]" placeholder="None" value={a.tag} onChange={(e) => onChange({ ...a, tag: cleanTag(e.target.value) })} />
            </label>
          </>
        )}
        {a.type === "notify" && <TemplateField label="Message" value={a.message} placeholder="{{count}} tasks need a look: {{list}}" hints={hints} onChange={(message) => onChange({ ...a, message })} max={300} />}
        {a.type === "webhook" && (
          <>
            <label className="block w-full">
              <span className="field-label">Address</span>
              <input type="url" inputMode="url" className="field" placeholder="https://hooks.slack.com/services/…" value={a.url} onChange={(e) => onChange({ ...a, url: e.target.value.trim() })} />
            </label>
            <TemplateField label="Message" value={a.message} placeholder="{{count}} tasks are late" hints={hints} onChange={(message) => onChange({ ...a, message })} max={300} />
            <p className="w-full text-[15px] text-ink-2">Works with Slack and Discord addresses, and sends the matches along as JSON.</p>
          </>
        )}
      </div>
    </li>
  );
}

/** Text with blanks the engine fills in. The buttons add one at the end. */
function TemplateField({ label, value, placeholder, hints, max, onChange }: { label: string; value: string; placeholder: string; hints: string[]; max: number; onChange: (v: string) => void }) {
  return (
    <div className="w-full">
      <label className="block">
        <span className="field-label">{label}</span>
        <input className="field" value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      </label>
      <p className="mt-2 flex flex-wrap items-center gap-2 text-[15px] text-ink-2">
        Insert
        {hints.map((h) => (
          <button key={h} type="button" className="chip font-mono transition-colors hover:border-gold hover:text-ink pointer-coarse:h-9" onClick={() => onChange(`${value}${value && !value.endsWith(" ") ? " " : ""}{{${h}}}`.slice(0, max))}>
            {h}
          </button>
        ))}
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Fields                                                                     */
/* -------------------------------------------------------------------------- */

function Select({ label, hidden, value, options, onChange }: { label: string; hidden?: boolean; value: string; options: readonly Option[]; onChange: (v: string) => void }) {
  return (
    <label className="block min-w-0">
      <span className={hidden ? "sr-only" : "field-label"}>{label}</span>
      <select className="field !w-auto min-w-[150px] max-w-full" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function NumberField({ label, value, placeholder, onChange }: { label: string; value: string; placeholder?: string; onChange: (v: string) => void }) {
  return <input aria-label={label} inputMode="numeric" className={`field ${placeholder ? "!w-[108px]" : "!w-[76px]"}`} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 3))} />;
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="btn btn-ghost btn-icon -mr-2 shrink-0" aria-label={label} onClick={onClick}>
      <X />
    </button>
  );
}
