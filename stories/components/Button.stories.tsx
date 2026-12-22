import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { LucideIcon } from "lucide-react";
import { iconArg } from "../shared";

interface ButtonArgs {
  label: string;
  variant: "primary" | "secondary" | "ghost" | "danger";
  size: "sm" | "md" | "lg";
  icon?: LucideIcon;
  disabled: boolean;
  onClick?: () => void;
}

/** The class string a button needs; medium is the default, so it adds nothing. */
const classes = (variant: string, size: string) => `btn btn-${variant}${size === "md" ? "" : ` btn-${size}`}`;

const meta: Meta<ButtonArgs> = {
  title: "Component Library/Button",
  args: { label: "Create project", variant: "primary", size: "md", disabled: false },
  argTypes: {
    label: { control: "text", description: "Name the action, not “OK”" },
    variant: {
      control: "select",
      options: ["primary", "secondary", "ghost", "danger"],
      description: "One primary per view",
      table: { defaultValue: { summary: "primary" } },
    },
    size: { control: "inline-radio", options: ["sm", "md", "lg"], description: "32, 40 or 48px tall" },
    icon: iconArg("Sits before the label"),
    disabled: { control: "boolean", description: "Blocks the action and dims the button" },
    onClick: { action: "click", description: "Runs on click, Enter or Space" },
  },
  parameters: {
    layout: "centered",
    code: ({ label, variant, size, icon, disabled }: Record<string, unknown>) => {
      const mark = icon && icon !== "none" ? `<${String(icon)} /> ` : "";
      return `<button type="button" className="${classes(String(variant), String(size))}"${disabled ? " disabled" : ""}>\n  ${mark}${String(label)}\n</button>`;
    },
    docs: { description: { component: "Four weights of the same button. They press in slightly when clicked." } },
  },
  render: ({ label, variant, size, icon: Icon, disabled, onClick }) => (
    <button type="button" className={classes(variant, size)} disabled={disabled} onClick={() => onClick?.()}>
      {Icon && <Icon />}
      {label}
    </button>
  ),
};
export default meta;
type Story = StoryObj<ButtonArgs>;

export const __namedExportsOrder = ["Primary", "Secondary", "Ghost", "Danger", "Disabled"];

export const Primary: Story = {};
export const Secondary: Story = { args: { variant: "secondary", label: "Cancel" } };
export const Ghost: Story = { args: { variant: "ghost", label: "Skip for now" } };
export const Danger: Story = { args: { variant: "danger", label: "Delete project" } };
export const Disabled: Story = { args: { disabled: true, label: "Saving…" } };
