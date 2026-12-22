import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Dialog } from "@/app/components/ui/kit";
import { Openable, overlayDocs } from "../openable";

interface DialogArgs {
  title: string;
  description: string;
  size: "sm" | "md" | "lg" | "xl";
  onClose?: () => void;
}

const meta: Meta<DialogArgs> = {
  title: "Component Library/Dialog",
  args: { title: "Rename folder", description: "Links to files inside keep working.", size: "sm" },
  argTypes: {
    title: { control: "text", description: "What this dialog does" },
    description: { control: "text", description: "One line of context" },
    size: {
      control: "inline-radio",
      options: ["sm", "md", "lg", "xl"],
      description: "420, 560, 760 or 1040px wide",
      table: { defaultValue: { summary: "md" } },
    },
    onClose: { action: "close", description: "Escape, the backdrop, the X, or a swipe on phones" },
  },
  parameters: {
    layout: "centered",
    source: { name: "Dialog", from: "@/app/components/ui/kit" },
    code: ({ title, description, size }: Record<string, unknown>) =>
      `<Dialog\n  open={open}\n  onClose={close}\n  title="${String(title)}"\n  description="${String(description)}"\n  size="${String(size)}"\n  footer={<button type="button" className="btn btn-primary">Save</button>}\n>\n  …\n</Dialog>`,
    docs: {
      ...overlayDocs,
      description: { component: "Centered on a desktop, a sheet you can swipe away on a phone. Focus stays inside while it's open." },
    },
  },
  render: ({ title, description, size, onClose }) => (
    <Openable label="Open dialog">
      {(open, close) => {
        const dismiss = () => {
          close();
          onClose?.();
        };
        return (
          <Dialog
            open={open}
            onClose={dismiss}
            title={title}
            description={description}
            size={size}
            footer={
              <>
                <button type="button" className="btn btn-secondary" onClick={dismiss}>
                  Cancel
                </button>
                <button type="button" className="btn btn-primary" onClick={dismiss}>
                  Save
                </button>
              </>
            }
          >
            <label htmlFor="dialog-name" className="field-label">
              Folder name
            </label>
            <input id="dialog-name" className="field" defaultValue="Case study" data-autofocus />
          </Dialog>
        );
      }}
    </Openable>
  ),
};
export default meta;
type Story = StoryObj<DialogArgs>;

export const __namedExportsOrder = ["Small", "Large"];

export const Small: Story = {};
export const Large: Story = { args: { size: "lg", title: "Import projects", description: "Pick what to bring in." } };
