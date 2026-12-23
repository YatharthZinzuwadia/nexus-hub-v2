import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import LayerStack, { LAYERS } from "@/app/components/onboarding/LayerStack";

const meta: Meta<typeof LayerStack> = {
  title: "3D Isometric Views/Layer Stack",
  component: LayerStack,
  args: { open: true, picked: null },
  argTypes: {
    open: { control: "boolean", description: "Pulls the board apart" },
    picked: { control: "select", options: ["none", ...LAYERS], mapping: { none: null }, description: "The layer being talked about" },
    onPick: { action: "pick", description: "A layer was pressed" },
    className: { control: false, table: { disable: true } },
  },
  parameters: {
    layout: "centered",
    source: { name: "LayerStack", from: "@/app/components/onboarding/LayerStack" },
    docs: { description: { component: "The site as a four-layer board, used in the welcome tour. CSS 3D only, no WebGL." } },
  },
  render: (args) => (
    <div className="w-[520px] max-w-full">
      <LayerStack {...args} />
    </div>
  ),
};
export default meta;
type Story = StoryObj<typeof LayerStack>;

export const __namedExportsOrder = ["Exploded", "Assembled"];
export const Exploded: Story = {};
export const Assembled: Story = { args: { open: false } };
