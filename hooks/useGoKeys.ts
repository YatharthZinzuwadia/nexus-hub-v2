"use client";

import { useEffect, useRef } from "react";
import { NAV_TARGETS } from "@/lib/agent/command";

const ARM_MS = 1000;

/**
 * "G then key" jumps, as in Linear and GitHub: press G, then D for Dashboard,
 * P Projects, T Tasks, F Files, A Agents, C Co-Pilot, U Profile, S Design.
 * Ignored while typing in a field or with a modifier held, so it never steals
 * a keystroke. Shortcuts are listed in the ⌘K bar and in the expanded rail.
 */
export function useGoKeys(navigate: (href: string) => void) {
  const nav = useRef(navigate);
  useEffect(() => {
    nav.current = navigate;
  }, [navigate]);

  useEffect(() => {
    let armedUntil = 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const key = e.key.toLowerCase();
      if (key === "g") {
        armedUntil = performance.now() + ARM_MS;
        return;
      }
      if (performance.now() > armedUntil) return;
      armedUntil = 0;
      const target = NAV_TARGETS.find((n) => n.go === key);
      if (!target) return;
      e.preventDefault();
      nav.current(target.href);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
