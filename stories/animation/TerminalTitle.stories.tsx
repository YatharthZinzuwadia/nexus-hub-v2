import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DecryptText } from "@/app/components/ui/kit";

/** The component plays once per title and session; trailing spaces, new per mount, make replay work. */
let plays = 0;

const meta: Meta<typeof DecryptText> = {
  title: "Animation States/Terminal Title",
  component: DecryptText,
  args: { text: "SYSTEM_MAP", duration: 420 },
  argTypes: {
    text: { control: "text", description: "The final title. Screen readers only ever get this" },
    duration: { control: { type: "range", min: 200, max: 2000, step: 20 }, description: "Milliseconds to settle" },
  },
  parameters: {
    layout: "centered",
    source: { name: "DecryptText", from: "@/app/components/ui/kit" },
    docs: { description: { component: "Screen titles resolve out of noise the first time you visit, then never again that session." } },
  },
  render: ({ text, duration }) => <Replayable key={`${text}-${duration}`} text={text} duration={duration} />,
};
export default meta;

function Replayable({ text, duration }: { text: string; duration?: number }) {
  // Lazy state: one new mark per mount, stable across re-renders
  const [mark] = useState(() => " ".repeat((plays = (plays % 40) + 1)));
  return (
    <h1 className="font-mono text-3xl font-medium tracking-tight text-ink sm:text-5xl">
      <DecryptText text={text + mark} duration={duration} />
    </h1>
  );
}

export const Decrypt: StoryObj<typeof DecryptText> = {};
