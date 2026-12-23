import { TraceText } from "@/app/components/ui/TraceText";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

/** A type style shown at its real size, with the class that produces it. */
function Specimen({ name, className, sample }: { name: string; className: string; sample: string }) {
  return (
    <div className="border-b border-line py-5 last:border-0">
      <p className={className}>{sample}</p>
      <p className="mt-2 font-mono text-[14.5px] text-ink-3">{name}</p>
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
        component: "NexusHub Trace is our own face, drawn like traces on a board: straight lines, 45 degree turns, square ends. It is for capitals only: screen names, the logo, printed labels. Archivo carries everything a person would say or read.",
      },
    },
  },
};
export default meta;
type Story = StoryObj<TypeArgs>;

export const __namedExportsOrder = ["Trace", "Reading", "Weights"];

export const Trace: Story = {
  parameters: { code: ({ sample }: { sample: string }) => `<h1 className="display">\n  <Headline draw>${sample}</Headline>\n</h1>` },
  render: ({ sample }) => (
    <div className="mx-auto max-w-3xl">
      <Specimen name=".display" className="display text-ink" sample={sample} />
      <Specimen name=".title" className="title text-ink" sample={sample} />
      <Specimen name=".head text-[19px]" className="head text-[19px] text-ink" sample={sample} />
      <Specimen name="font-trace text-[23px]" className="font-trace text-[23px] text-ink" sample="PROJECT_REPOSITORY 0123456789" />
      <Specimen name="font-trace" className="break-words font-trace text-[clamp(26px,5vw,40px)] leading-snug text-ink" sample="ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789 & ? ! # @ + =" />
    </div>
  ),
};

export const Reading: Story = {
  parameters: { code: ({ sample }: { sample: string }) => `<p className="text-ink-2">${sample}</p>` },
  render: ({ sample }) => (
    <div className="mx-auto max-w-3xl">
      <Specimen name="text-[19px]" className="text-[19px] leading-relaxed text-ink" sample={sample} />
      <Specimen name="font-semibold" className="font-semibold text-ink" sample={sample} />
      <Specimen name="text-ink-2" className="text-ink-2" sample={sample} />
      <Specimen name="text-[15px]" className="text-[15px] text-ink-2" sample={sample} />
      <Specimen name="font-mono" className="font-mono text-[15px] text-ink-2" sample="Begin_Tour() 0O 1lI" />
    </div>
  ),
};

/** The same strokes at any width: the title is drawn as lines, not set as text. */
export const Weights: Story = {
  parameters: { code: "<TraceText weight={84} draw>NEXUSHUB</TraceText>" },
  render: () => (
    <div className="mx-auto grid max-w-3xl gap-8 text-[clamp(38px,9vw,84px)] leading-none text-ink">
      {[34, 62, 92].map((w, i) => (
        <TraceText key={w} weight={w} draw delay={i * 200} signalFrom={5}>
          NEXUSHUB
        </TraceText>
      ))}
    </div>
  ),
};
