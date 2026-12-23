"use client";

/**
 * LAYER STACK: NexusHub as a four-layer circuit board you can pull apart.
 * Assembled, it is one board. Exploded, each layer is one part of the site,
 * and the lit one is the part being talked about.
 *
 * Plain CSS 3D (globals.css, "Layer stack"): each layer is a slab with two
 * visible sides, lifted along z, and the chips on top are real boxes. Opening
 * and closing it is transforms only.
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
    ref.current.style.setProperty("--turn", `${((e.clientX - box.left) / box.width - 0.5) * 12}deg`);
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
        {/* Standoffs run through every layer and hold the stack together */}
        {[
          ["4%", "96%"],
          ["96%", "96%"],
          ["96%", "4%"],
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
              <span className="layer-side layer-side-x" />
              <span className="layer-side layer-side-y" />
              <div className="layer-face">
                <Art />
              </div>
              {layer === "map" && (
                <div className="layer-parts">
                  {PARTS.map((p) => (
                    <Part key={`${p.x}-${p.y}`} {...p} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* Parts with height, on the top layer --------------------------------------- */

/** Position and size on a 400 unit sheet. */
interface PartProps {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Height above the board */
  z: number;
  kind?: "cpu" | "cap";
}

const CHIPS: [x: number, y: number][] = [
  [52, 56],
  [172, 40],
  [292, 56],
  [40, 176],
  [304, 176],
  [76, 296],
  [268, 296],
];
const PARTS: PartProps[] = [
  ...CHIPS.map(([x, y]) => ({ x, y, w: 56, h: 40, z: 5 })),
  { x: 150, y: 150, w: 100, h: 100, z: 8, kind: "cpu" },
  // Decoupling capacitors, in rows beside the chip they feed
  ...[0, 1, 2, 3, 4].map((n) => ({ x: 158 + n * 18, y: 272, w: 9, h: 6, z: 4, kind: "cap" as const })),
  ...[0, 1, 2].map((n) => ({ x: 128, y: 172 + n * 18, w: 6, h: 9, z: 4, kind: "cap" as const })),
];

/** One component: a top and the two sides that face the viewer. */
function Part({ x, y, w, h, z, kind }: PartProps) {
  const pct = (n: number) => `${n / 4}%`;
  return (
    <span className="layer-part" data-kind={kind} style={{ left: pct(x), top: pct(y), width: pct(w), height: pct(h), "--z": `${z / 6}cqw` } as CSSProperties}>
      <span className="layer-part-x" />
      <span className="layer-part-y" />
      <span className="layer-part-top">
        {kind === "cpu" && (
          <svg viewBox="0 0 100 100" className="h-full w-full" fill="none">
            <circle cx="12" cy="12" r="2.5" fill="oklch(0.5 0.006 60)" />
            <path d="m38 38 13 12-13 12M57 64h16" stroke="oklch(0.62 0.17 27)" strokeWidth="4" />
          </svg>
        )}
      </span>
    </span>
  );
}

/* The drawings, all on a 400 by 400 sheet ---------------------------------- */

type Point = [number, number];

/** Parallel traces: the same route shifted sideways, mitred at every bend. */
function bundle(route: Point[], count: number, gap: number) {
  const normal = (a: Point, b: Point): Point => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
  };
  return Array.from({ length: count }, (_, i) => {
    const off = (i - (count - 1) / 2) * gap;
    return route
      .map((p, n) => {
        const into = normal(route[Math.max(0, n - 1)], route[Math.max(1, n)]);
        const out = normal(route[Math.min(route.length - 2, n)], route[Math.min(route.length - 1, n + 1)]);
        const k = off / (1 + into[0] * out[0] + into[1] * out[1]);
        return `${n ? "L" : "M"}${(p[0] + (into[0] + out[0]) * k).toFixed(1)} ${(p[1] + (into[1] + out[1]) * k).toFixed(1)}`;
      })
      .join("");
  }).join("");
}

const Sheet = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full" fill="none" strokeLinejoin="miter">
    {children}
  </svg>
);

/** Ground vias stitched around the rim, as on any multilayer board. */
const STITCHING = Array.from({ length: 24 }, (_, i) => 20 + i * 15.65)
  .flatMap((n) => [`M${n - 1} 9h2`, `M${n - 1} 391h2`, `M8 ${n}h2`, `M390 ${n}h2`])
  .join("");

const MAP_WIRES = [
  bundle([[80, 96], [80, 122], [128, 170], [150, 170]], 5, 5),
  bundle([[200, 80], [200, 150]], 7, 5),
  bundle([[320, 96], [320, 122], [272, 170], [250, 170]], 5, 5),
  bundle([[96, 200], [150, 200]], 6, 5),
  bundle([[250, 200], [304, 200]], 6, 5),
  bundle([[104, 296], [104, 278], [152, 230]], 4, 5),
  bundle([[296, 296], [296, 278], [248, 230]], 4, 5),
  bundle([[132, 316], [268, 316]], 4, 5),
].join("");

/** Chips where the dashboard has them, wired to the one in the middle. */
function MapArt() {
  // Each chip's leads show as a fringe of short bars around its body
  const leads = CHIPS.map(([x, y]) => [0, 1, 2, 3, 4, 5].map((n) => `M${x - 5} ${y + 5 + n * 6}h66`).join("")).join("");
  const socket = Array.from({ length: 14 }, (_, n) => `M143 ${157 + n * 6.6}h114M${157 + n * 6.6} 143v114`).join("");
  return (
    <>
      <Sheet>
        <path d={MAP_WIRES} stroke="var(--plate-ink)" strokeOpacity="0.26" strokeWidth="1.5" />
        <path d={STITCHING} stroke="var(--gold)" strokeOpacity="0.7" strokeWidth="2" />
        <path d={leads} stroke="var(--gold)" strokeWidth="2.4" />
        <path d={socket} stroke="var(--gold)" strokeWidth="2.6" />
        {/* Printed outlines, with the pin-1 corner open */}
        <path d={CHIPS.map(([x, y]) => `M${x + 6} ${y - 8}H${x + 65}V${y + 48}H${x - 9}V${y + 6}`).join("")} stroke="var(--plate-ink)" strokeOpacity="0.4" strokeWidth="1" />
        <path d="M152 134H266V266H134V152" stroke="var(--plate-ink)" strokeOpacity="0.4" strokeWidth="1" />
      </Sheet>
      <TraceText weight={70} className="absolute bottom-[5.5%] left-[5.5%] whitespace-nowrap text-[2.3cqw] leading-none text-plate-ink">
        NEXUSHUB
      </TraceText>
    </>
  );
}

/** Bare copper: tasks as pads, wired to their projects. */
function WorkArt() {
  const rows = [62, 128, 194, 260, 326];
  const jog = (i: number) => (i % 2 ? -20 : 20);
  return (
    <Sheet>
      <path d={STITCHING} stroke="var(--gold)" strokeOpacity="0.55" strokeWidth="2" />
      <path
        d={rows.map((y, i) => bundle([[92, y], [168 + i * 12, y], [188 + i * 12, y + jog(i)], [366, y + jog(i)]], 5, 5)).join("")}
        stroke="var(--gold-deep)"
        strokeWidth="1.6"
      />
      {rows.map((y, i) => (
        <g key={y}>
          <path d={[0, 1, 2, 3, 4].map((n) => `M40 ${y - 14 + n * 7}h52`).join("")} stroke="var(--gold)" strokeWidth="3.6" />
          {[0, 1, 2].map((n) => (
            <circle key={n} cx={258 + n * 42} cy={y + jog(i)} r="8.5" fill={n + i > 3 ? "var(--surface-1)" : "var(--gold)"} stroke="var(--gold)" strokeWidth="2.5" />
          ))}
        </g>
      ))}
    </Sheet>
  );
}

/** A memory die, one block per file, ruled like an array of bits. */
function FilesArt() {
  const blocks = "M36 44h186v204h-186ZM230 44h134v120h-134ZM230 172h62v76h-62ZM300 172h64v76h-64ZM36 256h118v100h-118ZM162 256h202v100h-202Z";
  return (
    <Sheet>
      <defs>
        <pattern id="bits" width="8" height="8" patternUnits="userSpaceOnUse">
          <path d="M0 0H8M0 0V8" stroke="var(--plate-ink)" strokeOpacity="0.13" strokeWidth="1" />
        </pattern>
      </defs>
      <path d={blocks} fill="var(--plate-2)" />
      <path d={blocks} fill="url(#bits)" stroke="var(--plate-ink)" strokeOpacity="0.28" strokeWidth="1" />
      <path d="M36 24h328M36 376h328" stroke="var(--gold)" strokeWidth="8" strokeDasharray="5 6" />
    </Sheet>
  );
}

/** A loop with a stop on it: agents work, then wait for you. */
function AutomationArt() {
  const loop = "M128 64H272L336 128V272L272 336H128L64 272V128Z";
  return (
    <Sheet>
      <path d={STITCHING} stroke="var(--gold)" strokeOpacity="0.45" strokeWidth="2" />
      <path d={bundle([[128, 64], [272, 64], [336, 128], [336, 272], [272, 336], [128, 336], [64, 272], [64, 128], [128, 64]], 5, 7)} stroke="var(--line-strong)" strokeWidth="1.6" />
      <path d={loop} stroke="var(--signal)" strokeWidth="2.4" pathLength={100} className="current" />
      <path d="M150 150h100v100h-100Z" stroke="var(--line-strong)" strokeWidth="1.5" strokeDasharray="5 5" />
      <g fill="var(--surface-1)" stroke="var(--ink-2)" strokeWidth="2.5">
        <circle cx="128" cy="64" r="10" />
        <circle cx="336" cy="128" r="10" />
        <circle cx="272" cy="336" r="10" />
      </g>
      <circle cx="64" cy="272" r="13" fill="var(--gold)" />
    </Sheet>
  );
}
