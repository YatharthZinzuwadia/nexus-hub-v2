import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { StepRow } from "@/app/components/automation/StepRow";
import type { StepStatus } from "@/lib/automation/types";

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
    source: { name: "StepRow", from: "@/app/components/automation/StepRow" },
    code: ({ status }: Record<string, unknown>) =>
      `<StepRow\n  step={{ label: "Check due dates", status: "${String(status)}" }}\n  last={false}\n/>`,
    docs: { description: { component: "Work in progress, one row per step. A pulse runs down the line from the step that's active." } },
  },
  render: ({ status }) => (
    <ol className="w-80 max-w-full">
      <StepRow step={{ label: "Read every task on the board", status: "done", detail: "24 tasks" }} last={false} />
      <StepRow
        step={{
          label: "Check due dates against today",
          status,
          detail: status === "done" ? "3 overdue" : status === "failed" ? "couldn't read the board" : undefined,
        }}
        last={false}
      />
      <StepRow step={{ label: "Draft fixes for review", status: "pending" }} last />
    </ol>
  ),
};
export default meta;

export const Steps: StoryObj<TimelineArgs> = {};
