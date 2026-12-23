"use client";

/**
 * LAYER STACK: NexusHub as a four-layer circuit board you can pull apart.
 * Assembled, it is one board. Exploded, each layer is one part of the site,
 * and the lit one is the part being talked about.
 *
 * Plain CSS 3D (globals.css, "Layer stack"): each layer is a flat drawing
 * lifted along z, so opening and closing it is transforms only.
 */

import { useRef, type CSSProperties, type PointerEvent } from "react";
import { TraceText } from "../ui/TraceText";

/** Bottom to top, as they sit on the board. */
export const LAYERS = ["automation", "files", "work", "map"] as const;
export type Layer = (typeof LAYERS)[number];

interface LayerStackProps {
  open: boolean;
  /** The lit layer: those above turn to glass, those below go dark. Null lights them all. */
  picked?: Layer | null;
  onPick?: (layer: Layer) => void;
  className?: string;
}

const ART: Record<Layer, () => React.ReactNode> = { automation: AutomationArt, files: FilesArt, work: WorkArt, map: MapArt };

export default function LayerStack({ open, picked = null, onPick, className = "" }: LayerStackProps) {
  const ref = useRef<HTMLDivElement>(null);
  const turn = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || !ref.current) return;
    const box = ref.current.getBoundingClientRect();
    ref.current.style.setProperty("--turn", `${((e.clientX - box.left) / box.width - 0.5) * 16}deg`);
  };
  return (
    <div
      ref={ref}
      aria-hidden
      className={`layer-stack ${className}`}
      data-open={open}
      onPointerMove={turn}
      onPointerLeave={() => ref.current?.style.removeProperty("--turn")}
    >
      <div className="layer-stack-scene">
        {/* Plated holes run through every layer and hold the stack together */}
        {[
          ["7%", "93%"],
          ["93%", "93%"],
          ["93%", "7%"],
        ].map(([left, top]) => (
          <span key={left + top} className="layer-post" style={{ left, top }} />
        ))}
        {LAYERS.map((layer, i) => {
          const Art = ART[layer];
          return (
            <div
              key={layer}
              className="layer"
              data-dim={picked !== null && i < LAYERS.indexOf(picked)}
              data-over={picked !== null && i > LAYERS.indexOf(picked)}
              data-layer={layer}
              style={{ "--i": i } as CSSProperties}
              onClick={onPick && (() => onPick(layer))}
            >
              <div className="layer-face">
                <Art />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* The drawings, all on a 400 by 400 sheet ---------------------------------- */

const Sheet = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full" fill="none" strokeLinejoin="round">
    {children}
  </svg>
);

/** Chips where the dashboard has them, wired to the one in the middle. */
function MapArt() {
  const chips = [
    [60, 62],
    [170, 44],
    [284, 62],
    [44, 176],
    [300, 176],
    [84, 280],
    [270, 280],
  ];
  return (
    <>
      <Sheet>
        <g stroke="var(--plate-ink)" strokeOpacity="0.45" strokeWidth="3.5">
          <path d="M88 100V130L138 180H150M96 100V122L150 176M200 82V150M318 100V130L268 180H250M80 206H150M250 206H300M112 280V262L160 214M298 280V262L240 214" />
        </g>
        {chips.map(([x, y]) => (
          <g key={`${x}`}>
            <path d={`M${x - 6} ${y + 9}h68M${x - 6} ${y + 20}h68M${x - 6} ${y + 31}h68`} stroke="var(--gold)" strokeWidth="5" />
            <path d={`M${x + 9} ${y}h47v40h-56v-31Z`} fill="oklch(0.16 0.008 35)" />
          </g>
        ))}
        <path d="M142 172h116M142 188h116M142 204h116M142 220h116M168 146v112M184 146v112M200 146v112M216 146v112M232 146v112" stroke="var(--gold)" strokeWidth="6" />
        <path d="M166 152h86v96h-104v-78Z" fill="oklch(0.13 0.008 35)" />
        <path d="m176 184 18 17-18 17M206 220h24" stroke="oklch(0.62 0.23 27.5)" strokeWidth="7" strokeLinecap="round" />
      </Sheet>
      <TraceText weight={104} className="absolute bottom-[4%] left-[7%] whitespace-nowrap text-[3.6cqw] leading-none text-plate-ink">
        NEXUSHUB
      </TraceText>
    </>
  );
}

/** Bare copper: tasks as pads, wired to their projects. */
function WorkArt() {
  const rows = [70, 134, 198, 262, 326];
  return (
    <Sheet>
      <g stroke="var(--gold-deep)" strokeWidth="6">
        {rows.map((y, i) => (
          <path key={y} d={`M96 ${y}H${170 + i * 10}l24 ${i % 2 ? -24 : 24}H352`} />
        ))}
      </g>
      {rows.map((y, i) => (
        <g key={y}>
          <path d={`M46 ${y - 20}h50v40h-60v-30Z`} fill="var(--gold)" />
          {[0, 1, 2].map((n) => (
            <circle key={n} cx={240 + n * 48} cy={y + (i % 2 ? -24 : 24)} r="11" fill={n + i > 3 ? "var(--surface-1)" : "var(--gold)"} stroke="var(--gold)" strokeWidth="6" />
          ))}
        </g>
      ))}
    </Sheet>
  );
}

/** A memory die, one cell per file. */
function FilesArt() {
  return (
    <Sheet>
      <g fill="var(--plate-2)">
        <path d="M48 48h178v196h-178ZM234 48h118v112h-118ZM234 168h54v76h-54ZM296 168h56v76h-56ZM48 252h112v100h-112ZM168 252h184v100h-184Z" />
      </g>
      <path d="M48 96h178M48 144h178M48 192h178M108 48v196M168 48v196M234 104h118M294 48v112M48 302h112M168 302h184M230 252v100M292 252v100" stroke="var(--plate-ink)" strokeOpacity="0.16" strokeWidth="2" />
      <path d="M60 24h280M60 376h280" stroke="var(--gold)" strokeWidth="13" strokeDasharray="14 14" />
    </Sheet>
  );
}

/** A loop with a stop on it: agents work, then wait for you. */
function AutomationArt() {
  const loop = "M120 70H280L330 120V280L280 330H120L70 280V120Z";
  return (
    <Sheet>
      <path d={loop} stroke="var(--line-strong)" strokeWidth="8" />
      <path d={loop} stroke="var(--signal)" strokeWidth="8" pathLength={100} className="current" />
      <path d="M150 150h100v100h-100Z" stroke="var(--line-strong)" strokeWidth="5" strokeDasharray="10 10" />
      <g fill="var(--surface-1)" stroke="var(--ink-2)" strokeWidth="8">
        <circle cx="120" cy="70" r="16" />
        <circle cx="330" cy="120" r="16" />
        <circle cx="280" cy="330" r="16" />
      </g>
      <circle cx="70" cy="280" r="21" fill="var(--gold)" />
    </Sheet>
  );
}
