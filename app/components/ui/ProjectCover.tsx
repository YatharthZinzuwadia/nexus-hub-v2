/**
 * Project cover: the project's own image when it has one, otherwise a cover
 * generated from its name (stable per project) — a circuit trace on the dot
 * grid with the monogram set large. Never a random stock picture.
 */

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
  const mono = project.title
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  // Three trace paths that vary per project
  const y1 = 20 + (h % 30);
  const y2 = 55 + ((h >> 5) % 25);
  const x1 = 30 + ((h >> 9) % 30);
  const x2 = 120 + ((h >> 13) % 40);
  const lit = project.status === "active";

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0d0b0b]">
      <div className="absolute inset-0 opacity-70 [background-image:radial-gradient(#3a2422_1px,transparent_1px)] [background-size:14px_14px]" />
      <svg viewBox="0 0 200 100" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
        <path d={`M0 ${y1} H${x1} L${x1 + 12} ${y2} H${x2} L${x2 + 10} ${y1 + 8} H200`} fill="none" stroke="#5c1b17" strokeWidth="1" />
        <path d={`M0 ${y2 + 10} H${x1 + 30} L${x1 + 40} ${y1 + 30} H200`} fill="none" stroke="#3a2422" strokeWidth="1" />
        <path
          d={`M0 ${y1} H${x1} L${x1 + 12} ${y2} H${x2} L${x2 + 10} ${y1 + 8} H200`}
          fill="none"
          stroke={lit ? "#ff3b30" : "#8a6f6b"}
          strokeWidth="1.4"
          strokeDasharray="14 400"
          className={lit ? (large ? "[animation:dash-cover_3s_linear_infinite]" : "group-hover:[animation:dash-cover_2.8s_linear_infinite]") : ""}
        />
        <circle cx={x1} cy={y1} r="2" fill={lit ? "#ff3b30" : "#8a6f6b"} />
        <circle cx={x2} cy={y2} r="2" fill="#5c1b17" />
      </svg>
      <span
        className={`absolute bottom-3 left-4 font-mono font-semibold leading-none tracking-tight text-white/90 ${
          large ? "text-6xl" : "text-4xl"
        }`}
      >
        {mono}
      </span>
      <span className="absolute bottom-3 right-3 max-w-[55%] truncate rounded-[3px] border border-white/15 bg-black/40 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-white/70">
        {project.language || project.tags?.[0] || project.status}
      </span>
    </div>
  );
}
