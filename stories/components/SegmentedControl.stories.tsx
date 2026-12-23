import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

interface SegmentedArgs {
  options: string;
  onChange?: (value: string) => void;
}

/** Holds the selection, as the project filters do. */
function Segmented({ options, onChange }: SegmentedArgs) {
  const list = options.split(",").map((s) => s.trim()).filter(Boolean);
  const [picked, setPicked] = useState(0);
  return (
    <div className="segmented" role="group" aria-label="Filter projects">
      {list.map((label, i) => (
        <button
          key={label}
          type="button"
          aria-pressed={i === picked}
          onClick={() => {
            setPicked(i);
            onChange?.(label);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

const meta: Meta<SegmentedArgs> = {
  title: "Component Library/Segmented Control",
  args: { options: "All, Live, In progress, Archived" },
  argTypes: {
    options: { control: "text", description: "Labels, separated by commas" },
    onChange: { action: "change", description: "Gets the label that was picked" },
  },
  parameters: {
    layout: "centered",
    code: `<div className="segmented" role="group" aria-label="Filter projects">\n  <button type="button" aria-pressed={true}>All</button>\n  <button type="button" aria-pressed={false}>Live</button>\n</div>`,
    docs: { description: { component: "Two to five choices where you want to see them all. Scrolls sideways when it runs out of room." } },
  },
  render: (args) => <Segmented {...args} />,
};
export default meta;

export const Filter: StoryObj<SegmentedArgs> = {};
