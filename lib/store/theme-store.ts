import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * THEME STORE: the colour of the solder mask, saved in localStorage as
 * "nexus-theme" and applied as data-theme on <html> (ThemeProvider).
 *
 * "dark" is the black mask, "light" the white one. They keep those names
 * because the profile table in the database knows them.
 */

export type Mask = "dark" | "red" | "light";
export type Theme = Mask | "system";

/** Every mask the site ships in, in the order the switches show them. */
export const MASKS: { id: Mask; label: string }[] = [
  { id: "dark", label: "Black" },
  { id: "red", label: "Red" },
  { id: "light", label: "White" },
];

/** The DIP switches on the settings page. All on unless someone turns one off. */
export type BoardSwitch = "lamp" | "build" | "drift";

interface ThemeState {
  theme: Theme;
  /** The mask on screen, after resolving "system" */
  resolvedTheme: Mask;
  /** lamp: copper follows the pointer. build: agents assemble each screen. drift: the 3D board sways. */
  switches: Record<BoardSwitch, boolean>;
  /** The user pressed play although their computer asks for reduced motion */
  driftDespiteReduced: boolean;
  flip: (id: BoardSwitch) => void;
  /** Start or stop the 3D board. `reduced`: the computer asks for reduced motion right now */
  setDrift: (on: boolean, reduced: boolean) => void;
  setTheme: (theme: Theme) => void;
  setResolvedTheme: (theme: Mask) => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      theme: "dark",
      resolvedTheme: "dark",
      switches: { lamp: true, build: true, drift: true },
      driftDespiteReduced: false,
      flip: (id) => set((s) => ({ switches: { ...s.switches, [id]: !s.switches[id] } })),
      setDrift: (on, reduced) =>
        set((s) => ({
          switches: { ...s.switches, drift: on },
          // Starting it under reduced motion is an explicit yes; stopping it takes that back
          driftDespiteReduced: on && (reduced || s.driftDespiteReduced),
        })),
      setTheme: (theme) => set({ theme }),
      setResolvedTheme: (resolvedTheme) => set({ resolvedTheme }),
    }),
    { name: "nexus-theme" },
  ),
);
