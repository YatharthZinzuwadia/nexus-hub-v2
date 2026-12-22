/**
 * The picture on each overview tile: a small piece of the section itself,
 * built from the site's own tokens and components. Still at rest; the tile's
 * hover (the `group` class on it) wakes one thing up.
 */

import { ArrowRight, Check, Plus } from "lucide-react";
import type { SectionId } from "@/lib/design/library";
import type { Project } from "@/lib/types/database";
import { ProjectCover } from "../ui/ProjectCover";

/** Only the fields the cover reads. */
const BOARD = { id: "trace", title: "Nexus Hub", featured_image: null } as unknown as Project;

export default function SectionVisual({ id }: { id: SectionId }) {
  return (
    <div className="relative h-36 overflow-hidden border-b border-line bg-surface-0 sm:h-40" aria-hidden>
      {VISUALS[id]()}
    </div>
  );
}

const VISUALS: Record<SectionId, () => React.ReactNode> = {
  foundations: () => (
    <div className="flex h-full">
      <div className="flex w-2/5 items-end gap-3 p-5 leading-none">
        <span className="text-6xl font-semibold tracking-tight text-ink">Aa</span>
        <span className="font-mono text-2xl text-ink-3">01</span>
      </div>
      <div className="flex flex-1">
        {["--surface-1", "--surface-2", "--surface-3", "--ink-3", "--ink-1", "--signal"].map((t) => (
          <span key={t} className="h-full flex-1" style={{ background: `var(${t})` }} />
        ))}
      </div>
    </div>
  ),

  components: () => (
    <div className="grid h-full content-center justify-items-start gap-3 px-6">
      <div className="flex items-center gap-2">
        <span className="btn btn-primary btn-sm">
          <Plus /> New
        </span>
        <span className="btn btn-secondary btn-sm">Cancel</span>
        <span className="kbd ml-1">⌘K</span>
      </div>
      <div className="flex items-center gap-2">
        <span className="chip">#typescript</span>
        <span className="chip border-signal/35 bg-signal-soft text-signal">urgent</span>
      </div>
      <div className="flex h-9 w-full max-w-64 items-center rounded-[var(--radius-sm)] border border-line bg-surface-2 px-3 text-[13px] text-ink-3">
        Ship the demo video
      </div>
    </div>
  ),

  // The site's main curve, with a dot that rides the axis it eases along
  animation: () => (
    <div className="grid h-full grid-cols-[1fr_auto] items-center gap-5 px-6">
      <div className="flex h-5 items-center rounded-full bg-surface-2">
        <div className="w-full transition-transform duration-700 ease-out group-hover:translate-x-[calc(100%-20px)] motion-reduce:transition-none">
          <span className="block h-5 w-5 rounded-full bg-signal" />
        </div>
      </div>
      <svg viewBox="-2 -2 84 84" className="h-24 w-24">
        <path d="M0 80 H80 M0 80 V0" stroke="var(--line-strong)" fill="none" />
        {/* cubic-bezier(0.23, 1, 0.32, 1) on an 80-unit square */}
        <path d="M0 80 C18.4 0 25.6 0 80 0" stroke="var(--signal)" strokeWidth="2" fill="none" />
      </svg>
    </div>
  ),

  // Isometric board: a base slab and three chips, one lit
  "3d": () => (
    <svg viewBox="0 0 240 150" className="h-full w-full" fill="none" strokeLinejoin="round">
      <path d="M120 28 L212 74 L120 120 L28 74 Z" fill="var(--surface-1)" stroke="var(--line-strong)" />
      <path d="M28 74 V82 L120 128 L212 82 V74 L120 120 Z" fill="var(--surface-3)" stroke="var(--line-strong)" />
      <path d="M120 74 L74 73 M120 74 L166 73 M120 74 L120 44" stroke="var(--line-strong)" />
      <IsoChip x={74} y={73} s={14} />
      <IsoChip x={166} y={73} s={14} />
      <IsoChip x={120} y={45} s={12} />
      <g className="transition-transform duration-300 ease-out group-hover:-translate-y-1.5 motion-reduce:transition-none">
        <IsoChip x={120} y={78} s={24} lit />
      </g>
    </svg>
  ),

  flows: () => (
    <svg viewBox="0 0 240 150" className="h-full w-full" fill="none">
      {["M74 75 H118 V37 H162", "M74 75 H162", "M74 75 H118 V113 H162"].map((d) => (
        <g key={d}>
          <path d={d} stroke="var(--line-strong)" />
          {/* pathLength 100 lets one dash rule fit three different lengths */}
          <path
            d={d}
            pathLength={100}
            stroke="var(--signal)"
            strokeWidth="1.5"
            strokeDasharray="100"
            className="transition-[stroke-dashoffset] duration-500 ease-out [stroke-dashoffset:100] group-hover:[stroke-dashoffset:0] motion-reduce:transition-none"
          />
        </g>
      ))}
      <rect x="26" y="60" width="48" height="30" rx="4" fill="var(--signal-soft)" stroke="var(--signal)" />
      {[22, 60, 98].map((y) => (
        <rect key={y} x="162" y={y} width="48" height="30" rx="4" fill="var(--surface-2)" stroke="var(--line-strong)" />
      ))}
    </svg>
  ),

  micro: () => <ProjectCover project={BOARD} />,

  responsive: () => (
    <div className="flex h-full items-end justify-center gap-3 px-6 pt-6">
      {[
        ["w-40 h-24", "grid-cols-4"],
        ["w-20 h-20", "grid-cols-2"],
        ["w-10 h-16", "grid-cols-1"],
      ].map(([frame, cols], i) => (
        <div key={frame} className={`${frame} rounded-t-[6px] border border-b-0 border-line-strong bg-surface-1 p-1.5`}>
          <div className={`grid gap-1 ${cols}`}>
            {/* The same four tiles, reflowed */}
            {[0, 1, 2, 3].map((n) => (
              <span key={n} className={`h-2.5 rounded-[2px] ${n === 0 && i === 2 ? "bg-signal" : "bg-surface-3"}`} />
            ))}
          </div>
        </div>
      ))}
    </div>
  ),

  notifications: () => (
    <div className="grid h-full place-items-center px-6">
      <div className="flex w-full max-w-64 items-center gap-3 rounded-[var(--radius-md)] border border-line-strong bg-surface-2 px-4 py-3 shadow-[var(--elevation-3)] transition-transform duration-300 ease-out group-hover:-translate-y-1 motion-reduce:transition-none">
        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--success)] text-surface-0">
          <Check className="h-3 w-3" strokeWidth={3} />
        </span>
        <span className="flex-1 text-[13px] text-ink">Project saved</span>
        <ArrowRight className="h-3.5 w-3.5 text-ink-3" />
      </div>
    </div>
  ),
};

/** An isometric chip centred on x,y; s is half its width. */
function IsoChip({ x, y, s, lit }: { x: number; y: number; s: number; lit?: boolean }) {
  const h = s / 2; // 2:1 isometric, so height is half the width
  const t = s / 3; // thickness
  const stroke = lit ? "var(--signal)" : "var(--line-strong)";
  return (
    <g stroke={stroke}>
      <path d={`M${x - s} ${y - t} V${y} L${x} ${y + h} L${x + s} ${y} V${y - t} L${x} ${y + h - t} Z`} fill="var(--surface-3)" />
      <path
        d={`M${x} ${y - h - t} L${x + s} ${y - t} L${x} ${y + h - t} L${x - s} ${y - t} Z`}
        fill={lit ? "color-mix(in oklch, var(--signal) 28%, var(--surface-1))" : "var(--surface-2)"}
      />
    </g>
  );
}
