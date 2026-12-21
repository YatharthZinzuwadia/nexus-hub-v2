"use client";

import { motion, useReducedMotion } from "motion/react";

/**
 * Re-mounts on every navigation, so each screen gets one short entrance.
 * Enter only (no exit/"wait"): the next screen never waits for the last one.
 */
export default function WorkspaceTemplate({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
    >
      {children}
    </motion.div>
  );
}
