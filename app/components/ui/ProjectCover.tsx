/**
 * Project cover: the project's own image when it has one, otherwise the
 * original NexusHub header (diagonal hatch with a code glyph). On hover a
 * single red trace draws across it, the only motion on the card.
 */

import { Code2 } from "lucide-react";
import type { Project } from "@/lib/types/database";

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

export function ProjectCover({ project, large = false }: { project: Project; large?: boolean }) {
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

  const h = hash(project.title + project.id);
  const y1 = 30 + (h % 30);
  const y2 = 50 + ((h >> 5) % 30);
  const x1 = 40 + ((h >> 9) % 40);
  const x2 = 130 + ((h >> 13) % 30);
  const trace = `M0 ${y1} H${x1} L${x1 + 14} ${y2} H${x2} L${x2 + 12} ${y1} H200`;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0b0a0a]">
      <div
        className="absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            "repeating-linear-gradient(135deg, rgba(255,255,255,0.06) 0 1px, transparent 1px 9px)",
        }}
      />
      <svg viewBox="0 0 200 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
        <path
          d={trace}
          fill="none"
          stroke="#e5484d"
          strokeWidth="1.2"
          vectorEffect="non-scaling-stroke"
          pathLength={1}
          className="cover-trace"
        />
      </svg>
      <Code2
        className={`absolute left-4 top-4 text-ink-2 transition-colors duration-200 group-hover:text-signal ${large ? "h-7 w-7" : "h-5 w-5"}`}
        strokeWidth={1.75}
        aria-hidden
      />
    </div>
  );
}
