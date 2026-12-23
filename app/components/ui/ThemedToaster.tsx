"use client";

import { Toaster } from "sonner";
import { useThemeStore } from "@/lib/store/theme-store";

/** Sonner follows the mask. It only knows light and dark, so red counts as dark. */
export function ThemedToaster() {
  const mask = useThemeStore((s) => s.resolvedTheme);
  return (
    <Toaster
      position="bottom-right"
      theme={mask === "light" ? "light" : "dark"}
      closeButton
      offset={{ bottom: 24, right: 24 }}
      mobileOffset={{ bottom: "calc(var(--tabbar-h) + 12px + env(safe-area-inset-bottom))" }}
      toastOptions={{
        classNames: {
          toast: "!font-sans !text-[15px] !rounded-[3px] !border-line-strong !bg-surface-1 !text-ink !shadow-[var(--elevation-3)]",
          description: "!text-ink-2",
          closeButton: "!bg-surface-2 !border-line-strong !text-ink",
        },
      }}
    />
  );
}
