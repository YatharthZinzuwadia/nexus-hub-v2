"use client";

/**
 * PARTICLE FIELD — the signal-red constellation behind the public screens.
 *
 * Kept cheap on purpose:
 *  - particle count scales with screen area (capped), so a phone draws ~35
 *    and a 4K monitor ~110, instead of a fixed 300 (45k pair checks/frame)
 *  - one batched path for all links per frame, drawn at device pixel ratio
 *  - stops when the tab is hidden; a single still frame under reduced motion
 *  - pointer attraction only on devices that can hover
 */

import { useEffect, useRef } from "react";

interface ParticleFieldProps {
  /** Rough density multiplier (1 = default). Old callers passed a count. */
  density?: number;
  interactive?: boolean;
  connectionDistance?: number;
  className?: string;
}

interface P {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

export default function ParticleField({
  density = 1,
  interactive = true,
  connectionDistance = 140,
  className = "",
}: ParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    // Legacy callers passed absolute counts (40…300); treat >5 as "default"
    const mult = density > 5 ? 1 : density;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const mouse = { x: -9999, y: -9999 };
    let w = 0;
    let h = 0;
    let parts: P[] = [];
    let raf = 0;
    let color = "#ff3b30";

    const readColor = () => {
      const v = getComputedStyle(document.documentElement).getPropertyValue("--signal").trim();
      color = v || color;
    };

    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      w = rect?.width || window.innerWidth;
      h = rect?.height || window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(110, Math.max(28, (w * h) / 16000)) * mult);
      parts = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.35,
        r: Math.random() * 1.4 + 0.6,
      }));
      if (reduced) draw();
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      const maxD2 = connectionDistance * connectionDistance;

      // Links: bucket by alpha into 4 batches → 4 strokes instead of hundreds
      const buckets: number[][] = [[], [], [], []];
      for (let i = 0; i < parts.length; i++) {
        const a = parts[i];
        for (let j = i + 1; j < parts.length; j++) {
          const b = parts[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < maxD2) {
            const k = Math.min(3, Math.floor((d2 / maxD2) * 4));
            buckets[k].push(a.x, a.y, b.x, b.y);
          }
        }
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.7;
      buckets.forEach((seg, k) => {
        if (!seg.length) return;
        ctx.globalAlpha = 0.16 - k * 0.035;
        ctx.beginPath();
        for (let s = 0; s < seg.length; s += 4) {
          ctx.moveTo(seg[s], seg[s + 1]);
          ctx.lineTo(seg[s + 2], seg[s + 3]);
        }
        ctx.stroke();
      });

      // Dots in one path
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const p of parts) {
        ctx.moveTo(p.x + p.r, p.y);
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.globalAlpha = 1;
    };

    const step = () => {
      for (const p of parts) {
        if (interactive && canHover) {
          const dx = mouse.x - p.x;
          const dy = mouse.y - p.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 40000 && d2 > 1) {
            const d = Math.sqrt(d2);
            const f = ((200 - d) / 200) * 0.015;
            p.vx += (dx / d) * f;
            p.vy += (dy / d) * f;
          }
        }
        p.vx *= 0.99;
        p.vy *= 0.99;
        // Keep a little drift so the field never freezes
        if (Math.abs(p.vx) < 0.05) p.vx += (Math.random() - 0.5) * 0.02;
        if (Math.abs(p.vy) < 0.05) p.vy += (Math.random() - 0.5) * 0.02;
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;
      }
      draw();
      raf = requestAnimationFrame(step);
    };

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
    };
    const onVis = () => {
      cancelAnimationFrame(raf);
      if (document.visibilityState === "visible" && !reduced) raf = requestAnimationFrame(step);
    };

    readColor();
    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    const mo = new MutationObserver(readColor);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    if (interactive && canHover) window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("visibilitychange", onVis);
    if (!reduced) raf = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [density, interactive, connectionDistance]);

  return <canvas ref={canvasRef} aria-hidden className={`pointer-events-none absolute inset-0 ${className}`} />;
}
