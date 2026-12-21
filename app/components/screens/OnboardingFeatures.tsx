"use client";

/**
 * ONBOARDING 2/3 — what's inside, one tile per real module, each with a
 * small diagram or fragment of the actual UI.
 */

import { motion } from "motion/react";
import { ArrowLeft, ArrowRight, Boxes, CheckSquare, FolderGit2, Workflow } from "lucide-react";
import Link from "next/link";
import { EASE_OUT } from "../ui/kit";

interface OnboardingFeaturesProps {
  onNext: () => void;
  onSkip: () => void;
}

const FEATURES = [
  {
    icon: Boxes,
    title: "A 3D system map",
    body: "The dashboard is a motherboard. Every chip is a screen, wired to the Co-Pilot core. Click one to open it.",
    visual: "hub",
  },
  {
    icon: Workflow,
    title: "Agents with an approve button",
    body: "Triage, Plan my week, Audit projects and Storage report read your data, show each step, then wait for your OK.",
    visual: "lanes",
  },
  {
    icon: CheckSquare,
    title: "A board you can type into",
    body: "Four columns, priorities and due dates. Press ⌘K anywhere and type a task the way you'd say it.",
    visual: "command",
  },
  {
    icon: FolderGit2,
    title: "Projects and files",
    body: "Link repos and live demos, track stars, and keep assets in Supabase storage with a quota you can see.",
    visual: "bars",
  },
] as const;

export default function OnboardingFeatures({ onNext }: OnboardingFeaturesProps) {
  return (
    <div>
      <motion.div
        className="mb-8 max-w-2xl sm:mb-12"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: EASE_OUT }}
      >
        <p className="eyebrow mb-4">02 · What&apos;s inside</p>
        <h1 className="display text-ink">Four tools, one keyboard shortcut.</h1>
      </motion.div>

      <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4">
        {FEATURES.map((f, i) => (
          <motion.li
            key={f.title}
            className="panel group flex flex-col overflow-hidden"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EASE_OUT, delay: 0.08 + [0, 0.05, 0.11, 0.14][i] }}
          >
            <div className="relative h-32 border-b border-line bg-surface-0/60 sm:h-36">
              <Visual kind={f.visual} />
            </div>
            <div className="flex flex-1 gap-3 p-5">
              <f.icon className="mt-0.5 h-5 w-5 shrink-0 text-signal" strokeWidth={1.75} />
              <div>
                <h2 className="text-base font-semibold text-ink">{f.title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-ink-2">{f.body}</p>
              </div>
            </div>
          </motion.li>
        ))}
      </ul>

      <div className="mt-8 flex flex-col-reverse gap-3 sm:mt-10 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/onboarding/welcome" className="btn btn-ghost btn-lg">
          <ArrowLeft /> Back
        </Link>
        <button type="button" onClick={onNext} className="btn btn-primary btn-lg group">
          Choose how to get in <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>
    </div>
  );
}

/** Small diagrams: a hub with branches, parallel lanes, a command line, bars */
function Visual({ kind }: { kind: (typeof FEATURES)[number]["visual"] }) {
  if (kind === "hub") {
    const nodes = [
      [22, 28],
      [78, 28],
      [22, 72],
      [78, 72],
      [50, 14],
      [50, 86],
    ];
    return (
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
        {nodes.map(([x, y], i) => (
          <g key={i}>
            <path d={`M50 50 L${x} 50 L${x} ${y}`} fill="none" stroke="var(--line-strong)" strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
            <path
              d={`M50 50 L${x} 50 L${x} ${y}`}
              fill="none"
              stroke="var(--signal)"
              strokeWidth="1.4"
              vectorEffect="non-scaling-stroke"
              strokeDasharray="6 120"
              className="[animation:dash_3s_linear_infinite]"
              style={{ animationDelay: `${i * 0.4}s` }}
            />
          </g>
        ))}
        {nodes.map(([x, y], i) => (
          <rect key={`n${i}`} x={x - 5} y={y - 6} width="10" height="12" rx="1" fill="var(--surface-2)" stroke="var(--line-strong)" strokeWidth="0.5" vectorEffect="non-scaling-stroke" />
        ))}
        <rect x="41" y="38" width="18" height="24" rx="1.5" fill="var(--signal-soft)" stroke="var(--signal)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </svg>
    );
  }
  if (kind === "lanes") {
    return (
      <div className="absolute inset-0 flex items-center gap-3 px-6" aria-hidden>
        <span className="grid h-9 w-14 place-items-center rounded-[var(--radius-xs)] border border-line-strong bg-surface-2 font-mono text-[10px] text-ink-2">read</span>
        <span className="h-px w-6 bg-line-strong" />
        <span className="grid h-12 w-16 place-items-center rounded-[var(--radius-xs)] border border-signal/50 bg-signal-soft font-mono text-[10px] text-signal">agent</span>
        <div className="flex flex-1 flex-col gap-2">
          {["propose", "approve", "apply"].map((l, i) => (
            <div key={l} className="relative flex items-center gap-2">
              <span className="relative h-px flex-1 overflow-hidden bg-line-strong">
                <span className="absolute inset-y-0 w-1/3 bg-signal [animation:slide-x_2.8s_var(--ease-in-out)_infinite]" style={{ animationDelay: `${i * 0.35}s` }} />
              </span>
              <span className="w-16 rounded-[var(--radius-xs)] border border-line bg-surface-2 px-2 py-1 text-center font-mono text-[10px] text-ink-2">{l}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (kind === "command") {
    return (
      <div className="absolute inset-0 grid place-items-center px-5" aria-hidden>
        <div className="w-full max-w-sm rounded-[var(--radius-sm)] border border-line-strong bg-surface-1 px-3 py-2.5 shadow-[var(--elevation-2)]">
          <p className="truncate font-mono text-[12px] text-ink">
            <span className="text-signal">›</span> new task Ship demo <span className="text-[var(--warning)]">!high</span>{" "}
            <span className="text-ink-2">#portfolio</span> <span className="text-ink-2">due fri</span>
            <span className="cursor-blink ml-0.5 inline-block h-3.5 w-[7px] translate-y-0.5 bg-ink" />
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="absolute inset-0 flex items-end gap-2 px-6 pb-5" aria-hidden>
      {[38, 62, 45, 80, 54, 70, 30, 66].map((h, i) => (
        <span key={i} className={`flex-1 rounded-t-[2px] ${i === 3 ? "bg-signal" : "bg-surface-3"}`} style={{ height: `${h}%` }} />
      ))}
    </div>
  );
}
