import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Circuit } from "@/app/components/automation/Circuit";
import { RECIPES } from "@/lib/automation/catalog";

/** A ready-made automation, by its id in the catalog */
const recipe = (id: string) => (RECIPES.find((r) => r.id === id) ?? RECIPES[0]).draft;

const meta: Meta<typeof Circuit> = {
  title: "Component Library/Circuit",
  component: Circuit,
  args: { automation: RECIPES[0].draft, live: true, running: false },
  argTypes: {
    automation: { control: false, description: "Its trigger, checks and steps" },
    live: { control: "boolean", description: "Off: the trace goes dark" },
    running: { control: "boolean", description: "Current crosses it while it runs" },
  },
  parameters: {
    layout: "centered",
    source: { name: "Circuit", from: "@/app/components/automation/Circuit" },
    docs: {
      description: {
        component: "An automation drawn as the circuit it is: a chip for what sets it off, a pad for every check, and a chip for every step.",
      },
    },
  },
};
export default meta;
type Story = StoryObj<typeof Circuit>;

export const __namedExportsOrder = ["On", "Running", "SwitchedOff", "SeveralSteps"];

export const On: Story = {};
export const Running: Story = { args: { running: true } };
export const SwitchedOff: Story = { args: { live: false } };
export const SeveralSteps: Story = { args: { automation: recipe("bugs") } };
