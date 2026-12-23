import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import ParticleField from "@/app/components/effects/ParticleField";

const meta: Meta<typeof ParticleField> = {
  title: "Animation States/Particle Field",
  component: ParticleField,
  args: { density: 1, connectionDistance: 140, interactive: true },
  argTypes: {
    density: { control: { type: "range", min: 0.5, max: 3, step: 0.1 }, description: "More or fewer points" },
    connectionDistance: {
      control: { type: "range", min: 60, max: 240, step: 10 },
      description: "How far apart two points can be and still link, in pixels",
    },
    interactive: { control: "boolean", description: "Points drift toward the pointer" },
    className: { control: false, table: { disable: true } },
  },
  parameters: {
    layout: "fullscreen",
    source: { name: "ParticleField", from: "@/app/components/effects/ParticleField" },
    docs: {
      description: { component: "The particle background from the first version. It stops in a hidden tab and holds still under reduced motion." },
      story: { height: "420px" },
    } as object,
  },
  render: (args) => (
    <div className="relative h-dvh min-h-80 overflow-hidden">
      <ParticleField {...args} />
    </div>
  ),
};
export default meta;

export const Constellation: StoryObj<typeof ParticleField> = {};
