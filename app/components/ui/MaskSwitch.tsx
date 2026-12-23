"use client";

import { MASKS, useThemeStore, type Mask } from "@/lib/store/theme-store";

/** Fixed swatches: each shows its own mask, whichever one is on. */
const SWATCH: Record<Mask, string> = {
  dark: "oklch(0.155 0.006 35)",
  red: "oklch(0.44 0.168 27.5)",
  light: "oklch(0.95 0.004 95)",
};

/** Picks the solder mask: three little boards, the chosen one ringed in copper. */
export function MaskSwitch({ labels = false }: { labels?: boolean }) {
  const mask = useThemeStore((s) => s.resolvedTheme);
  const setTheme = useThemeStore((s) => s.setTheme);
  return (
    <div role="group" aria-label="Board colour" className={labels ? "grid grid-cols-3 gap-2" : "flex"}>
      {MASKS.map((m) => {
        const on = m.id === mask;
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => setTheme(m.id)}
            aria-pressed={on}
            aria-label={`${m.label} board`}
            title={labels ? undefined : `${m.label} board`}
            className={
              labels
                ? `flex h-12 items-center justify-center gap-2.5 rounded-[var(--radius-sm)] border text-[15px] font-semibold ${
                    on ? "border-gold text-ink" : "border-line-strong text-ink-2"
                  }`
                : "group grid h-9 w-[26px] place-items-center"
            }
          >
            <span
              className={`block rounded-[2px] outline-2 transition-transform ${labels ? "h-5 w-5" : "h-4 w-4 group-hover:scale-110"} ${
                on ? "outline-gold" : "outline-line-strong"
              }`}
              style={{ background: SWATCH[m.id], outlineStyle: "solid", outlineOffset: 1, outlineWidth: on ? 1.5 : 1 }}
            />
            {labels && m.label}
          </button>
        );
      })}
    </div>
  );
}
