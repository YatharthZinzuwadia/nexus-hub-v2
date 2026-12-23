"use client";

/**
 * BOARD CARD: a profile as a printed circuit business card. The photo sits in
 * a socket, and each skill is a gold contact wired to it. The card leans with
 * the pointer and light runs over the gold, the way it does on the real thing.
 *
 * It is laid out in its own units (`u`), so it scales as one picture. A phone
 * gets a taller card with fewer contacts instead of a tiny copy.
 */

import { useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { useMediaQuery, usePhone } from "@/hooks/useMediaQuery";
import { TraceText } from "./TraceText";

interface BoardCardProps {
  name: string;
  handle?: string;
  role?: string;
  location?: string;
  skills: string[];
  /** What sits in the socket: the photo, or initials */
  photo: ReactNode;
}

const WIDE = { w: 640, h: 396, socket: { x: 456, y: 40, size: 140 }, contacts: 6, name: 46, text: 18, lanes: [226, 292] };
const TALL = { w: 358, h: 392, socket: { x: 226, y: 32, size: 100 }, contacts: 3, name: 34, text: 17, lanes: [222, 280] };

/**
 * One trace per contact, up from the pad, along its own lane and into a pin.
 * Lanes nest by which way they run, so no two traces ever cross.
 */
function wires(shape: typeof WIDE, count: number) {
  const { w, h, socket, lanes } = shape;
  const pad = (i: number) => 28 + ((i + 0.5) * (w - 56)) / count;
  const pin = (i: number) => socket.x + ((i + 1) * socket.size) / (count + 1);
  const ids = Array.from({ length: count }, (_, i) => i);
  // Rank from the outside in: the pad furthest from its pin takes the top lane
  const rightward = ids.filter((i) => pin(i) >= pad(i));
  const leftward = ids.filter((i) => pin(i) < pad(i)).reverse();
  const deepest = Math.max(rightward.length, leftward.length, 2) - 1;
  return ids.map((i) => {
    const rank = Math.max(rightward.indexOf(i), leftward.indexOf(i));
    const y = lanes[0] + (rank * (lanes[1] - lanes[0])) / deepest;
    const [from, to] = [pad(i), pin(i)];
    const dir = Math.sign(to - from) || 1;
    const bend = Math.min(16, Math.abs(to - from) / 2);
    return {
      x: from,
      pin: to,
      d: `M${from} ${h - 74}V${y + bend}L${from + dir * bend} ${y}H${to - dir * bend}L${to} ${y - bend}V${socket.y + socket.size + 14}`,
    };
  });
}

export function BoardCard({ name, handle, role, location, skills, photo }: BoardCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const shape = usePhone() ? TALL : WIDE;
  const still = useMediaQuery("(prefers-reduced-motion: reduce), (hover: none)");
  const shown = skills.slice(0, shape.contacts);
  const traces = wires(shape, shown.length);
  const { socket } = shape;
  // The name steps down until its longest unbroken word clears the portrait
  // (a traced letter is about 0.62em wide), then wraps between words
  const longest = Math.max(1, ...name.split(/\s+/).map((word) => word.length));
  const nameSize = Math.min(name.length > 16 ? shape.name * 0.76 : shape.name, (socket.x - 50) / (longest * 0.62));
  const u = (n: number) => `calc(${n} * var(--u))`;

  // Written straight to CSS variables: a pointer move never re-renders React
  const lean = (e: PointerEvent) => {
    const el = ref.current;
    if (!el || still) return;
    const box = el.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - 0.5;
    const y = (e.clientY - box.top) / box.height - 0.5;
    el.style.setProperty("--ry", `${x * 11}deg`);
    el.style.setProperty("--rx", `${y * -9}deg`);
    el.style.setProperty("--shine", `${50 + x * 70 + y * 30}%`);
  };
  const settle = () => ["--ry", "--rx", "--shine"].forEach((v) => ref.current?.style.removeProperty(v));

  return (
    <div className="board-card" onPointerMove={lean} onPointerLeave={settle}>
      <div
        ref={ref}
        className="board-card-body plate"
        style={{ aspectRatio: `${shape.w} / ${shape.h}`, "--u": `calc(100cqw / ${shape.w})`, "--cut": u(30) } as CSSProperties}
      >
        <svg viewBox={`0 0 ${shape.w} ${shape.h}`} className="absolute inset-0 h-full w-full" fill="none" aria-hidden>
          <g stroke="var(--plate-ink)" strokeOpacity="0.34" strokeWidth="3" strokeLinejoin="round">
            {traces.map((t, i) => (
              <path key={i} d={t.d} />
            ))}
          </g>
        </svg>

        {/* The socket and its pins */}
        {traces.map((t, i) => (
          <span key={i} className="foil absolute" style={{ left: u(t.pin - 5), top: u(socket.y + socket.size), width: u(10), height: u(16) }} aria-hidden />
        ))}
        <div
          className="cut absolute overflow-hidden border-2 border-gold bg-surface-1 font-trace text-ink"
          style={{ left: u(socket.x), top: u(socket.y), width: u(socket.size), height: u(socket.size), fontSize: u(socket.size * 0.42), "--cut": u(16) } as CSSProperties}
        >
          {photo}
        </div>

        <div className="absolute" style={{ left: u(30), top: u(40), width: u(socket.x - 50) }}>
          <h2 className="leading-[1.12] text-plate-ink [overflow-wrap:anywhere]" style={{ fontSize: u(nameSize) }}>
            <TraceText>{name}</TraceText>
          </h2>
          <div className="font-medium leading-[1.45] text-plate-ink-2" style={{ fontSize: u(shape.text), marginTop: u(10) }}>
            {role && <p className="line-clamp-2 text-plate-ink">{role}</p>}
            {handle && <p className="truncate">@{handle}</p>}
            {location && <p className="truncate">{location}</p>}
          </div>
        </div>

        {/* Skills as edge contacts. The full list is on the page, so this copy is only a picture. */}
        {shown.map((skill, i) => (
          <div
            key={skill}
            aria-hidden
            className="absolute flex flex-col items-center"
            style={{ left: `${(traces[i].x / shape.w) * 100}%`, bottom: 0, width: u((shape.w - 56) / shown.length), transform: "translateX(-50%)" }}
          >
            <span className="max-w-full truncate px-1 text-center font-semibold text-plate-ink" style={{ fontSize: u(15), lineHeight: u(22), paddingBottom: u(6) }}>
              {skill}
            </span>
            <span className="foil block" style={{ width: u(44), height: u(38) }} />
          </div>
        ))}
      </div>
    </div>
  );
}
