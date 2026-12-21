"use client";

import { useSyncExternalStore } from "react";

/**
 * Subscribe to a CSS media query. Returns `false` during SSR so the first
 * client paint matches the server, then updates on mount.
 */
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Phones: below Tailwind's `sm` breakpoint (640px). */
export const usePhone = () => useMediaQuery("(max-width: 639.98px)");

/** True when the primary pointer can't hover (touch screens). */
export const useCoarsePointer = () => useMediaQuery("(hover: none), (pointer: coarse)");

export const useReducedMotionPref = () => useMediaQuery("(prefers-reduced-motion: reduce)");

const noopSubscribe = () => () => {};

/** False on the server and during hydration, true afterwards. Use it for
 *  anything that depends on the clock or the browser (dates, greetings). */
export const useIsClient = () =>
  useSyncExternalStore(noopSubscribe, () => true, () => false);
