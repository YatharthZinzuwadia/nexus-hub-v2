/**
 * BOARD ROUTER: lays out the drawn circuit board behind every screen.
 *
 * It works the way a real layout does. Parts are placed first; then each side
 * of a part sends out a bundle of parallel traces that run straight, bend 45
 * degrees and keep going until something is in the way, where they drop into
 * a via. Seeded, so the board is the same on every visit.
 */

/** Distance between neighbouring traces, in CSS pixels */
export const PITCH = 13;
const COLS = 440;
const ROWS = 380;
export const WORLD = { width: COLS * PITCH, height: ROWS * PITCH };

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Traces that leave one side of a part together. */
export interface Bundle extends Box {
  /** Each trace as a flat x,y list in pixels */
  lines: number[][];
  /** Where traces dive to another layer */
  vias: [number, number][];
}

export interface Part extends Box {
  name: string;
  /** Contact pads as x, y, width, height in pixels */
  pads: [number, number, number, number][];
}

export interface Board {
  bundles: Bundle[];
  parts: Part[];
}

/** The eight ways copper may run, clockwise from right; odd ones are diagonal */
const DIR = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
] as const;

/** Small deterministic random number generator (mulberry32). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function routeBoard(seed = 7): Board {
  const random = rng(seed);
  const between = (a: number, b: number) => a + Math.floor(random() * (b - a + 1));
  const taken = new Uint8Array(COLS * ROWS);
  const at = (x: number, y: number) => y * COLS + x;
  const free = (x: number, y: number) => x > 1 && y > 1 && x < COLS - 2 && y < ROWS - 2 && !taken[at(x, y)];

  const parts: Part[] = [];
  const bundles: Bundle[] = [];
  const starts: { pins: [number, number][]; dir: number }[] = [];

  // 1. Place parts on a loose grid, a little off centre each time
  const STEP = 34;
  for (let gy = STEP / 2; gy < ROWS; gy += STEP)
    for (let gx = STEP / 2; gx < COLS; gx += STEP) {
      const four = random() < 0.55; // pins on four sides, or on two
      const w = four ? between(7, 13) : between(5, 9);
      const h = four ? w : between(4, 6);
      const x = Math.round(gx + between(-8, 8) - w / 2);
      const y = Math.round(gy + between(-8, 8) - h / 2);
      const pads: Part["pads"] = [];
      const box: Box = { x0: x, y0: y, x1: x + w, y1: y + h };
      for (let cy = y - 1; cy <= y + h + 1; cy++)
        for (let cx = x - 1; cx <= x + w + 1; cx++) if (cx >= 0 && cy >= 0 && cx < COLS && cy < ROWS) taken[at(cx, cy)] = 1;

      const across = Array.from({ length: w - 1 }, (_, i) => x + 1 + i);
      const down = Array.from({ length: h - 1 }, (_, i) => y + 1 + i);
      for (const cx of across) {
        pads.push([cx * PITCH - 3, (y - 1) * PITCH + 2, 6, 11], [cx * PITCH - 3, (y + h) * PITCH, 6, 11]);
      }
      starts.push({ pins: across.map((cx) => [cx, y - 1]), dir: 6 }, { pins: across.map((cx) => [cx, y + h + 1]), dir: 2 });
      if (four) {
        for (const cy of down) {
          pads.push([(x - 1) * PITCH + 2, cy * PITCH - 3, 11, 6], [(x + w) * PITCH, cy * PITCH - 3, 11, 6]);
        }
        starts.push({ pins: down.map((cy) => [x - 1, cy]), dir: 4 }, { pins: down.map((cy) => [x + w + 1, cy]), dir: 0 });
      }
      parts.push({
        name: `${four ? "U" : "J"}${parts.length + 1}`,
        pads,
        x0: box.x0 * PITCH,
        y0: box.y0 * PITCH,
        x1: box.x1 * PITCH,
        y1: box.y1 * PITCH,
      });
    }

  // 2. Send out the bundles. Every trace of a bundle follows the same moves,
  //    so they stay parallel; each stops on its own when its way is blocked.
  for (const { pins, dir } of starts) {
    if (random() < 0.12) continue; // some sides stay quiet
    const turn = random() < 0.5 ? 1 : -1;
    const moves: [number, number][] = [
      [dir, between(1, 5)],
      [dir + turn, between(2, 12)],
      [dir, between(6, 34)],
      [dir + (random() < 0.6 ? -turn : turn), between(3, 14)],
      [dir, between(4, 30)],
    ];
    const bundle: Bundle = { lines: [], vias: [], x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const walkers = pins.map(([x, y]) => ({ x, y, path: [x, y], alive: true, steps: 0 }));
    for (const [d, length] of moves) {
      const [dx, dy] = DIR[(d + 8) % 8];
      for (let i = 0; i < length; i++)
        for (const w of walkers) {
          if (!w.alive) continue;
          const nx = w.x + dx;
          const ny = w.y + dy;
          // A diagonal may not slip between two traces that already touch corners
          const squeezed = dx && dy && !free(w.x + dx, w.y) && !free(w.x, w.y + dy);
          if (!free(nx, ny) || squeezed) {
            w.alive = false;
            continue;
          }
          taken[at(nx, ny)] = 1;
          w.x = nx;
          w.y = ny;
          w.steps++;
        }
      for (const w of walkers) if (w.path.at(-2) !== w.x || w.path.at(-1) !== w.y) w.path.push(w.x, w.y);
    }
    for (const w of walkers) {
      if (w.steps < 3) continue;
      const line = w.path.map((n) => n * PITCH);
      bundle.lines.push(line);
      bundle.vias.push([line.at(-2)!, line.at(-1)!]);
      for (let i = 0; i < line.length; i += 2) {
        bundle.x0 = Math.min(bundle.x0, line[i]);
        bundle.x1 = Math.max(bundle.x1, line[i]);
        bundle.y0 = Math.min(bundle.y0, line[i + 1]);
        bundle.y1 = Math.max(bundle.y1, line[i + 1]);
      }
    }
    if (bundle.lines.length) bundles.push(bundle);
  }
  return { bundles, parts };
}
