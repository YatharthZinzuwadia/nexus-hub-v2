import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ConfirmDialog } from "@/app/components/ui/kit";
import { Openable, overlayDocs } from "../openable";

interface ConfirmArgs {
  title: string;
  body: string;
  confirmLabel: string;
  busy: boolean;
  onConfirm?: () => void;
}

const meta: Meta<ConfirmArgs> = {
  title: "Notification System/Confirm",
  args: {
    title: "Delete this project?",
    body: "Pulse and its links will be removed. Tasks linked to it stay on your board.",
    confirmLabel: "Delete",
    busy: false,
  },
  argTypes: {
    title: { control: "text", description: "Ask the question" },
    body: { control: "text", description: "Say what goes and what stays" },
    confirmLabel: { control: "text", description: "Repeat the verb from the title", table: { defaultValue: { summary: "Delete" } } },
    busy: { control: "boolean", description: "While the request is running" },
    onConfirm: { action: "confirm", description: "Runs once" },
  },
  parameters: {
    layout: "centered",
    source: { name: "ConfirmDialog", from: "@/app/components/ui/kit" },
    code: ({ title, confirmLabel, busy }: Record<string, unknown>) =>
      `<ConfirmDialog\n  open={open}\n  title="${String(title)}"\n  body="…"\n  confirmLabel="${String(confirmLabel)}"\n  busy={${String(busy)}}\n  onConfirm={remove}\n  onClose={close}\n/>`,
    docs: { ...overlayDocs, description: { component: "Asked before anything that can't be undone. The button repeats the verb, so nobody has to guess." } },
  },
  render: ({ onConfirm, ...args }) => (
    <Openable label="Delete project">
      {(open, close) => (
        <ConfirmDialog
          {...args}
          open={open}
          onClose={close}
          onConfirm={() => {
            onConfirm?.();
            close();
          }}
        />
      )}
    </Openable>
  ),
};
export default meta;

export const DeleteProject: StoryObj<ConfirmArgs> = {};
