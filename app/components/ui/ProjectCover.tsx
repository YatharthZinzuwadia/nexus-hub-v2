/**
 * Project cover: the project's own image when it has one, otherwise a small
 * circuit board etched for that project (seeded from its id, so every project
 * gets its own layout and it never changes between visits).
 *
 * At rest the traces are dim copper-on-black. On hover the project's main
 * trace lights up red from the edge connector to its chip, and the chip's LED
 * comes on: the one motion on the card, drawn with stroke-dashoffset only.
 */

import type { Project } from "@/lib/types/database";

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

/** Small deterministic PRNG so the same project always draws the same board */
const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const W = 400;
const H = 160;

interface Trace {
  d: string;
  length: number;
  end: [number, number];
}

/** A trace leaves the left edge, runs right, bends 45° once and ends on a pad. */
function makeTrace(y: number, targetY: number, x1: number, x2: number): Trace {
  const dy = targetY - y;
  const bendEnd = x1 + Math.abs(dy);
  const d = `M0 ${y} H${x1} L${bendEnd} ${targetY} H${x2}`;
  const length = x1 + Math.hypot(Math.abs(dy), dy) + (x2 - bendEnd);
  return { d, length, end: [x2, targetY] };
}

// `large` is accepted for older call sites; the board scales with its frame
export function ProjectCover({ project }: { project: Project; large?: boolean }) {
  if (project.featured_image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={project.featured_image}
        alt=""
        className="h-full w-full object-cover transition-transform duration-500 [transition-timing-function:var(--ease-out)] group-hover:scale-[1.03]"
        loading="lazy"
      />
    );
  }

  const rand = rng(hash(project.id + project.title));
  // The chip sits on the right half; traces fan in to its pins
  const chipX = 236 + Math.round(rand() * 70);
  const chipY = 44 + Math.round(rand() * 34);
  const chipW = 64;
  const chipH = 56;
  const pins = [0, 1, 2, 3].map((i) => chipY + 10 + i * 12);
  const lanes = [22, 58, 98, 134].map((y) => y + Math.round((rand() - 0.5) * 10));
  const traces = lanes.map((y, i) => makeTrace(y, pins[i], 40 + Math.round(rand() * 90), chipX - 8));
  const main = traces[Math.floor(rand() * traces.length)];
  // A few stray vias and a short trace off the chip's far side for texture
  const vias = Array.from({ length: 5 }, () => [Math.round(20 + rand() * 360), Math.round(12 + rand() * 136)] as const);
  const exitY = chipY + chipH / 2;
  const initials = project.title
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="cover relative h-full w-full overflow-hidden">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
        aria-hidden
      >
        {/* Etched traces and pads */}
        <g className="cover-copper" fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          {traces.map((t, i) => (
            <path key={i} d={t.d} />
          ))}
          <path d={`M${chipX + chipW} ${exitY} H${chipX + chipW + 26} L${chipX + chipW + 40} ${exitY - 14} H${W}`} />
        </g>
        <g className="cover-copper-fill">
          {traces.map((t, i) => (
            <circle key={i} cx={t.end[0]} cy={t.end[1]} r="2.5" />
          ))}
          {vias.map(([x, y], i) => (
            <circle key={`v${i}`} cx={x} cy={y} r="1.6" />
          ))}
        </g>

        {/* The chip */}
        <rect x={chipX} y={chipY} width={chipW} height={chipH} rx="3" className="cover-chip" />
        <text
          x={chipX + chipW / 2}
          y={chipY + chipH / 2 + 5}
          textAnchor="middle"
          className="cover-label"
        >
          {initials}
        </text>
        <circle cx={chipX + chipW - 8} cy={chipY + 8} r="2.2" className="cover-led" />

        {/* The live trace: lights from the edge connector to the chip on hover */}
        <path
          d={main.d}
          fill="none"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="cover-signal"
          style={{ "--len": main.length.toFixed(1) } as React.CSSProperties}
        />
      </svg>
    </div>
  );
}
