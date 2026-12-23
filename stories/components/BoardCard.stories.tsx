import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { BoardCard } from "@/app/components/ui/BoardCard";

const meta: Meta<typeof BoardCard> = {
  title: "Component Library/Board Card",
  component: BoardCard,
  args: {
    name: "Ada Lovelace",
    handle: "ada",
    role: "Analyst and programmer",
    location: "London",
    skills: ["TypeScript", "React", "Three.js", "Postgres", "Go", "Figma"],
    photo: <span className="grid h-full w-full place-items-center">AL</span>,
  },
  argTypes: {
    name: { control: "text", description: "Long names step down in size" },
    handle: { control: "text", description: "Without the @" },
    role: { control: "text", description: "One line" },
    location: { control: "text", description: "City or country" },
    skills: { control: false, description: "Wired up as contacts: six on a wide card, three on a phone" },
    photo: { control: false, description: "What sits in the socket" },
  },
  parameters: {
    layout: "centered",
    source: { name: "BoardCard", from: "@/app/components/ui/BoardCard" },
    docs: { description: { component: "A profile as a circuit board business card. Lean it with the pointer to catch the gold." } },
  },
  render: (args) => (
    <div className="w-[640px] max-w-full">
      <BoardCard {...args} />
    </div>
  ),
};
export default meta;

export const Default: StoryObj<typeof BoardCard> = {};
