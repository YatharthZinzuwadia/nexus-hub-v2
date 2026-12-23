"use client";

/**
 * MEMORY DIE: the files in a folder as cells on a memory chip, each as large
 * as the space it takes. The quickest answer to "what is eating my storage",
 * and every cell opens its file. Files too small to point at share one cell.
 */

import { useMemo } from "react";
import { usePhone } from "@/hooks/useMediaQuery";
import type { File as DBFile } from "@/lib/types/database";

interface Cell {
  file: DBFile | null; // null: the smaller files together
  label: string;
  bytes: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Below this share of the total a cell would be too thin to read or press */
const SMALLEST = 0.025;

/**
 * Squarified treemap (Bruls, Huizing, van Wijk): fills the box row by row,
 * keeping cells as close to square as it can. Sizes come sorted, biggest first.
 */
function layout(items: { file: DBFile | null; label: string; bytes: number }[], width: number, height: number): Cell[] {
  const total = items.reduce((s, i) => s + i.bytes, 0);
  const cells: Cell[] = [];
  let [x, y, w, h] = [0, 0, width, height];
  let rest = items.map((i) => ({ ...i, area: (i.bytes / total) * width * height }));
  const worst = (row: typeof rest, side: number) => {
    const sum = row.reduce((s, r) => s + r.area, 0);
    return Math.max(...row.map((r) => Math.max((side * side * r.area) / (sum * sum), (sum * sum) / (side * side * r.area))));
  };
  while (rest.length) {
    const side = Math.min(w, h);
    let n = 1;
    while (n < rest.length && worst(rest.slice(0, n + 1), side) <= worst(rest.slice(0, n), side)) n++;
    const row = rest.slice(0, n);
    const depth = row.reduce((s, r) => s + r.area, 0) / side;
    let along = 0;
    for (const { area, ...item } of row) {
      const length = area / depth;
      cells.push(w >= h ? { ...item, x, y: y + along, w: depth, h: length } : { ...item, x: x + along, y, w: length, h: depth });
      along += length;
    }
    if (w >= h) [x, w] = [x + depth, w - depth];
    else [y, h] = [y + depth, h - depth];
    rest = rest.slice(n);
  }
  return cells;
}

export default function MemoryDie({
  files,
  format,
  onOpen,
}: {
  files: DBFile[];
  format: (bytes: number) => string;
  onOpen: (file: DBFile) => void;
}) {
  const phone = usePhone();
  // Laid out in the shape the box has on screen, then stretched to fit exactly
  const [W, H] = phone ? [220, 240] : [1180, 190];

  const cells = useMemo(() => {
    const sized = files.filter((f) => f.size_bytes > 0).sort((a, b) => b.size_bytes - a.size_bytes);
    const total = sized.reduce((s, f) => s + f.size_bytes, 0);
    const big = sized.filter((f) => f.size_bytes / total >= SMALLEST);
    const small = sized.slice(big.length);
    const items: { file: DBFile | null; label: string; bytes: number }[] = big.map((f) => ({ file: f, label: f.name, bytes: f.size_bytes }));
    if (small.length) {
      const bytes = small.reduce((s, f) => s + f.size_bytes, 0);
      // The smallest cells are drawn larger than life so they can be read; labels give true sizes
      items.push({ file: small.length === 1 ? small[0] : null, label: small.length === 1 ? small[0].name : `${small.length} smaller files`, bytes });
    }
    const floor = total * (phone ? 0.16 : 0.13);
    return layout(
      items.map((i) => ({ ...i, bytes: Math.max(i.bytes, floor) })).sort((a, b) => b.bytes - a.bytes),
      W,
      H,
    ).map((c) => ({ ...c, bytes: items.find((i) => i.label === c.label)!.bytes }));
  }, [files, W, H, phone]);

  if (cells.length < 2) return null;
  const pads = Array.from({ length: phone ? 14 : 34 }, (_, i) => i);

  return (
    <section aria-label="What takes up space in this folder" data-build className="plate mb-8 px-3 sm:px-4">
      {/* Bond pads along the edges, where the wires attach */}
      <div className="flex justify-between py-1.5 pl-5" aria-hidden>
        {pads.map((i) => (
          <span key={i} className="h-[5px] w-2 [background:var(--metal)]" />
        ))}
      </div>
      <ul className="relative h-[230px] sm:h-[190px]">
        {cells.map((c) => {
          const style = {
            left: `${(c.x / W) * 100}%`,
            top: `${(c.y / H) * 100}%`,
            width: `${(c.w / W) * 100}%`,
            height: `${(c.h / H) * 100}%`,
          };
          const text = (
            <>
              <span className="block truncate font-semibold leading-tight">{c.label}</span>
              <span className="block truncate text-[15px] text-plate-ink-2">{format(c.bytes)}</span>
            </>
          );
          return (
            <li key={c.label} className="absolute p-0.5" style={style}>
              {c.file ? (
                <button type="button" onClick={() => onOpen(c.file!)} title={`${c.label}, ${format(c.bytes)}`} className="die-cell flex h-full w-full flex-col items-stretch overflow-hidden px-3 py-2.5 text-left -outline-offset-4">
                  {text}
                </button>
              ) : (
                <div className="die-cell h-full overflow-hidden px-3 py-2.5">{text}</div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex justify-between py-1.5 pl-5" aria-hidden>
        {pads.map((i) => (
          <span key={i} className="h-[5px] w-2 [background:var(--metal)]" />
        ))}
      </div>
    </section>
  );
}
