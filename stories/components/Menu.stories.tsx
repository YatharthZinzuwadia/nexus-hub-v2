import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Edit3, ExternalLink, MoreHorizontal, Trash2 } from "lucide-react";
import { Menu } from "@/app/components/ui/kit";

interface MenuArgs {
  label: string;
  align: "start" | "end";
  onSelect?: (item: string) => void;
}

const meta: Meta<MenuArgs> = {
  title: "Component Library/Menu",
  args: { label: "Actions for Pulse", align: "end" },
  argTypes: {
    label: { control: "text", description: "Read aloud, since the trigger is only an icon" },
    align: {
      control: "inline-radio",
      options: ["start", "end"],
      description: "Which edge lines up with the trigger",
      table: { defaultValue: { summary: "end" } },
    },
    onSelect: { action: "select", description: "Each item has its own" },
  },
  parameters: {
    layout: "centered",
    source: { name: "Menu", from: "@/app/components/ui/kit" },
    code: ({ label, align }: Record<string, unknown>) =>
      `<Menu\n  label="${String(label)}"\n  align="${String(align)}"\n  trigger={<MoreHorizontal />}\n  items={[\n    { label: "Edit", icon: Edit3, onSelect: edit },\n    "divider",\n    { label: "Delete", icon: Trash2, onSelect: remove, danger: true },\n  ]}\n/>`,
    docs: {
      description: { component: "Row actions. Grows from its button, moves with the arrow keys and closes on Escape." },
    },
  },
  render: ({ label, align, onSelect }) => (
    // A row to act on, as in the project and file lists
    <div className="panel flex w-80 max-w-full items-center justify-between py-2 pl-4 pr-2">
      <span className="text-[15px] text-ink">Pulse</span>
      <Menu
      label={label}
      align={align}
      trigger={<MoreHorizontal />}
      items={[
        { label: "Edit", icon: Edit3, onSelect: () => onSelect?.("Edit") },
        { label: "Open live demo", icon: ExternalLink, onSelect: () => onSelect?.("Open live demo") },
        "divider",
        { label: "Delete", icon: Trash2, onSelect: () => onSelect?.("Delete"), danger: true },
      ]}
      />
    </div>
  ),
};
export default meta;

export const RowActions: StoryObj<MenuArgs> = {};
