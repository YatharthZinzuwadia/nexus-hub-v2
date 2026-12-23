import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PRIORITY_STYLE } from "@/app/components/ui/kit";

interface ChipArgs {
  label: string;
}

const meta: Meta<ChipArgs> = {
  title: "Component Library/Chip",
  args: { label: "typescript" },
  argTypes: { label: { control: "text", description: "One or two words" } },
  parameters: {
    layout: "centered",
    code: ({ label }: Record<string, unknown>) => `<span className="chip">#${String(label)}</span>`,
    docs: { description: { component: "Small facts about a thing: its tags, priority or status." } },
  },
};
export default meta;
type Story = StoryObj<ChipArgs>;

export const __namedExportsOrder = ["Tag", "Priority", "StatusDot", "Key"];

export const Tag: Story = { render: ({ label }) => <span className="chip">#{label}</span> };

export const Priority: Story = {
  argTypes: { label: { control: false } },
  parameters: { code: "<span className={`chip ${PRIORITY_STYLE.urgent}`}>Urgent</span>" },
  render: () => (
    <div className="flex flex-wrap justify-center gap-2">
      {Object.entries(PRIORITY_STYLE).map(([level, style]) => (
        <span key={level} className={`chip capitalize ${style}`}>
          {level}
        </span>
      ))}
    </div>
  ),
};

export const StatusDot: Story = {
  argTypes: { label: { control: false } },
  parameters: { code: '<span className="status-dot bg-success" />' },
  render: () => (
    <ul className="space-y-3 font-mono text-[14.5px] text-ink-2">
      {[
        ["bg-success", "Live"],
        ["bg-warning", "In progress"],
        ["bg-signal", "Needs you"],
        ["bg-ink-3", "Archived"],
      ].map(([dot, label]) => (
        <li key={label} className="flex items-center gap-2.5">
          <span className={`status-dot ${dot}`} /> {label}
        </li>
      ))}
    </ul>
  ),
};

export const Key: Story = {
  args: { label: "⌘K" },
  parameters: { code: ({ label }: Record<string, unknown>) => `<kbd className="kbd">${String(label)}</kbd>` },
  render: ({ label }) => (
    <p className="text-[15px] text-ink-2">
      Press <kbd className="kbd">{label}</kbd> anywhere to search.
    </p>
  ),
};
