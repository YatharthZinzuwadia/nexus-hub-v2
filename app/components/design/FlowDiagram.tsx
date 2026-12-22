/**
 * FLOW DIAGRAM — how screens lead to each other.
 *
 * Stages run left to right on wide screens and top to bottom on narrow ones.
 * Between two stages every node links to every node, which covers the shapes
 * the site has: a straight line, a fan out and a fan back in.
 */

import { Fragment } from "react";

export interface FlowNode {
  label: string;
  /** Route, file or condition, shown under the label */
  detail?: string;
  /** The node the flow is about; one or two per diagram */
  accent?: boolean;
}

/** Where item i of n sits across the connector, in percent. */
const spot = (i: number, n: number) => ((i + 0.5) / n) * 100;

/** Lines between two stages, drawn once per direction and shown by width. */
function Links({ from, to, vertical }: { from: number; to: number; vertical: boolean }) {
  const paths: string[] = [];
  for (let a = 0; a < from; a++)
    for (let b = 0; b < to; b++) {
      const p = spot(a, from);
      const q = spot(b, to);
      // Straight run, square turn at the middle, straight run: like the board's traces
      paths.push(vertical ? `M${p} 0 V50 H${q} V100` : `M0 ${p} H50 V${q} H100`);
    }
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={vertical ? "h-8 w-full md:hidden" : "hidden min-w-5 flex-1 self-stretch md:block"}
      aria-hidden
    >
      {paths.map((d, i) => (
        <Fragment key={d}>
          <path d={d} fill="none" stroke="var(--line-strong)" vectorEffect="non-scaling-stroke" />
          {/* One pulse per line, staggered so they don't fire together */}
          <path
            d={d}
            fill="none"
            stroke="var(--signal)"
            strokeWidth="1.5"
            strokeDasharray="6 120"
            vectorEffect="non-scaling-stroke"
            className="[animation:dash_3s_linear_infinite] motion-reduce:hidden"
            style={{ animationDelay: `${i * 0.35}s` }}
          />
        </Fragment>
      ))}
    </svg>
  );
}

export default function FlowDiagram({ label, stages }: { label: string; stages: FlowNode[][] }) {
  return (
    <ol className="flex w-full flex-col md:flex-row md:items-stretch" aria-label={label}>
      {stages.map((stage, i) => (
        <Fragment key={stage.map((n) => n.label).join()}>
          {i > 0 && (
            <li className="contents" role="presentation">
              <Links from={stages[i - 1].length} to={stage.length} vertical />
              <Links from={stages[i - 1].length} to={stage.length} vertical={false} />
            </li>
          )}
          <li className="md:w-28 md:shrink-0 lg:w-40">
            {/* Equal tracks, so the connector maths above lands on node centres */}
            <ul className="grid h-full auto-cols-fr grid-flow-col items-center justify-items-center md:auto-rows-fr md:grid-flow-row md:justify-items-stretch">
              {stage.map((n) => (
                <li key={n.label} className="w-full max-w-56 px-1 md:px-0 md:py-1.5">
                  <div
                    className={`rounded-[var(--radius-sm)] border px-1.5 py-2.5 text-center md:px-2.5 md:text-left lg:px-3 ${
                      n.accent ? "border-signal/50 bg-signal-soft" : "border-line-strong bg-surface-1"
                    }`}
                  >
                    <span className="block text-[13px] font-medium leading-snug text-ink">{n.label}</span>
                    {n.detail && <code className="mt-0.5 block break-words text-[11px] leading-snug text-ink-2">{n.detail}</code>}
                  </div>
                </li>
              ))}
            </ul>
          </li>
        </Fragment>
      ))}
    </ol>
  );
}
