"use client";

/**
 * TITLE TRACE: one live line from the current screen's contact in the rail to
 * that screen's title. It answers "where am I" without a breadcrumb, and it
 * is re-routed each time you move.
 *
 * It looks for [data-rail-active] and [data-trace-target], so any title can
 * be plugged in. Desktop only; phones have no rail to connect to.
 */

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const BEND = 9; // size of the 45 degree corners

export default function TitleTrace() {
  const pathname = usePathname();
  const line = useRef<SVGPathElement>(null);
  const via = useRef<SVGGElement>(null);

  useEffect(() => {
    const path = line.current;
    const ring = via.current;
    if (!path || !ring) return;
    let raf = 0;
    let lastD = "";

    /** Out of the contact, up or down the gutter, and across to the title. */
    const route = () => {
      raf = 0;
      const from = document.querySelector("[data-rail-active]")?.getBoundingClientRect();
      const to = document.querySelector("[data-trace-target]")?.getBoundingClientRect();
      const visible = Boolean(from?.width && to?.width);
      path.style.opacity = ring.style.opacity = visible ? "1" : "0";
      if (!from || !to || !visible) return false;
      const rail = document.querySelector("[data-rail]")!.getBoundingClientRect();
      const x0 = rail.left + 110;
      const y0 = from.top + from.height / 2;
      const x2 = to.left - 13;
      // Aim at the first line of a title that wraps
      const y2 = to.top + Math.min(to.height / 2, parseFloat(getComputedStyle(document.querySelector("[data-trace-target]")!).fontSize) * 0.62);
      const x1 = x0 + Math.max(BEND + 3, Math.min(20, (x2 - x0) / 2));
      const up = Math.sign(y2 - y0);
      const bend = Math.min(BEND, Math.abs(y2 - y0) / 2);
      const d = `M${x0} ${y0}H${x1 - bend}L${x1} ${y0 + bend * up}V${y2 - bend * up}L${x1 + bend} ${y2}H${x2 - 5}`;
      if (d !== lastD) {
        lastD = d;
        path.setAttribute("d", d);
        ring.setAttribute("transform", `translate(${x2} ${y2})`);
      }
      return true;
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(route);
    };

    // The title may arrive a moment after the route changes; draw when it does
    let tries = 0;
    let timer = 0;
    const start = () => {
      if (!route()) {
        if (tries++ < 20) timer = window.setTimeout(start, 80);
        return;
      }
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      path.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 460, easing: "cubic-bezier(0.77, 0, 0.175, 1)" });
      ring.animate([{ opacity: 0 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }], { duration: 520 });
    };
    start();

    // Content above the title can still settle after the first draw
    const settle = [300, 700, 1500].map((ms) => window.setTimeout(schedule, ms));
    const ro = new ResizeObserver(schedule);
    ro.observe(document.body);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      settle.forEach(window.clearTimeout);
      ro.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [pathname]);

  return (
    <svg className="pointer-events-none fixed inset-0 z-[35] hidden h-full w-full md:block" fill="none" aria-hidden>
      <path ref={line} pathLength={1} strokeDasharray="1" stroke="var(--signal)" strokeWidth={1.5} strokeLinejoin="round" />
      <g ref={via} style={{ opacity: 0 }}>
        <circle r={3.25} fill="var(--surface-0)" stroke="var(--gold)" strokeWidth={1.5} />
      </g>
    </svg>
  );
}
