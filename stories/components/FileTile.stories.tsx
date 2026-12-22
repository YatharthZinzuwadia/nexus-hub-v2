import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Download, Trash2 } from "lucide-react";
import { GridItem } from "@/app/components/screens/FilesManager";
import { sampleFile } from "../shared";

interface TileArgs {
  name: string;
  folder: boolean;
  onOpen?: () => void;
}

const meta: Meta<TileArgs> = {
  title: "Component Library/File Tile",
  args: { name: sampleFile.name, folder: false },
  argTypes: {
    name: { control: "text", description: "Cut with an ellipsis when it's too long" },
    folder: { control: "boolean", description: "Folders get the red tint and hide their size" },
    onOpen: { action: "open", description: "Opens the folder or the file's details" },
  },
  parameters: {
    layout: "centered",
    source: { name: "GridItem", from: "@/app/components/screens/FilesManager" },
    code: "<GridItem file={file} onOpen={open} menu={items} />",
    docs: { description: { component: "A file or folder in the grid. The icon follows the file type." } },
  },
  render: ({ name, folder, onOpen }) => (
    <ul className="w-56">
      <GridItem
        file={{
          ...sampleFile,
          name,
          type: folder ? "folder" : "file",
          // Only images are recognised by MIME type here; the rest go by extension
          mime_type: !folder && /\.(png|jpe?g|gif|webp)$/i.test(name) ? "image/png" : null,
          extension: folder ? null : (name.split(".").pop() ?? null),
        }}
        onOpen={() => onOpen?.()}
        menu={[
          { label: "Download", icon: Download, onSelect: () => {}, disabled: folder },
          "divider",
          { label: "Delete", icon: Trash2, onSelect: () => {}, danger: true },
        ]}
      />
    </ul>
  ),
};
export default meta;
type Story = StoryObj<TileArgs>;

export const __namedExportsOrder = ["File", "Folder"];

export const File: Story = {};
export const Folder: Story = { args: { folder: true, name: "Case study" } };
