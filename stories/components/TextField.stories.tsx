import type { Meta, StoryObj } from "@storybook/nextjs-vite";

interface FieldArgs {
  label: string;
  placeholder: string;
  error: string;
  disabled: boolean;
}

const meta: Meta<FieldArgs> = {
  title: "Component Library/Text Field",
  args: { label: "Title", placeholder: "Ship the demo video", error: "", disabled: false },
  argTypes: {
    label: { control: "text", description: "Always visible, never only a placeholder" },
    placeholder: { control: "text", description: "An example answer" },
    error: { control: "text", description: "What's wrong and how to fix it" },
    disabled: { control: "boolean", description: "Blocks editing" },
  },
  parameters: {
    layout: "centered",
    code: ({ label, placeholder, error, disabled }: Record<string, unknown>) =>
      [
        `<label htmlFor="title" className="field-label">${String(label)}</label>`,
        `<input id="title" className="field" placeholder="${String(placeholder)}"${error ? " aria-invalid" : ""}${disabled ? " disabled" : ""} />`,
        error && `<p className="mt-1.5 text-[14.5px] text-signal">${String(error)}</p>`,
      ]
        .filter(Boolean)
        .join("\n"),
    docs: { description: { component: "Label above, message below, and a red ring on focus." } },
  },
  render: ({ label, placeholder, error, disabled }) => (
    <div className="w-80 max-w-full">
      <label htmlFor="story-field" className="field-label">
        {label}
      </label>
      <input
        id="story-field"
        className="field disabled:opacity-50"
        placeholder={placeholder}
        disabled={disabled}
        aria-invalid={!!error}
        aria-describedby={error ? "story-field-error" : undefined}
      />
      {error && (
        <p id="story-field-error" className="mt-1.5 text-[14.5px] text-signal">
          {error}
        </p>
      )}
    </div>
  ),
};
export default meta;
type Story = StoryObj<FieldArgs>;

export const __namedExportsOrder = ["Text", "WithError", "Multiline", "Select"];

export const Text: Story = {};
export const WithError: Story = { args: { error: "Give the task a title." } };

export const Multiline: Story = {
  args: { label: "Notes", placeholder: "Context, links, acceptance criteria…" },
  argTypes: { error: { control: false }, disabled: { control: false } },
  parameters: {
    code: ({ label, placeholder }: Record<string, unknown>) =>
      `<label htmlFor="notes" className="field-label">${String(label)}</label>\n<textarea id="notes" className="field" rows={4} placeholder="${String(placeholder)}" />`,
  },
  render: ({ label, placeholder }) => (
    <div className="w-80 max-w-full">
      <label htmlFor="story-notes" className="field-label">
        {label}
      </label>
      <textarea id="story-notes" className="field" rows={4} placeholder={placeholder} />
    </div>
  ),
};

export const Select: Story = {
  args: { label: "Status" },
  argTypes: { error: { control: false }, disabled: { control: false }, placeholder: { control: false } },
  parameters: {
    code: ({ label }: Record<string, unknown>) =>
      `<label htmlFor="status" className="field-label">${String(label)}</label>\n<select id="status" className="field">\n  <option>To do</option>\n  …\n</select>`,
  },
  render: ({ label }) => (
    <div className="w-80 max-w-full">
      <label htmlFor="story-status" className="field-label">
        {label}
      </label>
      <select id="story-status" className="field" defaultValue="In progress">
        {["To do", "In progress", "Review", "Done"].map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
    </div>
  ),
};
