import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { TaskCard } from "@/app/components/screens/TaskManager";
import type { TaskPriority } from "@/lib/types/database";
import { sampleTask } from "../shared";

interface CardArgs {
  title: string;
  description: string;
  priority: TaskPriority;
  overdue: boolean;
  dragging: boolean;
  done: boolean;
  onEdit?: () => void;
  onMove?: (status: string) => void;
  onDelete?: () => void;
}

const noop = () => {};

const meta: Meta<CardArgs> = {
  title: "Component Library/Task Card",
  args: {
    title: sampleTask.title,
    description: sampleTask.description,
    priority: "high",
    overdue: false,
    dragging: false,
    done: false,
  },
  argTypes: {
    title: { control: "text", description: "What needs doing" },
    description: { control: "text", description: "Cut to two lines" },
    priority: { control: "select", options: ["low", "medium", "high", "urgent"], description: "Sets the first chip" },
    overdue: { control: "boolean", description: "Red border and date" },
    dragging: { control: "boolean", description: "How the card looks while it's being moved" },
    done: { control: "boolean", description: "Struck through and quiet" },
    onEdit: { action: "edit", description: "Click anywhere on the card" },
    onMove: { action: "move", description: "From the menu, for keyboards and phones" },
    onDelete: { action: "delete", description: "From the menu" },
  },
  parameters: {
    layout: "centered",
    source: { name: "TaskCard", from: "@/app/components/screens/TaskManager" },
    code: ({ overdue, dragging }: Record<string, unknown>) =>
      `<TaskCard\n  task={task}\n  overdue={${String(overdue)}}\n  dragging={${String(dragging)}}\n  onDragStart={start}\n  onDragEnd={end}\n  onEdit={edit}\n  onMove={move}\n  onDelete={remove}\n/>`,
    docs: { description: { component: "One task on the board. Drag it, click it to edit, or use the menu to move it." } },
  },
  render: ({ title, description, priority, overdue, dragging, done, onEdit, onMove, onDelete }) => (
    // The card positions its menu against the nearest positioned box, as on the board
    <ul className="relative w-80 max-w-full">
      <TaskCard
        task={{ ...sampleTask, title, description, priority, status: done ? "done" : "in-progress" }}
        overdue={overdue}
        dragging={dragging}
        onDragStart={noop}
        onDragEnd={noop}
        onEdit={() => onEdit?.()}
        onMove={(s) => onMove?.(s)}
        onDelete={() => onDelete?.()}
      />
    </ul>
  ),
};
export default meta;
type Story = StoryObj<CardArgs>;

export const __namedExportsOrder = ["Default", "Overdue", "Done"];

export const Default: Story = {};
export const Overdue: Story = { args: { overdue: true, priority: "urgent" } };
export const Done: Story = { args: { done: true, priority: "low" } };
