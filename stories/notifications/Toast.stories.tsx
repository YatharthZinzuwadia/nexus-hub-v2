import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

interface ToastArgs {
  message: string;
  description: string;
}

/** Fires once by itself so there's something to see, then on every click. */
function ToastButton({ show }: { show: () => void }) {
  const first = useRef(show);
  useEffect(() => {
    // Cancelled if the story unmounts at once, so strict mode doesn't show two
    const t = window.setTimeout(() => first.current(), 200);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <button type="button" className="btn btn-secondary" onClick={show}>
      Show toast
    </button>
  );
}

const meta: Meta<ToastArgs> = {
  title: "Notification System/Toast",
  args: { message: "Project saved", description: "" },
  argTypes: {
    message: { control: "text", description: "What just happened, in the past tense" },
    description: { control: "text", description: "Only if there's something to add" },
  },
  parameters: {
    layout: "centered",
    code: ({ message }: Record<string, unknown>) => `import { toast } from "sonner";\n\ntoast.success("${String(message)}");`,
    docs: { description: { component: "Confirms something that already happened, then leaves." } },
  },
  render: ({ message, description }) => (
    <ToastButton show={() => toast.success(message, { description: description || undefined })} />
  ),
};
export default meta;
type Story = StoryObj<ToastArgs>;

export const __namedExportsOrder = ["Success", "Failure", "Undo", "Progress"];

export const Success: Story = {};

export const Failure: Story = {
  args: { message: "Couldn't delete the project.", description: "It's back in your list. Try again in a moment." },
  parameters: { code: ({ message }: Record<string, unknown>) => `toast.error("${String(message)}");` },
  render: ({ message, description }) => (
    <ToastButton show={() => toast.error(message, { description: description || undefined })} />
  ),
};

export const Undo: Story = {
  args: { message: "Task moved to Done" },
  argTypes: { description: { control: false } },
  parameters: {
    code: ({ message }: Record<string, unknown>) => `toast("${String(message)}", {\n  action: { label: "Undo", onClick: undo },\n});`,
  },
  render: ({ message }) => (
    <ToastButton
      show={() => toast(message, { action: { label: "Undo", onClick: () => toast.success("Moved back") } })}
    />
  ),
};

export const Progress: Story = {
  args: { message: "Uploaded cover.png" },
  argTypes: { description: { control: false } },
  parameters: {
    code: ({ message }: Record<string, unknown>) =>
      `toast.promise(upload(file), {\n  loading: "Uploading…",\n  success: "${String(message)}",\n  error: "Couldn't upload the file.",\n});`,
  },
  render: ({ message }) => (
    <ToastButton
      show={() =>
        toast.promise(new Promise((done) => setTimeout(done, 1400)), {
          loading: "Uploading…",
          success: message,
          error: "Couldn't upload the file.",
        })
      }
    />
  ),
};
