import { useRef } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Play } from "lucide-react";

const CURVES = [
  { token: "--ease-out", curve: "cubic-bezier(0.23, 1, 0.32, 1)", use: "Things arriving and leaving" },
  { token: "--ease-in-out", curve: "cubic-bezier(0.77, 0, 0.175, 1)", use: "Things already on screen that move" },
  { token: "--ease-drawer", curve: "cubic-bezier(0.32, 0.72, 0, 1)", use: "Sheets sliding up from the edge" },
];

/** Runs every curve over the same distance and time, so they can be compared. */
function Race({ duration }: { duration: number }) {
  const root = useRef<HTMLDivElement>(null);
  const play = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    root.current?.querySelectorAll<HTMLElement>("[data-curve]").forEach((el) => {
      el.getAnimations().forEach((a) => a.cancel());
      // The runner is as wide as its track, so 100% carries the dot end to end
      el.animate([{ transform: "translateX(0)" }, { transform: "translateX(calc(100% - 20px))" }], {
        duration,
        easing: el.dataset.curve,
        fill: "forwards",
      });
    });
  };
  return (
    <div ref={root} className="mx-auto max-w-2xl">
      <button type="button" className="btn btn-secondary" onClick={play}>
        <Play /> Run {duration}ms
      </button>
      <ul className="mt-8 space-y-8">
        {CURVES.map((c) => (
          <li key={c.token}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <code className="text-[15px] text-ink">{c.token}</code>
              <span className="text-[15px] text-ink-2">{c.use}</span>
            </div>
            <div className="mt-3 flex h-5 items-center rounded-full bg-surface-2">
              <div data-curve={c.curve} className="w-full">
                <span className="block h-5 w-5 rounded-full bg-signal" />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const meta: Meta<typeof Race> = {
  title: "Animation States/Easing",
  component: Race,
  args: { duration: 400 },
  argTypes: {
    duration: {
      control: { type: "range", min: 100, max: 2000, step: 50 },
      description: "The site uses 150 to 420ms. Slow it down to see the shape",
    },
  },
  parameters: {
    layout: "padded",
    code: ({ duration }: Record<string, unknown>) => `.panel {\n  transition: transform ${String(duration)}ms var(--ease-out);\n}`,
    docs: { description: { component: "Three curves cover every movement on the site. All of them start fast." } },
  },
};
export default meta;

export const Curves: StoryObj<typeof Race> = {};
