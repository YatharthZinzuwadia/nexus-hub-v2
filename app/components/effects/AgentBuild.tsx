"use client";

/**
 * AGENTIC BUILD — swarms of agents construct each screen, piece by piece.
 *
 * pro-web-design-polish §6.4: "500-5k instanced agents with boids or
 * spring-to-target, targets sampled from the final layout, crossfade to real
 * DOM at the end". Here that becomes a small construction crew:
 *
 * 1. BLUEPRINT  Every piece of the screen (any element marked `data-build`)
 *               shows as a dashed wireframe with red corner ticks.
 * 2. SWARMS     Two to four swarms (by screen width) fly in from different
 *               edges, each led by a bright leader agent. Pieces are dealt to
 *               the swarms so they work in parallel, nearest piece first.
 * 3. BUILD      A swarm lands on the outline of its piece, then sweeps across
 *               it: most agents ride a glowing build front, the rest hold the
 *               scaffold of the part still to build. Behind the front, the
 *               real element is revealed (clip-path), so the hand-over to the
 *               real DOM happens line by line, not as one fade.
 * 4. HAND-OFF   Each finished piece flashes once; when every piece is built
 *               the swarms scatter and fade.
 *
 * Rules (animate / pro-web-design-polish / Apple):
 * - Rare: the first visit to each screen per session; never on repeat visits.
 * - Never blocks: any key, click, wheel, touch or resize finishes the build at
 *   once, and a hard stop reveals everything by 3.6s whatever happens.
 * - Reduced motion skips it entirely (nothing is ever hidden).
 * - One canvas, DPR ≤ 2, batched paths per swarm, no allocations per frame,
 *   no React state: the effect writes to the DOM and the canvas directly.
 */

import { useLayoutEffect } from "react";
import { useThemeStore } from "@/lib/store/theme-store";

const SESSION_PREFIX = "nexus-build:";
const HARD_STOP = 3600; // ms: everything is revealed by now
const MAX_PIECES = 16;
const SETTLE_MS = 140; // content must stop changing this long before we start
const MAX_WAIT = 1400; // ...or we start anyway after this

type Dir = "x" | "y";

interface Piece {
  el: HTMLElement;
  x: number;
  y: number;
  w: number;
  h: number;
  dir: Dir;
  /** 0 = blueprint, 1 = built */
  p: number;
  state: "waiting" | "travel" | "build" | "done";
  flash: number; // ms left on the completion flash
}

interface Swarm {
  agents: Float32Array; // x, y, vx, vy per agent
  k: Float32Array; // spring stiffness per agent (variety = flocking feel)
  count: number;
  queue: Piece[];
  current: Piece | null;
  phaseStart: number;
  buildMs: number;
  hue: string;
  tail: string;
}

/** Point on a rect's perimeter at fraction t (0..1), clockwise from top-left */
function perimeter(x: number, y: number, w: number, h: number, t: number): [number, number] {
  const total = 2 * (w + h);
  let d = (((t % 1) + 1) % 1) * total;
  if (d < w) return [x + d, y];
  d -= w;
  if (d < h) return [x + w, y + d];
  d -= h;
  if (d < w) return [x + w - d, y + h];
  d -= w;
  return [x, y + h - d];
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function clipFor(piece: Piece) {
  const rest = ((1 - piece.p) * 100).toFixed(2);
  return piece.dir === "x" ? `inset(0 ${rest}% 0 0)` : `inset(0 0 ${rest}% 0)`;
}

/** Reading order: rows first (with a little tolerance), then left to right */
function readingOrder(a: Piece, b: Piece) {
  return Math.abs(a.y - b.y) > 24 ? a.y - b.y : a.x - b.x;
}

/**
 * Play the build once on `root` right now, ignoring the session flag and the
 * reduced-motion check (callers such as a design-library demo decide that).
 * Builds every `[data-build]` piece inside `root` that is on screen. Returns a
 * stop function that reveals everything immediately.
 */
export function playAgentBuild(root: HTMLElement, onDone: () => void = () => {}): () => void {
  return run(root, onDone);
}

function run(root: HTMLElement, onDone: () => void): () => void {
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const pieces: Piece[] = Array.from(root.querySelectorAll<HTMLElement>("[data-build]"))
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { el, x: r.left, y: r.top, w: r.width, h: r.height } as Piece;
    })
    .filter((p) => p.w > 8 && p.h > 8 && p.y < vh && p.y + p.h > 0 && p.x < vw && p.x + p.w > 0)
    .sort(readingOrder)
    .slice(0, MAX_PIECES)
    .map((p) => ({ ...p, dir: p.h > p.w * 1.3 ? "y" : "x", p: 0, state: "waiting", flash: 0 }));

  if (pieces.length < 2) {
    onDone();
    return () => {};
  }

  // Hide every piece behind its clip before the first paint of the build
  for (const piece of pieces) piece.el.style.clipPath = clipFor(piece);

  // Crew size by screen: phones get two small swarms, wide screens four
  const swarmCount = vw < 640 ? 2 : vw < 1280 ? 3 : 4;
  const perSwarm = vw < 640 ? 110 : vw < 1280 ? 160 : 190;

  // Swarms enter from different places: the logo, then the other corners
  const mark = document.querySelector<HTMLElement>('[aria-label="NexusHub home"]');
  const mr = mark?.getBoundingClientRect();
  const origins: [number, number][] = [
    mr && mr.width ? [mr.left + mr.width / 2, mr.top + mr.height / 2] : [24, 24],
    [vw + 30, -30],
    [vw + 30, vh + 30],
    [-30, vh + 30],
  ];
  const hues = [
    ["rgba(255,72,60,0.9)", "rgba(255,72,60,0.28)"],
    ["rgba(255,120,92,0.9)", "rgba(255,120,92,0.28)"],
    ["rgba(240,52,82,0.9)", "rgba(240,52,82,0.28)"],
    ["rgba(255,96,60,0.9)", "rgba(255,96,60,0.28)"],
  ];

  const swarms: Swarm[] = Array.from({ length: swarmCount }, (_, s) => {
    const agents = new Float32Array(perSwarm * 4);
    const k = new Float32Array(perSwarm);
    const [ox, oy] = origins[s];
    for (let i = 0; i < perSwarm; i++) {
      const a = Math.random() * Math.PI * 2;
      agents[i * 4] = ox + Math.cos(a) * Math.random() * 30;
      agents[i * 4 + 1] = oy + Math.sin(a) * Math.random() * 30;
      agents[i * 4 + 2] = Math.cos(a) * 120;
      agents[i * 4 + 3] = Math.sin(a) * 120;
      k[i] = i === 0 ? 140 : 55 + Math.random() * 60;
    }
    return { agents, k, count: perSwarm, queue: [], current: null, phaseStart: 0, buildMs: 400, hue: hues[s][0], tail: hues[s][1] };
  });

  // Deal pieces: each goes to the swarm that will be free soonest, ties to the nearest
  const free = swarms.map(() => 0);
  const pos = origins.slice(0, swarmCount).map((o) => [...o] as [number, number]);
  for (const piece of pieces) {
    let best = 0;
    let bestScore = Infinity;
    for (let s = 0; s < swarmCount; s++) {
      const dist = Math.hypot(piece.x + piece.w / 2 - pos[s][0], piece.y + piece.h / 2 - pos[s][1]);
      const score = free[s] + dist * 0.35;
      if (score < bestScore) {
        bestScore = score;
        best = s;
      }
    }
    swarms[best].queue.push(piece);
    free[best] += 300 + Math.min(600, Math.sqrt(piece.w * piece.h) * 2.2);
    pos[best] = [piece.x + piece.w / 2, piece.y + piece.h / 2];
  }
  // Fit the whole build into the budget: the busiest swarm sets the pace
  const busiest = Math.max(...free);
  const pace = Math.min(1, 2400 / Math.max(1, busiest));

  const canvas = document.createElement("canvas");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(vw * dpr);
  canvas.height = Math.floor(vh * dpr);
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: `${vw}px`,
    height: `${vh}px`,
    pointerEvents: "none",
    zIndex: "60",
    transition: "opacity 260ms cubic-bezier(0.23, 1, 0.32, 1)",
  } satisfies Partial<CSSStyleDeclaration>);
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);

  let raf = 0;
  let finished = false;
  let removed = false;
  let scatterAt = 0;
  const t0 = performance.now();
  let last = t0;

  const startNext = (s: Swarm, now: number) => {
    s.current = s.queue.shift() ?? null;
    s.phaseStart = now;
    if (s.current) {
      s.current.state = "travel";
      s.buildMs = Math.max(220, Math.min(620, Math.sqrt(s.current.w * s.current.h) * 2.2) * pace);
    }
  };
  for (const s of swarms) startNext(s, t0);

  const cleanup = () => {
    if (removed) return;
    removed = true;
    cancelAnimationFrame(raf);
    canvas.remove();
    for (const piece of pieces) piece.el.style.removeProperty("clip-path");
    window.removeEventListener("pointerdown", finish, true);
    window.removeEventListener("keydown", finish, true);
    window.removeEventListener("wheel", finish, true);
    window.removeEventListener("touchmove", finish, true);
    window.removeEventListener("resize", finish);
    window.clearTimeout(hardStop);
    onDone();
  };

  /** Reveal everything now and let the canvas fade */
  function finish() {
    if (finished) return;
    finished = true;
    for (const piece of pieces) {
      piece.p = 1;
      piece.state = "done";
      piece.el.style.removeProperty("clip-path");
    }
    canvas.style.opacity = "0";
    window.setTimeout(cleanup, 280);
  }
  window.addEventListener("pointerdown", finish, true);
  window.addEventListener("keydown", finish, true);
  window.addEventListener("wheel", finish, { capture: true, passive: true });
  window.addEventListener("touchmove", finish, { capture: true, passive: true });
  window.addEventListener("resize", finish);
  const hardStop = window.setTimeout(finish, HARD_STOP);

  const frame = (now: number) => {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    const time = (now - t0) / 1000;

    ctx.clearRect(0, 0, vw, vh);

    // 1. Blueprint for every piece not yet built: dashed frame + corner ticks
    ctx.setLineDash([3, 5]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath();
    for (const piece of pieces) {
      if (piece.state === "done") continue;
      ctx.rect(piece.x + 0.5, piece.y + 0.5, piece.w - 1, piece.h - 1);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(255,72,60,0.7)";
    ctx.beginPath();
    for (const piece of pieces) {
      if (piece.state === "done") continue;
      const t = 7;
      const { x, y, w, h } = piece;
      ctx.moveTo(x, y + t); ctx.lineTo(x, y); ctx.lineTo(x + t, y);
      ctx.moveTo(x + w - t, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + t);
      ctx.moveTo(x + w, y + h - t); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - t, y + h);
      ctx.moveTo(x + t, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - t);
    }
    ctx.stroke();

    let active = 0;
    for (const s of swarms) {
      const piece = s.current;
      const A = s.agents;
      const n = s.count;

      // Phase changes
      if (piece) {
        active++;
        const age = now - s.phaseStart;
        if (piece.state === "travel") {
          // Land when the crew has mostly arrived (or after a short cap)
          let near = 0;
          for (let i = 0; i < n; i += 4) {
            const [tx, ty] = perimeter(piece.x, piece.y, piece.w, piece.h, i / n);
            if (Math.abs(A[i * 4] - tx) < 28 && Math.abs(A[i * 4 + 1] - ty) < 28) near++;
          }
          if ((age > 140 && near / (n / 4) > 0.6) || age > 480 * Math.max(0.6, pace)) {
            piece.state = "build";
            s.phaseStart = now;
          }
        } else if (piece.state === "build") {
          piece.p = easeInOut(Math.min(1, age / s.buildMs));
          if (!finished) piece.el.style.clipPath = clipFor(piece);
          if (age >= s.buildMs) {
            piece.p = 1;
            piece.state = "done";
            piece.flash = 260;
            piece.el.style.removeProperty("clip-path");
            startNext(s, now);
          }
        }
      }

      // Agent targets for this frame
      const cur = s.current;
      const scatter = !cur && scatterAt > 0;
      for (let i = 0; i < n; i++) {
        const o = i * 4;
        let tx: number;
        let ty: number;
        if (!cur) {
          // Done: drift outward from where they stand
          tx = A[o] + A[o + 2] * 0.4;
          ty = A[o + 1] + A[o + 3] * 0.4 - 30;
        } else if (cur.state === "travel") {
          [tx, ty] = perimeter(cur.x, cur.y, cur.w, cur.h, i / n + time * 0.05);
        } else {
          const p = cur.p;
          const lead = i === 0;
          if (lead || i % 10 < 6) {
            // Ride the build front, spread along it, shimmering
            const along = lead ? 0.5 : (i * 0.6180339) % 1;
            const wobble = Math.sin(time * 9 + i) * 3;
            if (cur.dir === "x") {
              tx = cur.x + p * cur.w - 2 + wobble * 0.6;
              ty = cur.y + along * cur.h;
            } else {
              tx = cur.x + along * cur.w;
              ty = cur.y + p * cur.h - 2 + wobble * 0.6;
            }
          } else {
            // Scaffold: hold the outline of the part still to build
            const t = i / n + time * 0.08;
            [tx, ty] =
              cur.dir === "x"
                ? perimeter(cur.x + p * cur.w, cur.y, Math.max(2, cur.w * (1 - p)), cur.h, t)
                : perimeter(cur.x, cur.y + p * cur.h, cur.w, Math.max(2, cur.h * (1 - p)), t);
          }
        }

        // Spring toward target (semi-implicit Euler), a touch under-damped,
        // plus a curl so travelling swarms flow instead of marching
        const k = scatter ? 0 : s.k[i];
        const c = 2 * Math.sqrt(k || 1) * 0.72;
        const curl = cur && cur.state === "travel" ? 260 : 0;
        const ax = k * (tx - A[o]) - c * A[o + 2] + Math.sin(time * 3 + i * 1.7) * curl;
        const ay = k * (ty - A[o + 1]) - c * A[o + 3] + Math.cos(time * 3 + i * 1.3) * curl;
        A[o + 2] += ax * dt;
        A[o + 3] += ay * dt;
        A[o] += A[o + 2] * dt;
        A[o + 1] += A[o + 3] * dt;
      }
    }

    // 2. Build fronts: a bright line where each swarm is laying down UI
    ctx.save();
    ctx.shadowColor = "rgba(255,72,60,0.9)";
    ctx.shadowBlur = 12;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255,180,170,0.95)";
    ctx.beginPath();
    for (const s of swarms) {
      const cur = s.current;
      if (!cur || cur.state !== "build") continue;
      if (cur.dir === "x") {
        const fx = cur.x + cur.p * cur.w;
        ctx.moveTo(fx, cur.y);
        ctx.lineTo(fx, cur.y + cur.h);
      } else {
        const fy = cur.y + cur.p * cur.h;
        ctx.moveTo(cur.x, fy);
        ctx.lineTo(cur.x + cur.w, fy);
      }
    }
    ctx.stroke();
    ctx.restore();

    // 3. Completion flash on freshly built pieces
    for (const piece of pieces) {
      if (piece.flash <= 0) continue;
      piece.flash -= dt * 1000;
      const a = Math.max(0, piece.flash / 260);
      ctx.strokeStyle = `rgba(255,72,60,${(0.8 * a).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(piece.x + 0.5, piece.y + 0.5, piece.w - 1, piece.h - 1);
    }

    // 4. Agents: velocity streaks per swarm (one path each), leaders as bright dots
    const fade = scatterAt ? Math.max(0, 1 - (now - scatterAt) / 420) : 1;
    ctx.globalAlpha = fade;
    ctx.lineCap = "round";
    for (const s of swarms) {
      const A = s.agents;
      ctx.beginPath();
      for (let i = 1; i < s.count; i++) {
        const o = i * 4;
        ctx.moveTo(A[o] - A[o + 2] * 0.012, A[o + 1] - A[o + 3] * 0.012);
        ctx.lineTo(A[o] + 0.01, A[o + 1]);
      }
      ctx.strokeStyle = s.hue;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(255,244,240,1)";
    ctx.shadowColor = "rgba(255,72,60,1)";
    ctx.shadowBlur = 10;
    for (const s of swarms) {
      ctx.beginPath();
      ctx.arc(s.agents[0], s.agents[1], 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;

    // Everything built: scatter, then hand the screen back
    if (!active && !scatterAt) scatterAt = now;
    if (scatterAt && now - scatterAt > 440) {
      finish();
      return;
    }
    if (!removed) raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return () => {
    finished = true;
    cleanup();
  };
}

/** Lets every screen be built again on its next visit. */
export function forgetBuilds() {
  Object.keys(sessionStorage)
    .filter((k) => k.startsWith(SESSION_PREFIX))
    .forEach((k) => sessionStorage.removeItem(k));
}

/**
 * Mount once in the workspace shell. On the first visit to each screen in a
 * session it hides the screen's `[data-build]` pieces, waits for the content
 * to settle (data loaded, no skeletons), then runs the build.
 */
export function useAgentBuild(pathname: string) {
  useLayoutEffect(() => {
    const main = document.getElementById("main");
    if (!main) return;
    const key = SESSION_PREFIX + pathname;
    if (sessionStorage.getItem(key) || !useThemeStore.getState().switches.build) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    sessionStorage.setItem(key, "1");

    // Until the build starts, pieces stay hidden (globals.css) so nothing pops
    main.dataset.buildPending = "true";
    let stop: (() => void) | null = null;
    let settleTimer = 0;
    const started = performance.now();

    const begin = () => {
      observer.disconnect();
      window.clearTimeout(settleTimer);
      window.clearTimeout(maxTimer);
      if (stop) return;
      stop = run(main, () => {});
      delete main.dataset.buildPending;
    };
    const check = () => {
      window.clearTimeout(settleTimer);
      const loading = main.querySelector(".skeleton");
      if (loading && performance.now() - started < MAX_WAIT) return;
      settleTimer = window.setTimeout(begin, SETTLE_MS);
    };
    const observer = new MutationObserver(check);
    observer.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    const maxTimer = window.setTimeout(begin, MAX_WAIT);
    check();

    return () => {
      observer.disconnect();
      window.clearTimeout(settleTimer);
      window.clearTimeout(maxTimer);
      delete main.dataset.buildPending;
      stop?.();
    };
  }, [pathname]);
}
