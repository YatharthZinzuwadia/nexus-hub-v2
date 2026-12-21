import { create } from "zustand";

/** Global UI toggles that several components need (command bar). */
interface UIState {
  commandOpen: boolean;
  /** Optional text to pre-fill when opening (e.g. "new task ") */
  commandSeed: string;
  openCommand: (seed?: string) => void;
  closeCommand: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  commandOpen: false,
  commandSeed: "",
  openCommand: (seed = "") => set({ commandOpen: true, commandSeed: seed }),
  closeCommand: () => set({ commandOpen: false, commandSeed: "" }),
}));
