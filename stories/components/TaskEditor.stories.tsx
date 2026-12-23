import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { TaskModal, type TaskFormData } from "@/app/components/ui/TaskModal";
import { Openable, overlayDocs } from "../openable";
import { sampleTask } from "../shared";

interface EditorArgs {
  mode: "create" | "edit";
  onSave?: (data: TaskFormData) => void;
}

const meta: Meta<EditorArgs> = {
  title: "Component Library/Task Editor",
  args: { mode: "create" },
  argTypes: {
    mode: { control: "inline-radio", options: ["create", "edit"], description: "Edit starts filled in" },
    onSave: { action: "save", description: "Gets the form. The editor closes when it resolves" },
  },
  parameters: {
    layout: "centered",
    source: { name: "TaskModal", from: "@/app/components/ui/TaskModal" },
    code: ({ mode }: Record<string, unknown>) =>
      `<TaskModal\n  mode="${String(mode)}"\n  task={${mode === "edit" ? "task" : "null"}}\n  isOpen={open}\n  onClose={close}\n  onSave={save}\n/>`,
    docs: { ...overlayDocs, description: { component: "Create or edit a task. Only the title is required." } },
  },
  render: ({ mode, onSave }) => (
    <Openable label={mode === "edit" ? "Edit task" : "New task"}>
      {(open, close) => (
        <TaskModal
          mode={mode}
          task={mode === "edit" ? sampleTask : null}
          isOpen={open}
          onClose={close}
          onSave={async (data) => onSave?.(data)}
        />
      )}
    </Openable>
  ),
};
export default meta;
type Story = StoryObj<EditorArgs>;

export const __namedExportsOrder = ["Create", "Edit"];

export const Create: Story = {};
export const Edit: Story = { args: { mode: "edit" } };
