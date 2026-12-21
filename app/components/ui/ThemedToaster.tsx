"use client";

import { Toaster } from "sonner";
import { useThemeStore } from "@/lib/store/theme-store";

/** Sonner follows the app theme instead of being pinned to dark. */
export function ThemedToaster() {
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  return (
    <Toaster
      position="bottom-right"
      theme={resolvedTheme}
      closeButton
      offset={{ bottom: 24, right: 24 }}
      mobileOffset={{ bottom: "calc(var(--tabbar-h) + 12px + env(safe-area-inset-bottom))" }}
      toastOptions={{
        classNames: {
          toast: "!font-sans !rounded-[8px] !border-line !bg-surface-2 !text-ink",
          description: "!text-ink-2",
        },
      }}
    />
  );
}
