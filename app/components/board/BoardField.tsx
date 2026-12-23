"use client";

/**
 * BOARD FIELD: the circuit board every screen sits on.
 *
 * One canvas draws the routed board (lib/board/route.ts) as black on black
 * relief. Moving to another screen pans it to that screen's place on the map
 * (lib/board/map.ts). A second canvas holds the same view in bare copper,
 * seen only through a soft round lamp that follows the pointer.
 *
 * Nothing runs at rest: the board is redrawn only while it pans, and the lamp
 * moves with transforms alone. Touch screens get no lamp, reduced motion no pan.
 */

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { cellFor } from "@/lib/board/map";
import { useThemeStore } from "@/lib/store/theme-store";
import { routeBoard, WORLD, type Board } from "@/lib/board/route";

/** How far apart neighbouring screens are, in pixels */
const SPACING = { x: 960, y: 720 };
const PAN_MS = 720;
const LAMP = 380; // matches .board-lamp

/** The board with its shapes prepared for drawing, shared by every mount. */
interface Drawn {
  board: Board;
  lines: Path2D[];
}
let drawn: Drawn | null = null;
function getBoard(): Drawn {
  if (drawn) return drawn;
  const board = routeBoard();
  const lines = board.bundles.map((b) => {
    const path = new Path2D();
    for (const line of b.lines) {
      path.moveTo(line[0], line[1]);
      for (let i = 2; i < line.length; i += 2) path.lineTo(line[i], line[i + 1]);
    }
    return path;
  });
  drawn = { board, lines };
  return drawn;
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);

type Inks = Record<"trace" | "lit" | "gold" | "goldDeep" | "page", string>;

function readInks(): Inks {
  const css = getComputedStyle(document.documentElement);
  const read = (name: string) => css.getPropertyValue(name).trim();
  return { trace: read("--trace"), lit: read("--trace-lit"), gold: read("--gold"), goldDeep: read("--gold-deep"), page: read("--surface-0") };
}

/** Draws what the camera sees, under the mask or in bare copper. */
function paint(canvas: HTMLCanvasElement, camera: { x: number; y: number }, dpr: number, inks: Inks, copper: boolean) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const width = canvas.width / dpr;
  const height = canvas.height / dpr;
  const left = WORLD.width / 2 + camera.x - width / 2;
  const top = WORLD.height / 2 + camera.y - height / 2;
  const sees = (b: { x0: number; y0: number; x1: number; y1: number }) =>
    b.x1 > left - 20 && b.x0 < left + width + 20 && b.y1 > top - 20 && b.y0 < top + height + 20;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.translate(-left, -top);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const { board, lines } = getBoard();
  board.bundles.forEach((bundle, i) => {
    if (!sees(bundle)) return;
    if (!copper) {
      // A lit upper edge makes the trace look raised under the mask
      ctx.save();
      ctx.translate(-0.7, -0.9);
      ctx.strokeStyle = inks.lit;
      ctx.lineWidth = 3.4;
      ctx.stroke(lines[i]);
      ctx.restore();
    }
    ctx.strokeStyle = copper ? inks.goldDeep : inks.trace;
    ctx.lineWidth = 3.4;
    ctx.stroke(lines[i]);
    for (const [x, y] of bundle.vias) {
      ctx.beginPath();
      ctx.arc(x, y, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = copper ? inks.gold : inks.lit;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fillStyle = inks.page;
      ctx.fill();
    }
  });

  ctx.font = `400 11px ${getComputedStyle(document.body).getPropertyValue("--font-trace") || "monospace"}`;
  for (const part of board.parts) {
    if (!sees(part)) continue;
    ctx.fillStyle = copper ? inks.gold : inks.lit;
    ctx.beginPath();
    for (const pad of part.pads) ctx.rect(...pad);
    ctx.fill();
    // Printed outline with the pin-1 corner cut off, and the part's name
    const w = part.x1 - part.x0 - 16;
    const h = part.y1 - part.y0 - 16;
    ctx.save();
    ctx.translate(part.x0 + 8, part.y0 + 8);
    ctx.strokeStyle = copper ? inks.goldDeep : inks.lit;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.lineTo(0, 10);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fillText(part.name, 10, h - 9);
    ctx.restore();
  }
}

export default function BoardField() {
  const pathname = usePathname();
  const lampAllowed = useThemeStore((s) => s.switches.lamp);
  const base = useRef<HTMLCanvasElement>(null);
  const lamp = useRef<HTMLDivElement>(null);
  const copper = useRef<HTMLCanvasElement>(null);
  /** Set by the setup effect; moves the camera to a screen's place */
  const goTo = useRef<(path: string, instant?: boolean) => void>(() => {});

  useEffect(() => {
    const [baseEl, copperEl, lampEl] = [base.current, copper.current, lamp.current];
    if (!baseEl || !copperEl || !lampEl) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const hasLamp = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const camera = { x: 0, y: 0 };
    let inks = readInks();
    let raf = 0;
    let lampOn = false;

    const draw = () => {
      paint(baseEl, camera, dpr, inks, false);
      if (hasLamp) paint(copperEl, camera, dpr, inks, true);
    };

    const resize = () => {
      for (const el of hasLamp ? [baseEl, copperEl] : [baseEl]) {
        el.width = Math.round(window.innerWidth * dpr);
        el.height = Math.round(window.innerHeight * dpr);
        el.style.width = `${window.innerWidth}px`;
        el.style.height = `${window.innerHeight}px`;
      }
      draw();
    };

    goTo.current = (path, instant) => {
      const [cx, cy] = cellFor(path);
      const to = { x: cx * SPACING.x, y: cy * SPACING.y };
      const from = { ...camera };
      cancelAnimationFrame(raf);
      if (instant || still.matches || (from.x === to.x && from.y === to.y)) {
        Object.assign(camera, to);
        draw();
        return;
      }
      const t0 = performance.now();
      const frame = (now: number) => {
        const t = Math.min(1, (now - t0) / PAN_MS);
        const k = easeOut(Math.max(0, t));
        camera.x = from.x + (to.x - from.x) * k;
        camera.y = from.y + (to.y - from.y) * k;
        draw();
        if (t < 1) raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    };

    // The lamp trails the pointer slightly; its canvas counter-moves so the
    // copper stays registered with the board underneath
    const target = { x: 0, y: 0 };
    const seen = { x: 0, y: 0 };
    let lampRaf = 0;
    const moveLamp = () => {
      lampRaf = 0;
      seen.x += (target.x - seen.x) * 0.28;
      seen.y += (target.y - seen.y) * 0.28;
      const x = seen.x - LAMP / 2;
      const y = seen.y - LAMP / 2;
      lampEl.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      copperEl.style.transform = `translate3d(${-x}px, ${-y}px, 0)`;
      if (Math.abs(target.x - seen.x) + Math.abs(target.y - seen.y) > 0.4) lampRaf = requestAnimationFrame(moveLamp);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      target.x = e.clientX;
      target.y = e.clientY;
      if (!lampOn) {
        // Appear where the pointer is instead of flying in from the corner
        Object.assign(seen, target);
        lampOn = true;
        lampEl.style.opacity = "1";
      }
      if (!lampRaf) lampRaf = requestAnimationFrame(moveLamp);
    };
    const onLeave = () => {
      lampOn = false;
      lampEl.style.opacity = "0";
    };

    // New mask, new inks
    const observer = new MutationObserver(() => {
      inks = readInks();
      draw();
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    window.addEventListener("resize", resize);
    if (hasLamp) {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
    }
    resize();
    // Part names use the site's own face, which may arrive after first paint
    document.fonts?.ready.then(draw);

    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(lampRaf);
      observer.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  const landed = useRef(false);
  useEffect(() => {
    goTo.current(pathname, !landed.current);
    landed.current = true;
  }, [pathname]);

  return (
    <div className="board-field" aria-hidden>
      <canvas ref={base} />
      <div ref={lamp} hidden={!lampAllowed} className="board-lamp">
        <canvas ref={copper} />
      </div>
    </div>
  );
}
