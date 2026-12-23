/**
 * THE MAP: where every screen sits on the one big board.
 *
 * The columns and rows match the chips on the dashboard's 3D board, so moving
 * between screens pans the board the way you'd expect from having seen it.
 * BoardField draws the pan; the page template lets content arrive from the
 * same side.
 */

type Cell = readonly [column: number, row: number];

const CELLS: Record<string, Cell> = {
  "/dashboard": [0, 0],
  "/files": [-1, -1],
  "/analytics": [0, -1],
  "/projects": [1, -1],
  "/tasks": [-1, 0],
  "/copilot": [0, 0.6],
  "/agents": [1, 0],
  "/calendar": [-1, 1],
  "/design": [0, 1.6],
  "/config": [1, 1],
  "/profile": [-1, 1.8],
  // Signed-out screens run along one row, left to right
  "/": [-1.6, -1.8],
  "/onboarding": [-0.8, -1.8],
  "/login": [0.2, -1.8],
  "/signup": [1, -1.8],
};

/** Longest matching route wins, so /onboarding/features sits by /onboarding. */
export function cellFor(pathname: string): Cell {
  if (CELLS[pathname]) return CELLS[pathname];
  const base = `/${pathname.split("/")[1]}`;
  const [x, y] = CELLS[base] ?? [0, 0];
  // Steps inside a flow move a little further along the row
  const step = { features: 0.35, cta: 0.7 }[pathname.split("/")[2] ?? ""] ?? 0;
  return [x + step, y];
}

let previous: Cell | null = null;

/** The side the next screen comes from, as a unit step. Null on the first one. */
export function travelTo(pathname: string): { x: number; y: number } | null {
  if (!previous) return null;
  const [x, y] = cellFor(pathname);
  const dx = x - previous[0];
  const dy = y - previous[1];
  const length = Math.hypot(dx, dy);
  return length ? { x: dx / length, y: dy / length } : null;
}

/** Call once a screen has mounted. */
export function arriveAt(pathname: string) {
  previous = cellFor(pathname);
}
