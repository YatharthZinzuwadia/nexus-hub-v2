import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const meta: Meta = {
  title: "Animation States/Loading",
  parameters: {
    layout: "centered",
    code: '<div className="skeleton h-5 w-1/2" />',
    docs: { description: { component: "A placeholder with the shape of what's coming, so nothing jumps when it lands." } },
  },
};
export default meta;

export const ProjectCard: StoryObj = {
  render: () => (
    <div className="panel w-80 max-w-full overflow-hidden" role="status" aria-label="Loading project">
      <div className="skeleton h-24 rounded-none" />
      <div className="space-y-2.5 p-5">
        <div className="skeleton h-5 w-1/2" />
        <div className="skeleton h-4 w-full" />
        <div className="skeleton h-4 w-3/4" />
      </div>
    </div>
  ),
};
