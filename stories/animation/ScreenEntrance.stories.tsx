import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { motion } from "motion/react";
import { enter } from "@/app/components/ui/kit";

interface EntranceArgs {
  stagger: number;
}

const meta: Meta<EntranceArgs> = {
  title: "Animation States/Screen Entrance",
  args: { stagger: 0.05 },
  argTypes: {
    stagger: { control: { type: "range", min: 0, max: 0.2, step: 0.01 }, description: "Seconds between items" },
  },
  parameters: {
    layout: "centered",
    source: { name: "enter", from: "@/app/components/ui/kit" },
    code: ({ stagger }: Record<string, unknown>) => `<motion.li {...enter(index * ${String(stagger)})}>…</motion.li>`,
    docs: { description: { component: "How a screen first appears: an 8px rise and a fade, once. Use replay to see it again." } },
  },
  // Keyed on the stagger so moving the slider plays the entrance again
  render: ({ stagger }) => (
    <ul key={stagger} className="w-80 max-w-full space-y-2">
      {["Read the brief", "Build the first cut", "Test it on a phone", "Ship it"].map((label, i) => (
        <motion.li key={label} className="panel px-4 py-3 text-[15px] text-ink" {...enter(i * stagger)}>
          {label}
        </motion.li>
      ))}
    </ul>
  ),
};
export default meta;

export const Rise: StoryObj<EntranceArgs> = {};
