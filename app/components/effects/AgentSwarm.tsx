"use client";

/**
 * AGENT SWARM BUILD — the dashboard's one signature moment.
 *
 * On the first dashboard visit of a session, a swarm of ~1,200 agents pours
 * out of the NexusHub mark, wanders for a beat, then each agent springs to a
 * point on the outline of a real element on the page (every element marked
 * `data-swarm`). When most have landed, the real interface fades in under
 * them and the swarm dissolves, so it reads as the agents assembling the page.
 *
 * Rules it follows (pro-web-design-polish §6.4 "agentic swarm build", animate):
 * - Rare: once per session, never on repeat visits.
 * - Short: content is fully visible by ~1.6s, any key or tap finishes at once.
 * - Safe: reduced motion skips it, a timer reveals the page even if frames
 *   stall, the canvas never takes pointer events, and DPR is capped at 2.
 */

import { useLayoutEffect, useRef } from "react";

const SESSION_KEY = "nexus-swarm-built";
const MAX_AGENTS = 1200;
const SPACING = 7; // px between agents along an outline
const REVEAL_AT = 0.86; // share of agents landed before the page fades in
const HARD_STOP = 1900; // ms: the page is revealed by now whatever happens
const TAIL = 0.014; // s of travel drawn behind each agent

interface Agent {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  delay: number;
  lead: boolean;
}

/** Points every SPACING px around a rect's outline (or along a text baseline). */
function samplesFor(el: HTMLElement): [number, number][] {
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > window.innerHeight) return [];
  const pts: [number, number][] = [];
  if (el.dataset.swarm === "text") {
    for (let x = r.left; x <= r.right; x += SPACING * 0.8) pts.push([x, r.bottom - 2]);
    return pts;
  }
  const radius = 6;
  for (let x = r.left + radius; x <= r.right - radius; x += SPACING) {
    pts.push([x, r.top], [x, r.bottom]);
  }
  for (let y = r.top + radius; y <= r.bottom - radius; y += SPACING) {
    pts.push([r.left, y], [r.right, y]);
  }
  return pts;
}

/**
 * Runs the build once `ready` is true. While it runs, the root carries
 * `data-building="true"`, which hides every `[data-swarm]` element (globals.css).
 * The attribute is set on the DOM directly so the hide lands before first paint
 * without an extra React render.
 */
export function useAgentSwarm(rootRef: React.RefObject<HTMLElement | null>, ready: boolean) {
  const started = useRef(false);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!ready || !root || started.current) return;
    started.current = true;
    if (sessionStorage.getItem(SESSION_KEY)) return;
    sessionStorage.setItem(SESSION_KEY, "1");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const targets = Array.from(root.querySelectorAll<HTMLElement>("[data-swarm]")).flatMap(samplesFor);
    if (targets.length < 40) return;

    // Even subsample down to the cap
    const step = Math.max(1, targets.length / MAX_AGENTS);
    const picked: [number, number][] = [];
    for (let i = 0; i < targets.length && picked.length < MAX_AGENTS; i += step) picked.push(targets[Math.floor(i)]);

    // Agents leave from the brand mark (rail on desktop, top bar on phones)
    const mark = document.querySelector<HTMLElement>('[aria-label="NexusHub home"]:not([hidden])');
    const mr = mark?.getBoundingClientRect();
    const ox = mr && mr.width ? mr.left + Math.min(mr.width, 40) / 2 + 8 : 40;
    const oy = mr && mr.height ? mr.top + mr.height / 2 : 40;

    const agents: Agent[] = picked.map(([tx, ty], i) => {
      const a = Math.random() * Math.PI * 2;
      const sp = 260 + Math.random() * 520;
      return {
        x: ox + (Math.random() - 0.5) * 12,
        y: oy + (Math.random() - 0.5) * 12,
        vx: Math.cos(a) * sp + 380,
        vy: Math.sin(a) * sp + 160,
        tx,
        ty,
        // Stagger by distance from the mark so the build travels across the page
        delay: 120 + Math.min(420, Math.hypot(tx - ox, ty - oy) * 0.28) + Math.random() * 90,
        lead: i % 23 === 0,
      };
    });

    const canvas = document.createElement("canvas");
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    Object.assign(canvas.style, {
      position: "fixed",
      inset: "0",
      width: "100vw",
      height: "100vh",
      pointerEvents: "none",
      zIndex: "60",
      transition: "opacity 320ms cubic-bezier(0.23, 1, 0.32, 1)",
    } satisfies Partial<CSSStyleDeclaration>);
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(dpr, dpr);

    const setBuilding = (on: boolean) => {
      if (on) root.dataset.building = "true";
      else delete root.dataset.building;
    };
    setBuilding(true);
    let raf = 0;
    let revealed = false;
    let removed = false;
    const t0 = performance.now();
    let last = t0;

    const reveal = () => {
      if (revealed) return;
      revealed = true;
      setBuilding(false);
      canvas.style.opacity = "0";
      window.setTimeout(cleanup, 360);
    };
    const cleanup = () => {
      if (removed) return;
      removed = true;
      cancelAnimationFrame(raf);
      canvas.remove();
      window.removeEventListener("pointerdown", reveal);
      window.removeEventListener("keydown", reveal);
      window.removeEventListener("resize", reveal);
    };
    window.addEventListener("pointerdown", reveal, { once: true });
    window.addEventListener("keydown", reveal, { once: true });
    window.addEventListener("resize", reveal, { once: true });
    const hardStop = window.setTimeout(reveal, HARD_STOP);

    // Spring toward target: slightly under-damped so agents settle with life
    const K = 70;
    const C = 2 * Math.sqrt(K) * 0.82;

    const frame = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const elapsed = now - t0;
      let landed = 0;

      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      ctx.lineCap = "round";

      for (const a of agents) {
        if (elapsed < a.delay) {
          // Wander: drag + a little curl so the cloud swirls instead of streaking
          a.vx = a.vx * (1 - 2.4 * dt) + -a.vy * 0.9 * dt;
          a.vy = a.vy * (1 - 2.4 * dt) + a.vx * 0.9 * dt;
        } else {
          a.vx += (K * (a.tx - a.x) - C * a.vx) * dt;
          a.vy += (K * (a.ty - a.y) - C * a.vy) * dt;
        }
        a.x += a.vx * dt;
        a.y += a.vy * dt;
        if (Math.abs(a.tx - a.x) < 1.5 && Math.abs(a.ty - a.y) < 1.5) landed++;
      }

      // Streaks encode speed (Apple: blur for fast motion); two batched passes
      for (const lead of [false, true]) {
        ctx.beginPath();
        for (const a of agents) {
          if (a.lead !== lead) continue;
          // Tail length follows velocity, not frame time, so streaks look the same at 30 or 120 fps
          ctx.moveTo(a.x - a.vx * TAIL, a.y - a.vy * TAIL);
          ctx.lineTo(a.x + 0.01, a.y);
        }
        ctx.strokeStyle = lead ? "rgba(255,240,236,0.95)" : "rgba(255,59,48,0.85)";
        ctx.lineWidth = lead ? 1.8 : 1.4;
        ctx.stroke();
      }

      if (!revealed && landed / agents.length >= REVEAL_AT) reveal();
      if (!removed) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      window.clearTimeout(hardStop);
      cleanup();
      setBuilding(false);
    };
  }, [ready, rootRef]);
}
