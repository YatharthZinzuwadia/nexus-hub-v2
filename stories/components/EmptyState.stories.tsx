import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Plus } from "lucide-react";
import { EmptyState } from "@/app/components/ui/kit";
import { iconArg } from "../shared";

const meta: Meta<typeof EmptyState> = {
  title: "Component Library/Empty State",
  component: EmptyState,
  args: {
    icon: "FolderGit2" as never,
    title: "No projects yet",
    body: "Add the first thing you've built. A repo link and a live demo make it count.",
  },
  argTypes: {
    icon: { ...iconArg("The thing that's missing"), options: ["CheckSquare", "FolderGit2", "FolderOpen", "Search"] },
    title: { control: "text", description: "Say what's empty" },
    body: { control: "text", description: "Say how to fill it" },
    action: { control: false, description: "The button that fills it" },
  },
  parameters: {
    layout: "padded",
    source: { name: "EmptyState", from: "@/app/components/ui/kit" },
    docs: { description: { component: "Shown in place of a list with nothing in it. Always points to the next step." } },
  },
};
export default meta;
type Story = StoryObj<typeof EmptyState>;

export const __namedExportsOrder = ["WithAction", "NoResults"];

export const WithAction: Story = {
  render: (args) => (
    <EmptyState
      {...args}
      action={
        <button type="button" className="btn btn-primary">
          <Plus /> New project
        </button>
      }
    />
  ),
};
export const NoResults: Story = {
  args: { icon: "Search" as never, title: "Nothing in this filter", body: "Try another filter." },
};
