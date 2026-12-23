import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ProjectChip } from "@/app/components/ui/ProjectChip";
import { sampleProject, sampleTasks } from "../shared";

const meta: Meta<typeof ProjectChip> = {
  title: "Component Library/Project Chip",
  component: ProjectChip,
  args: { project: sampleProject, tasks: sampleTasks, size: "sm" },
  argTypes: {
    project: { control: false, description: "The project printed on the chip" },
    tasks: { control: false, description: "Its tasks, one pin each" },
    size: { control: "inline-radio", options: ["sm", "lg"], description: "lg is for the project on the red plate" },
  },
  parameters: {
    layout: "centered",
    source: { name: "ProjectChip", from: "@/app/components/ui/ProjectChip" },
    docs: {
      description: {
        component: "A project as a chip whose pins are its tasks: copper is open, bright is late, dim is done, an outline is free.",
      },
    },
  },
  render: (args) => (
    <div className={args.size === "lg" ? "w-[560px] max-w-full" : "w-[340px] max-w-full"}>
      <ProjectChip {...args} />
    </div>
  ),
};
export default meta;
type Story = StoryObj<typeof ProjectChip>;

export const __namedExportsOrder = ["Busy", "Finished", "NoTasks", "Large"];

export const Busy: Story = {};
export const Finished: Story = { args: { tasks: sampleTasks.map((t) => ({ ...t, status: "done" as const })) } };
export const NoTasks: Story = { args: { tasks: [] } };
export const Large: Story = { args: { size: "lg" } };
