import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { FolderGit2 } from "lucide-react";
import { ProjectCover } from "@/app/components/ui/ProjectCover";
import { sampleProject } from "../shared";

const meta: Meta = {
  title: "Micro-Interactions/Hover",
  parameters: {
    layout: "centered",
    docs: { description: { component: "What answers the pointer. Touch screens skip all of these, so nothing depends on them." } },
  },
};
export default meta;
type Story = StoryObj;

export const __namedExportsOrder = ["EdgeGlow", "Lift", "LiveTrace"];

export const EdgeGlow: Story = {
  parameters: {
    code: '<div className="panel spot">…</div>',
    docs: { description: { story: "A red light follows the pointer around the card's edge. Move across it slowly." } },
  },
  render: () => (
    <div className="panel spot grid h-44 w-80 max-w-full place-items-center p-6 text-center">
      <p className="text-sm text-ink-2">Move along my edge</p>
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
        <span className="block text-sm font-medium text-ink">Projects</span>
        <span className="block text-[13px] text-ink-2">7 repos, 3 live</span>
      </span>
    </button>
  ),
};

export const LiveTrace: Story = {
  parameters: {
    code: '<div className="group">\n  <ProjectCover project={project} />\n</div>',
    docs: { description: { story: "Power runs from the edge of the board to the chip, then its light comes on." } },
  },
  render: () => (
    <div className="group h-40 w-[400px] max-w-full overflow-hidden rounded-[var(--radius-md)] border border-line">
      <ProjectCover project={sampleProject} />
    </div>
  ),
};
