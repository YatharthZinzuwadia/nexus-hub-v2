"use client";

/**
 * INSPECTOR: what you can change about the story on the canvas, the code for
 * exactly what it shows, and the callbacks it has fired.
 */

import { useId, useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { codeFor, controlFor, type Args, type ArgType, type Story } from "@/lib/design/csf";

export interface LoggedEvent {
  key: number;
  name: string;
  detail: string;
}

interface InspectorProps {
  story: Story;
  args: Args;
  edited: boolean;
  onChange: (key: string, value: unknown) => void;
  onReset: () => void;
  events: LoggedEvent[];
}

type Tab = "controls" | "code" | "events";

export default function Inspector({ story, args, edited, onChange, onReset, events }: InspectorProps) {
  const rows = Object.entries(story.argTypes).filter(([, t]) => !(t.table as { disable?: boolean } | undefined)?.disable);
  const hasCallbacks = rows.some(([, t]) => t.action);
  const tabs: { id: Tab; label: string }[] = [
    ...(rows.length ? [{ id: "controls" as const, label: "Controls" }] : []),
    { id: "code", label: "Code" },
    ...(hasCallbacks ? [{ id: "events" as const, label: events.length ? `Events ${events.length}` : "Events" }] : []),
  ];
  // The choice carries over between stories; a story without that tab shows its first one
  const [picked, setPicked] = useState<Tab>("controls");
  const tab = tabs.some((t) => t.id === picked) ? picked : tabs[0].id;
  const baseId = useId();

  return (
    <section aria-label="Inspector" className="panel min-w-0 overflow-hidden">
      <div className="flex min-h-12 items-center justify-between gap-2 border-b border-line px-3">
        <div className="segmented" role="tablist" aria-label="Inspector">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`${baseId}-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`${baseId}-panel`}
              onClick={() => setPicked(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab === "controls" && edited && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onReset}>
            Reset
          </button>
        )}
      </div>

      <div role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-${tab}`}>
        {tab === "controls" && (
          <ul className="divide-y divide-line">
            {rows.map(([key, type]) => (
              <ControlRow key={`${story.id}-${key}`} name={key} type={type} value={args[key]} onChange={(v) => onChange(key, v)} />
            ))}
          </ul>
        )}
        {tab === "code" && <Code text={codeFor(story, args)} />}
        {tab === "events" &&
          (events.length ? (
            <ol className="max-h-72 divide-y divide-line overflow-y-auto font-mono text-[14.5px]">
              {events.map((e) => (
                <li key={e.key} className="flex gap-3 px-4 py-2.5">
                  <span className="shrink-0 text-ink">{e.name}</span>
                  <span className="truncate text-ink-2">{e.detail}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="px-4 py-6 text-[15px] text-ink-2">Use the component above. Everything it reports shows up here.</p>
          ))}
      </div>
    </section>
  );
}

/** One prop: name and purpose, then the control that edits it. */
function ControlRow({ name, type, value, onChange }: { name: string; type: ArgType; value: unknown; onChange: (v: unknown) => void }) {
  const id = useId();
  const control = controlFor(type);
  return (
    <li className="grid gap-x-6 gap-y-2.5 px-4 py-3 sm:grid-cols-[minmax(0,22rem)_minmax(0,20rem)] sm:items-center sm:justify-between lg:justify-start 2xl:grid-cols-1">
      <div className="min-w-0">
        <label htmlFor={control ? id : undefined} className="block font-mono text-[15px] text-ink">
          {name}
        </label>
        {type.description && <p className="mt-0.5 text-[15px] leading-snug text-ink-2">{type.description}</p>}
      </div>
      {control ? (
        <Control id={id} name={name} type={type} value={value} onChange={onChange} />
      ) : (
        type.action && <span className="font-mono text-[14.5px] text-ink-3">callback, see Events</span>
      )}
    </li>
  );
}

function Control({ id, name, type, value, onChange }: { id: string; name: string; type: ArgType; value: unknown; onChange: (v: unknown) => void }) {
  const control = controlFor(type)!;
  const options = type.options ?? [];
  switch (control.type) {
    case "boolean":
      return (
        <button
          id={id}
          type="button"
          role="switch"
          aria-checked={Boolean(value)}
          aria-label={name}
          onClick={() => onChange(!value)}
          // The padding grows the touch target past the 24px switch
          className="-my-2 w-fit py-2 pointer-coarse:py-3"
        >
          <span className={`block h-6 w-10 rounded-full border p-[3px] transition-colors duration-150 ${value ? "border-transparent bg-gold" : "border-line-strong bg-surface-3"}`}>
            <span className={`block h-4 w-4 rounded-full transition-transform duration-150 ease-out ${value ? "translate-x-4 bg-gold-ink" : "bg-ink-2"}`} />
          </span>
        </button>
      );
    case "select":
      return (
        <select id={id} className="field" value={String(value ?? options[0] ?? "")} onChange={(e) => onChange(e.target.value)}>
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      );
    case "inline-radio":
      return (
        <div className="segmented w-fit" role="group" aria-label={name}>
          {options.map((o) => (
            <button key={o} type="button" aria-pressed={value === o} onClick={() => onChange(o)}>
              {o}
            </button>
          ))}
        </div>
      );
    case "range":
      return (
        <div className="flex items-center gap-3">
          <input
            id={id}
            type="range"
            min={control.min}
            max={control.max}
            step={control.step}
            value={Number(value)}
            onChange={(e) => onChange(Number(e.target.value))}
            className="h-8 min-w-0 flex-1 accent-[var(--signal)]"
          />
          <output htmlFor={id} className="w-12 text-right font-mono text-[14.5px] tabular-nums text-ink-2">
            {String(value)}
          </output>
        </div>
      );
    case "number":
      return <input id={id} type="number" className="field" value={Number(value)} onChange={(e) => onChange(Number(e.target.value))} />;
    default:
      return <input id={id} type="text" className="field" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
  }
}

/** Splits code into strings, tag names and the rest: enough colour to scan by. */
const TOKENS = /("[^"\n]*"|`[^`]*`)|(<\/?[A-Za-z.]+|\/?>)|(\b(?:import|from|true|false|undefined)\b)/g;

function highlight(text: string) {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKENS)) {
    out.push(text.slice(last, m.index));
    out.push(
      <span key={m.index} className={m[1] ? "text-ink" : m[2] ? "text-signal" : "text-ink-3"}>
        {m[0]}
      </span>,
    );
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}

function Code({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Couldn't copy. Select the code instead.");
    }
  };
  return (
    <div className="relative">
      <pre className="overflow-x-auto p-4 pr-14 text-[15px] leading-relaxed text-ink-2">
        <code>{highlight(text)}</code>
      </pre>
      <button type="button" className="btn btn-ghost btn-icon btn-sm absolute right-2 top-2.5" onClick={copy} aria-label={copied ? "Copied" : "Copy code"}>
        {copied ? <Check className="text-[var(--success)]" /> : <Copy />}
      </button>
    </div>
  );
}
