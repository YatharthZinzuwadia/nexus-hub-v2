import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ProjectCover } from "@/app/components/ui/ProjectCover";
import { sampleProject } from "../shared";

interface CoverArgs {
  title: string;
}

const meta: Meta<CoverArgs> = {
  title: "Component Library/Project Cover",
  args: { title: "Pulse" },
  argTypes: { title: { control: "text", description: "The board is drawn from this, so each project gets its own" } },
  parameters: {
    layout: "centered",
    source: { name: "ProjectCover", from: "@/app/components/ui/ProjectCover" },
    code: "<ProjectCover project={project} />",
    docs: {
      description: { component: "A circuit board etched for each project that has no image. Hover it to power the trace." },
    },
  },
  render: ({ title }) => (
    <div className="group h-40 w-[400px] max-w-full overflow-hidden rounded-[var(--radius-md)] border border-line">
      <ProjectCover project={{ ...sampleProject, title }} />
    </div>
  ),
};
export default meta;
type Story = StoryObj<CoverArgs>;

export const __namedExportsOrder = ["Single", "Variety"];

export const Single: Story = {};
export const Variety: Story = {
  argTypes: { title: { control: false } },
  parameters: { layout: "padded" },
  render: () => (
    <ul className="mx-auto grid max-w-4xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {["Pulse", "Nexus Hub", "Ledger", "Field Notes", "Orbit", "Tiny Queue"].map((title) => (
        <li key={title} className="group h-28 overflow-hidden rounded-[var(--radius-md)] border border-line">
          <ProjectCover project={{ ...sampleProject, id: title, title }} />
        </li>
      ))}
    </ul>
  ),
};
