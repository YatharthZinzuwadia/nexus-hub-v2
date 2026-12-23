"use client";

import { useEffect } from "react";
import { useThemeStore } from "@/lib/store/theme-store";

/**
 * Applies the chosen mask to <html data-theme>. "system" follows the device
 * (black in dark mode, white in light mode) and keeps following it.
 * The inline script in app/layout.tsx does the same before first paint.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { theme, setResolvedTheme, resolvedTheme } = useThemeStore();

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setResolvedTheme(theme === "system" ? (mediaQuery.matches ? "dark" : "light") : theme);
    update();
    mediaQuery.addEventListener("change", update);
    return () => mediaQuery.removeEventListener("change", update);
  }, [theme, setResolvedTheme]);

  useEffect(() => {
    const root = document.documentElement;
    if (root.getAttribute("data-theme") === resolvedTheme) return;
    // The class cross-fades colours for this one change only
    root.classList.add("theme-transition");
    root.setAttribute("data-theme", resolvedTheme);
    const timer = setTimeout(() => root.classList.remove("theme-transition"), 320);
    return () => clearTimeout(timer);
  }, [resolvedTheme]);

  return <>{children}</>;
}
