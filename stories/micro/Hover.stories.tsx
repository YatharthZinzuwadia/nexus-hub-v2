import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { FolderGit2 } from "lucide-react";
import { Magnetic } from "@/app/components/ui/Magnetic";
import { ProjectChip } from "@/app/components/ui/ProjectChip";
import { sampleProject, sampleTasks } from "../shared";

const meta: Meta = {
  title: "Micro-Interactions/Hover",
  parameters: {
    layout: "centered",
    docs: { description: { component: "What answers the pointer. Touch screens skip all of these, so nothing depends on them." } },
  },
};
export default meta;
type Story = StoryObj;

export const __namedExportsOrder = ["CopperEdge", "Lift", "PinPower", "Magnet"];

export const CopperEdge: Story = {
  parameters: {
    code: '<div className="panel spot">…</div>',
    docs: { description: { story: "The card's outline turns to bare copper near the pointer. Move across it slowly." } },
  },
  render: () => (
    <div className="panel spot grid h-44 w-80 max-w-full place-items-center p-6 text-center">
      <p className="text-[15px] text-ink-2">Move along my edge</p>
    </div>
  ),
};

export const Lift: Story = {
  parameters: {
    code: '<a href="/projects" className="card-link panel">…</a>',
    docs: { description: { story: "Cards that open something rise 2px, and settle back when pressed." } },
  },
  render: () => (
    <button type="button" className="card-link panel flex w-80 max-w-full items-center gap-4 p-5 text-left">
      <FolderGit2 className="h-5 w-5 shrink-0 text-signal" />
      <span>
        <span className="block text-[15px] font-medium text-ink">Projects</span>
        <span className="block text-[15px] text-ink-2">7 repos, 3 live</span>
      </span>
    </button>
  ),
};

export const PinPower: Story = {
  parameters: {
    code: '<button type="button">\n  <ProjectChip project={project} tasks={tasks} />\n</button>',
    docs: { description: { story: "Power runs round the chip from pin to pin. Point at a pin to read its task." } },
  },
  render: () => (
    <button type="button" className="group w-[340px] max-w-full text-left">
      <ProjectChip project={sampleProject} tasks={sampleTasks} />
    </button>
  ),
};

export const Magnet: Story = {
  parameters: {
    code: '<Magnetic>\n  <button className="btn btn-primary btn-lg">Begin_Tour()</button>\n</Magnetic>',
    docs: { description: { story: "Leans toward the pointer and springs home. For the one main button on a page." } },
  },
  render: () => (
    <Magnetic>
      <button type="button" className="btn btn-primary btn-lg font-mono">
        Begin_Tour()
      </button>
    </Magnetic>
  ),
};
