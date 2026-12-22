import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Star } from "lucide-react";
import { CopyField } from "@/app/components/ui/ProjectDetailModal";

const meta: Meta = {
  title: "Micro-Interactions/Press and Focus",
  parameters: {
    layout: "centered",
    docs: { description: { component: "Small proof that a click or a key press landed." } },
  },
};
export default meta;
type Story = StoryObj;

export const __namedExportsOrder = ["Press", "Copy", "FocusRing"];

export const Press: Story = {
  parameters: {
    code: ".btn:active {\n  transform: scale(0.97);\n  transition: transform 160ms var(--ease-out);\n}",
    docs: { description: { story: "Hold the button down. It gives 3% and springs back." } },
  },
  render: () => (
    <button type="button" className="btn btn-primary btn-lg">
      <Star /> Hold me
    </button>
  ),
};

export const Copy: Story = {
  parameters: {
    code: '<CopyField label="Clone" value="git clone …" />',
    docs: { description: { story: "The icon turns into a check for a moment, right where you clicked." } },
  },
  render: () => (
    <div className="w-96 max-w-full">
      <CopyField label="Clone" value="git clone https://github.com/YatharthZinzuwadia/nexus-hub-v2.git" />
    </div>
  ),
};

export const FocusRing: Story = {
  parameters: {
    code: ":focus-visible {\n  outline: 2px solid var(--signal);\n  outline-offset: 2px;\n}",
    docs: { description: { story: "Press Tab to walk through. The ring only shows for keyboards." } },
  },
  render: () => (
    <div className="flex flex-wrap items-center justify-center gap-4">
      <button type="button" className="btn btn-secondary">
        First
      </button>
      <button type="button" className="btn btn-ghost">
        Second
      </button>
      <input className="field !w-40" aria-label="Third" placeholder="Third" />
    </div>
  ),
};
