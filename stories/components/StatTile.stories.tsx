import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { StatTile } from "@/app/components/ui/kit";
import { ICONS, iconArg } from "../shared";

const meta: Meta<typeof StatTile> = {
  title: "Component Library/Stat Tile",
  component: StatTile,
  args: { label: "Open tasks", value: "12", icon: "CheckSquare" as never, accent: false, loading: false },
  argTypes: {
    label: { control: "text", description: "Two words at most" },
    value: { control: "text", description: "The number, already formatted" },
    icon: iconArg("Turns red when the tile is hovered"),
    accent: { control: "boolean", description: "Red value. One per row at most" },
    loading: { control: "boolean", description: "Shows a placeholder of the same height" },
    hint: { control: false, table: { disable: true } },
  },
  parameters: {
    layout: "centered",
    source: { name: "StatTile", from: "@/app/components/ui/kit" },
    docs: { description: { component: "One number and what it counts. Used for every readout on the site." } },
  },
  render: (args) => (
    <div className="w-60">
      <StatTile {...args} />
    </div>
  ),
};
export default meta;
type Story = StoryObj<typeof StatTile>;

export const __namedExportsOrder = ["Default", "Accent", "Loading", "Row"];

export const Default: Story = {};
export const Accent: Story = { args: { accent: true, label: "Overdue", value: "3" } };
export const Loading: Story = { args: { loading: true } };

export const Row: Story = {
  argTypes: Object.fromEntries(["label", "value", "icon", "accent", "loading"].map((k) => [k, { control: false }])),
  parameters: {
    layout: "padded",
    code: '<section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">\n  <StatTile label="Open tasks" value={12} icon={CheckSquare} />\n  …\n</section>',
  },
  render: () => (
    <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" aria-label="Sample readouts">
      <StatTile label="Open tasks" value={12} icon={ICONS.CheckSquare} accent />
      <StatTile label="In progress" value={4} icon={ICONS.Activity} />
      <StatTile label="Live projects" value="3/7" icon={ICONS.FolderGit2} />
      <StatTile label="Storage" value="18.4 MB" icon={ICONS.HardDrive} />
    </section>
  ),
};
