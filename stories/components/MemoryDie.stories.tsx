import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import MemoryDie from "@/app/components/board/MemoryDie";
import { formatBytes } from "@/app/components/screens/FilesManager";
import { sampleFile } from "../shared";

const MB = 1024 * 1024;
const files = (
  [
    ["demo-take-02.mp4", 31.8],
    ["board-render.png", 14.8],
    ["keynote.pdf", 9.2],
    ["cover.psd", 7.4],
    ["schema.sql", 0.03],
    ["notes.md", 0.01],
  ] as const
).map(([name, mb]) => ({ ...sampleFile, id: name, name, size_bytes: mb * MB }));

const meta: Meta<typeof MemoryDie> = {
  title: "Component Library/Memory Die",
  component: MemoryDie,
  args: { files, format: formatBytes, onOpen: () => {} },
  argTypes: {
    files: { control: false, description: "Two or more files with a size" },
    format: { control: false, description: "Turns bytes into words" },
    onOpen: { action: "open", description: "A cell was pressed" },
  },
  parameters: {
    layout: "padded",
    source: { name: "MemoryDie", from: "@/app/components/board/MemoryDie" },
    docs: { description: { component: "What takes up the space, as cells on a memory chip. The smallest cells are drawn larger so they stay readable." } },
  },
};
export default meta;

export const Default: StoryObj<typeof MemoryDie> = {};
