import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import FlowDiagram from "@/app/components/design/FlowDiagram";

const meta: Meta<typeof FlowDiagram> = {
  title: "User Flow Diagrams/Navigation",
  component: FlowDiagram,
  argTypes: {
    label: { control: false, description: "Read aloud as the diagram's name" },
    stages: { control: false, description: "Columns of screens, in order" },
  },
  parameters: {
    layout: "padded",
    source: { name: "FlowDiagram", from: "@/app/components/design/FlowDiagram" },
    code: '<FlowDiagram\n  label="First visit"\n  stages={[\n    [{ label: "Splash", detail: "/" }],\n    [{ label: "Welcome", detail: "/onboarding/welcome" }],\n  ]}\n/>',
    docs: { description: { component: "How people move through NexusHub, drawn from the routes the site really has." } },
  },
  render: (args) => (
    <div className="mx-auto grid min-h-[calc(100dvh-4rem)] max-w-6xl content-center">
      <FlowDiagram {...args} />
    </div>
  ),
};
export default meta;
type Story = StoryObj<typeof FlowDiagram>;

export const __namedExportsOrder = ["FirstVisit", "RouteGuard", "Workspace"];

export const FirstVisit: Story = {
  args: {
    label: "First visit",
    stages: [
      [{ label: "Splash", detail: "/" }],
      [{ label: "Welcome", detail: "…/welcome" }],
      [{ label: "What's inside", detail: "…/features" }],
      [
        { label: "Guest", detail: "no email" },
        { label: "Sign up", detail: "/signup" },
        { label: "Sign in", detail: "/login" },
      ],
      [{ label: "Dashboard", detail: "/dashboard", accent: true }],
    ],
  },
};

export const RouteGuard: Story = {
  args: {
    label: "Who can open what",
    stages: [
      [{ label: "Any page", detail: "a request" }],
      [{ label: "Session check", detail: "proxy.ts", accent: true }],
      [
        { label: "Signed out", detail: "wants a workspace page" },
        { label: "Allowed", detail: "session fits the page" },
        { label: "Signed in", detail: "wants the login page" },
      ],
    ],
  },
  parameters: {
    docs: {
      description: {
        story: "Signed-out visitors go to sign in, signed-in ones go to the dashboard, and everyone else gets the page they asked for.",
      },
    },
  },
};

export const Workspace: Story = {
  args: {
    label: "Workspace",
    stages: [
      [{ label: "Dashboard", detail: "system map, rail, ⌘K", accent: true }],
      [
        { label: "Files", detail: "/files" },
        { label: "Projects", detail: "/projects" },
        { label: "Tasks", detail: "/tasks" },
        { label: "Profile", detail: "/profile" },
      ],
    ],
  },
};
