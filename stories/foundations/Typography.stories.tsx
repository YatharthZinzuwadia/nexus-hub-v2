import type { Meta, StoryObj } from "@storybook/nextjs-vite";

/** A type style shown at its real size, with the class that produces it. */
function Specimen({ name, className, sample }: { name: string; className: string; sample: string }) {
  return (
    <div className="border-b border-line py-5 last:border-0">
      <p className={className}>{sample}</p>
      <p className="mt-2 font-mono text-xs text-ink-3">{name}</p>
    </div>
  );
}

interface TypeArgs {
  sample: string;
}

const meta: Meta<TypeArgs> = {
  title: "Design Foundations/Typography",
  args: { sample: "Ship the thing you said you would" },
  argTypes: { sample: { control: "text", description: "Text to set in every style" } },
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component: "Geist is for reading and controls. IBM Plex Mono is the terminal voice: titles, labels and data.",
      },
    },
  },
};
export default meta;
type Story = StoryObj<TypeArgs>;

export const __namedExportsOrder = ["Reading", "Terminal"];

export const Reading: Story = {
  parameters: { code: ({ sample }: { sample: string }) => `<h1 className="display text-ink">${sample}</h1>` },
  render: ({ sample }) => (
    <div className="mx-auto max-w-3xl">
      <Specimen name=".display" className="display text-ink" sample={sample} />
      <Specimen name=".title" className="title text-ink" sample={sample} />
      <Specimen name="text-lg font-semibold" className="text-lg font-semibold text-ink" sample={sample} />
      <Specimen name="text-[15px] text-ink-2" className="text-[15px] leading-relaxed text-ink-2" sample={sample} />
      <Specimen name="text-xs text-ink-3" className="text-xs text-ink-3" sample={sample} />
    </div>
  ),
};

export const Terminal: Story = {
  args: { sample: "SYSTEM_MAP 0123456789" },
  parameters: { code: ({ sample }: { sample: string }) => `<h2 className="font-mono text-2xl">${sample}</h2>` },
  render: ({ sample }) => (
    <div className="mx-auto max-w-3xl">
      <Specimen name="font-mono text-2xl font-medium" className="font-mono text-2xl font-medium tracking-tight text-ink" sample={sample} />
      <Specimen name="font-mono text-[22px] tabular-nums" className="font-mono text-[22px] tabular-nums tracking-tight text-ink" sample={sample} />
      <Specimen name="font-mono text-xs" className="font-mono text-xs text-ink-2" sample={sample} />
      <Specimen name=".eyebrow" className="eyebrow" sample={sample} />
    </div>
  ),
};
