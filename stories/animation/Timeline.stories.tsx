import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { StepRow } from "@/app/components/screens/AgentsScreen";
import type { StepStatus } from "@/lib/agent/workflows";

interface TimelineArgs {
  status: StepStatus;
}

const meta: Meta<TimelineArgs> = {
  title: "Animation States/Timeline",
  args: { status: "running" },
  argTypes: {
    status: {
      control: "inline-radio",
      options: ["pending", "running", "done", "failed"],
      description: "State of the second step",
    },
  },
  parameters: {
    layout: "centered",
    source: { name: "StepRow", from: "@/app/components/screens/AgentsScreen" },
    code: ({ status }: Record<string, unknown>) =>
      `<StepRow\n  step={{ id: "deadlines", label: "Check due dates", tool: "analyze.deadlines", status: "${String(status)}" }}\n  last={false}\n/>`,
    docs: { description: { component: "Work in progress, one row per step. A pulse runs down the line from the step that's active." } },
  },
  render: ({ status }) => (
    <ol className="w-80 max-w-full">
      <StepRow step={{ id: "a", label: "Read every task on the board", tool: "tasks.list", status: "done", detail: "24 tasks", ms: 212 }} last={false} />
      <StepRow
        step={{
          id: "b",
          label: "Check due dates against today",
          tool: "analyze.deadlines",
          status,
          detail: status === "done" ? "3 overdue" : status === "failed" ? "couldn't read the board" : undefined,
        }}
        last={false}
      />
      <StepRow step={{ id: "c", label: "Draft fixes for review", tool: "plan.actions", status: "pending" }} last />
    </ol>
  ),
};
export default meta;

export const Steps: StoryObj<TimelineArgs> = {};
