"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";

/**
 * Screens receive `onNavigate("tasks")` style callbacks (legacy API).
 * This hook turns a screen id into a client-side route push so every
 * workspace page doesn't re-implement the same handler.
 */
export function useScreenNavigate() {
  const router = useRouter();
  return useCallback(
    (screen: string) => router.push(screen.startsWith("/") ? screen : `/${screen}`),
    [router],
  );
}
