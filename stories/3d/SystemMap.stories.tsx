import dynamic from "next/dynamic";
import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { BoardModule } from "@/app/components/3d/MotherboardScene";

// three.js loads only when one of these stories is opened
const MotherboardScene = dynamic(() => import("@/app/components/3d/MotherboardScene"), {
  ssr: false,
  loading: () => <p className="grid h-full place-items-center bg-black font-mono text-xs text-white/60">Loading the board…</p>,
});

/** The dashboard's board: same modules, same places. */
const MODULES: BoardModule[] = [
  { id: "files", label: "File Storage", screen: "files", status: "online", position: { x: 15, y: 15 } },
  { id: "copilot", label: "AI Co-Pilot", screen: "copilot", status: "processing", position: { x: 50, y: 50 } },
  { id: "projects", label: "Projects Hub", screen: "projects", status: "online", position: { x: 85, y: 18 } },
  { id: "tasks", label: "Task Manager", screen: "tasks", status: "online", position: { x: 20, y: 45 } },
  { id: "analytics", label: "Analytics", screen: "analytics", status: "online", position: { x: 50, y: 12 } },
  { id: "automation", label: "Automation", screen: "agents", status: "online", position: { x: 80, y: 48 } },
  { id: "calendar", label: "Calendar", screen: "calendar", status: "online", position: { x: 25, y: 75 } },
  { id: "config", label: "System Config", screen: "config", status: "idle", position: { x: 75, y: 78 } },
];

/** Camera directions, inside the limits the orbit controls allow. */
const VIEWS = {
  isometric: [0, 35, 30],
  overhead: [0, 35, 21],
  corner: [13, 27, 28],
  low: [0, 16, 36],
} as const;

interface MapArgs {
  view: keyof typeof VIEWS;
  highlight: string;
  paused: boolean;
  onNavigate?: (screen: string) => void;
}

function Map({ view, highlight, paused, onNavigate }: MapArgs) {
  const [hovered, setHovered] = useState<string | null>(null);
  return (
    <div className="h-dvh min-h-80">
      <MotherboardScene
        modules={MODULES}
        view={VIEWS[view]}
        paused={paused}
        hoveredModule={hovered ?? (highlight === "none" ? null : highlight)}
        setHoveredModule={setHovered}
        onNavigate={(screen) => onNavigate?.(screen)}
      />
    </div>
  );
}

const meta: Meta<MapArgs> = {
  title: "3D Isometric Views/System Map",
  args: { view: "isometric", highlight: "none", paused: false },
  argTypes: {
    view: { control: "select", options: Object.keys(VIEWS), description: "Where the camera starts. Drag to orbit from there" },
    highlight: {
      control: "select",
      options: ["none", ...MODULES.map((m) => m.id)],
      description: "Lights a module and its cable, as hovering does",
    },
    paused: { control: "boolean", description: "Holds the orbit, fans and packets" },
    onNavigate: { action: "navigate", description: "Gets the screen behind the module you clicked" },
  },
  parameters: {
    layout: "fullscreen",
    source: { name: "MotherboardScene", from: "@/app/components/3d/MotherboardScene" },
    code: ({ paused }: Record<string, unknown>) =>
      `<MotherboardScene\n  modules={modules}\n  onNavigate={open}\n  hoveredModule={hovered}\n  setHoveredModule={setHovered}\n  paused={${String(paused)}}\n/>`,
    docs: {
      description: { component: "The dashboard's motherboard. Every chip is a screen, wired to the core. Click one to open it." },
      story: { inline: false, height: "560px" },
    },
  },
  render: (args) => <Map {...args} />,
};
export default meta;
type Story = StoryObj<MapArgs>;

export const __namedExportsOrder = ["Isometric", "Overhead", "Corner", "LowAngle", "Highlighted"];

export const Isometric: Story = {};
export const Overhead: Story = { args: { view: "overhead" } };
export const Corner: Story = { args: { view: "corner" } };
export const LowAngle: Story = { args: { view: "low" } };
export const Highlighted: Story = { args: { highlight: "projects" } };
