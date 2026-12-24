"use client";

import { useThemeStore } from "@/lib/store/theme-store";
import { useReducedMotionPref } from "./useMediaQuery";

/**
 * Whether the 3D board moves by itself, and the one switch for it.
 *
 * It holds still when its switch is off, or when the computer asks for less
 * motion. That request is only the default: pressing play here is a clearer
 * wish, so it wins and is remembered.
 */
export function useBoardMotion() {
  const reduced = useReducedMotionPref();
  const on = useThemeStore((s) => s.switches.drift);
  const despite = useThemeStore((s) => s.driftDespiteReduced);
  const setDrift = useThemeStore((s) => s.setDrift);
  const moving = on && (!reduced || despite);
  return {
    moving,
    /** Still because of the computer's setting, not the board's own switch */
    heldBySystem: on && !moving,
    toggle: () => setDrift(!moving, reduced),
  };
}
