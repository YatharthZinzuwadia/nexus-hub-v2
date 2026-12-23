"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { arriveAt, travelTo } from "@/lib/board/map";

/**
 * Re-mounts on every navigation. The board behind pans to the new screen's
 * place (BoardField) and the content slides in from the same side.
 * Enter only: the next screen never waits for the last one to leave.
 */
export default function WorkspaceTemplate({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const pathname = usePathname();
  const [from] = useState(() => travelTo(pathname));
  useEffect(() => arriveAt(pathname), [pathname]);

  // The dashboard's stage is fixed to the window, and any transform on a parent
  // would shrink it to that parent, so that one only fades
  const offset = reduce || !from || pathname === "/dashboard" ? { x: 0, y: 0 } : { x: from.x * 36, y: from.y * 24 };
  return (
    <motion.div
      initial={from ? { opacity: 0, ...offset } : false}
      animate={{ opacity: 1, x: 0, y: 0 }}
      transition={{ duration: 0.38, ease: [0.23, 1, 0.32, 1] }}
    >
      {children}
    </motion.div>
  );
}
