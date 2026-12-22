import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Plus } from "lucide-react";
import { PageHeader } from "@/app/components/ui/kit";

const meta: Meta<typeof PageHeader> = {
  title: "Component Library/Page Header",
  component: PageHeader,
  args: { title: "PROJECT_REPOSITORY", path: "~/developer/projects" },
  argTypes: {
    title: { control: "text", description: "Terminal style, with underscores" },
    path: { control: "text", description: "Where you are" },
    actions: { control: false, description: "Buttons, moved under the title on phones" },
    children: { control: false, description: "A row below, for filters or search" },
  },
  parameters: {
    layout: "padded",
    source: { name: "PageHeader", from: "@/app/components/ui/kit" },
    docs: { description: { component: "Starts every screen, so the title and main action never move around." } },
  },
};
export default meta;
type Story = StoryObj<typeof PageHeader>;

export const __namedExportsOrder = ["Default", "WithActions"];

export const Default: Story = {};

export const WithActions: Story = {
  parameters: {
    code: ({ title, path }: Record<string, unknown>) =>
      `<PageHeader\n  title="${String(title)}"\n  path="${String(path)}"\n  actions={<button type="button" className="btn btn-primary"><Plus /> New</button>}\n/>`,
  },
  render: (args) => (
    <PageHeader
      {...args}
      actions={
        <button type="button" className="btn btn-primary">
          <Plus /> New
        </button>
      }
    />
  ),
};
