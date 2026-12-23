import { useSyncExternalStore } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { StatTile } from "@/app/components/ui/kit";
import { ICONS } from "../shared";

const STEPS: [name: string, from: number, change: string][] = [
  ["base", 0, "One column, tab bar at the bottom"],
  ["sm", 640, "Dialogs stop being sheets"],
  ["md", 768, "The side rail replaces the tab bar"],
  ["lg", 1024, "Four readouts in a row"],
  ["xl", 1280, "Three project columns"],
  ["3xl", 1920, "Four project columns"],
];

const subscribeResize = (onChange: () => void) => {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
};

/** The breakpoint table, with the range you're in lit up. */
function WidthReadout() {
  const width = useSyncExternalStore(subscribeResize, () => window.innerWidth, () => 0);
  const current = STEPS.findLastIndex(([, from]) => width >= from);
  return (
    <div className="mx-auto max-w-2xl">
      <p className="font-mono text-4xl tabular-nums tracking-tight text-ink sm:text-5xl">{width}px</p>
      <ol className="mt-6">
        {STEPS.map(([name, from, change], i) => (
          <li
            key={name}
            aria-current={i === current ? "true" : undefined}
            className={`grid grid-cols-[3.5rem_4.5rem_1fr] items-baseline gap-2 rounded-[var(--radius-sm)] px-3 py-2.5 text-[13px] ${
              i === current ? "bg-signal-soft text-ink" : "text-ink-2"
            }`}
          >
            <code className={i === current ? "text-signal" : ""}>{name}</code>
            <span className="font-mono tabular-nums">{from}px</span>
            <span>{change}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const meta: Meta = {
  title: "Responsive Design/Breakpoints",
  parameters: {
    layout: "padded",
    docs: { description: { component: "Drag the edge of the canvas to change its width. These respond the way the real screens do." } },
  },
};
export default meta;
type Story = StoryObj;

export const __namedExportsOrder = ["Ruler", "ReadoutGrid", "ProjectGrid"];

export const Ruler: Story = {
  parameters: { code: '<div className="grid sm:grid-cols-2 xl:grid-cols-3" />' },
  render: () => <WidthReadout />,
};

export const ReadoutGrid: Story = {
  parameters: { code: '<section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">…</section>' },
  render: () => (
    <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" aria-label="Sample readouts">
      <StatTile label="Open tasks" value={12} icon={ICONS.CheckSquare} />
      <StatTile label="In progress" value={4} icon={ICONS.Activity} />
      <StatTile label="Live projects" value="3/7" icon={ICONS.FolderGit2} />
      <StatTile label="Storage" value="18.4 MB" icon={ICONS.HardDrive} />
    </section>
  ),
};

export const ProjectGrid: Story = {
  parameters: { code: '<ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 3xl:grid-cols-4">…</ul>' },
  render: () => (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 3xl:grid-cols-4">
      {[
        ["Pulse", "Uptime checks for side projects."],
        ["Ledger", "Split a bill without the spreadsheet."],
        ["Field Notes", "Voice memos, transcribed and tagged."],
        ["Orbit", "A calendar for people in three time zones."],
        ["Tiny Queue", "Background jobs in one file."],
        ["Nexus Hub", "The workspace you're looking at."],
      ].map(([t, pitch]) => (
        <li key={t} className="panel p-5">
          <p className="font-mono text-[17px] font-medium text-ink">{t}</p>
          <p className="mt-1.5 text-sm text-ink-2">{pitch}</p>
        </li>
      ))}
    </ul>
  ),
};
