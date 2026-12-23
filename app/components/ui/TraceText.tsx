/**
 * TRACE TEXT: words drawn as live strokes instead of font outlines.
 *
 * Same centre lines as the NexusHub Trace font (lib/type/trace-glyphs.json),
 * so a drawn title and typed text match. Because they are strokes, the
 * letters can be routed on, take any weight and change colour part way.
 * Works in server components; the drawing-on is CSS (.trace-draw).
 */

import glyphs from "@/lib/type/trace-glyphs.json";

type Point = [number, number];
type Glyph = [width: number, ...lines: Point[][]];

const GLYPHS = glyphs as unknown as Record<string, Glyph>;

// Font units, matching scripts/build-trace-font.py
const CAP = 700;
const ASCENT = 760;
const DESCENT = 240;
const SIDE = 46;
const SPACE = 280;

interface TraceTextProps {
  children: string;
  /** Stroke width in font units: 44 light, 62 regular, 92 bold */
  weight?: number;
  /** Route the strokes on when the text mounts */
  draw?: boolean;
  /** Milliseconds before the first letter starts */
  delay?: number;
  /** Milliseconds the starts are spread over, whatever the length */
  spread?: number;
  /** Characters from this index on take the signal colour */
  signalFrom?: number;
  className?: string;
}

/** Periods and i-dots: a line with no length, drawn as a short square dash */
const isDot = (line: Point[]) => line.every(([x, y]) => x === line[0][0] && y === line[0][1]);

/** One unbreakable run of letters as an inline SVG on the text baseline. */
function Run({
  text,
  weight,
  timing,
  signalFrom,
}: {
  text: string;
  weight: number;
  timing: ((index: number) => number) | null;
  signalFrom: number;
}) {
  // Shrink the letters so their stroked outside still fits the cap height
  const k = (CAP - weight) / CAP;
  let pen = 0;
  const letters = Array.from(text).map((char, i) => {
    const glyph = GLYPHS[char] ?? GLYPHS["?"];
    const x = pen + SIDE + weight / 2;
    pen += glyph[0] + weight + SIDE * 2;
    const lines = glyph.slice(1) as Point[][];
    return (
      <g
        key={i}
        stroke={i >= signalFrom ? "var(--signal)" : undefined}
        style={timing ? ({ "--at": `${Math.round(timing(i))}ms` } as React.CSSProperties) : undefined}
      >
        {lines.map((line, j) => (
          <path
            key={j}
            pathLength={1}
            d={
              isDot(line)
                ? `M${x + line[0][0] - weight * 0.6} ${-(line[0][1] * k + weight / 2)}h${weight * 1.2}`
                : line.map(([px, py], n) => `${n ? "L" : "M"}${x + px} ${-(py * k + weight / 2)}`).join("")
            }
          />
        ))}
      </g>
    );
  });
  return (
    <svg
      viewBox={`0 ${-ASCENT} ${pen} ${ASCENT + DESCENT}`}
      style={{ height: "1em", width: `${pen / 1000}em`, verticalAlign: `${-DESCENT / 1000}em`, maxWidth: "none" }}
      className="inline-block shrink-0 overflow-visible"
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="butt"
      strokeLinejoin="miter"
      aria-hidden
    >
      {letters}
    </svg>
  );
}

export function TraceText({
  children: text,
  weight = 62,
  draw = false,
  delay = 0,
  spread = 260,
  signalFrom = Infinity,
  className = "",
}: TraceTextProps) {
  // Lines may break after a space or an underscore, never inside a word
  const runs = text.match(/[^\s_]+_*|_+|\s+/g) ?? [];
  // Where each run begins, so its strokes join the drawing in reading order
  const starts = runs.map((_, i) => runs.slice(0, i).join("").length);
  return (
    <span className={`${draw ? "trace-draw " : ""}${className}`}>
      <span className="sr-only">{text}</span>
      {runs.map((run, i) => {
        const start = starts[i];
        if (!run.trim())
          return (
            <span key={i} aria-hidden style={{ display: "inline-block", width: `${SPACE / 1000}em` }}>
              {" "}
            </span>
          );
        return (
          <span key={i}>
            <Run
              text={run}
              weight={weight}
              timing={draw ? (n) => delay + ((start + n) / Math.max(1, text.length)) * spread : null}
              signalFrom={signalFrom - start}
            />
            <wbr />
          </span>
        );
      })}
    </span>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * The mark: NexusHub as a chip. Cut pin-1 corner, copper leads left and
 * right, and the original `>_` prompt etched on top.
 */
export function Mark({ size = 36, className = "" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} className={`shrink-0 ${className}`} aria-hidden>
      <path d="M1 13h38M1 20h38M1 27h38" stroke="var(--gold)" strokeWidth="2.2" />
      <path d="M9.500 4h25a1.5 1.5 0 0 1 1.500 1.500v29a1.500 1.500 0 0 1-1.500 1.500h-29a1.500 1.500 0 0 1-1.500-1.500V9.500Z" fill="var(--mark, oklch(0.44 0.16 26.5))" />
      <path d="m11.5 14 6 6-6 6M20.500 26.500h8.500" fill="none" stroke="oklch(0.97 0.01 60)" strokeWidth="2.2" strokeLinecap="butt" strokeLinejoin="miter" />
    </svg>
  );
}

/** Mark and name together. */
export function Logo({ size = 32, draw = false }: { size?: number; draw?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Mark size={size} />
      <TraceText weight={84} draw={draw} signalFrom={5} className="whitespace-nowrap text-[17px] leading-none text-ink">
        NEXUSHUB
      </TraceText>
    </span>
  );
}
