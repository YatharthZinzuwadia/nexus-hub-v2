import type { CSSProperties } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const meta: Meta = {
  title: "Design Foundations/Shape and Depth",
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component: "Chips mark their first pin with a cut corner, so everything that holds content here does too. The cut grows with the object.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

export const __namedExportsOrder = ["CutCorner", "Surfaces", "Footprint"];

export const CutCorner: Story = {
  parameters: { code: '<div className="cut [--cut:18px]" />' },
  render: () => (
    <ul className="mx-auto grid max-w-3xl grid-cols-2 gap-6 sm:grid-cols-4">
      {[
        ["8px", "Fields, small buttons"],
        ["14px", "Buttons"],
        ["18px", "Panels and dialogs"],
        ["28px", "The red plate"],
      ].map(([cut, use]) => (
        <li key={cut}>
          <div className="cut aspect-square border-2 border-gold bg-surface-1" style={{ "--cut": cut } as CSSProperties} />
          <code className="mt-3 block text-[15px] text-ink">{cut}</code>
          <span className="block text-[15px] text-ink-2">{use}</span>
        </li>
      ))}
    </ul>
  ),
};

export const Surfaces: Story = {
  parameters: { code: '<div className="panel p-6">…</div>\n<section className="plate p-6">…</section>\n<div className="material p-6">…</div>' },
  render: () => (
    <div className="mx-auto grid max-w-4xl gap-5 sm:grid-cols-3">
      {[
        ["panel", "Holds content. A hairline that turns to copper near the pointer."],
        ["plate", "The one thing that matters on this page. Never two."],
        ["material", "Things that float: dialogs, menus and the command bar. Always solid."],
      ].map(([name, use]) => (
        <div key={name} className={`${name} ${name === "panel" ? "spot" : ""} ${name === "material" ? "cut" : ""} p-6`}>
          <code className="text-ink">.{name}</code>
          <p className="mt-2 text-ink-2">{use}</p>
        </div>
      ))}
    </div>
  ),
};

export const Footprint: Story = {
  parameters: { code: '<div className="footprint p-6">…</div>' },
  render: () => (
    <div className="footprint mx-auto grid min-h-52 max-w-md place-items-center p-6 text-center text-ink-2">The outline of a part that isn&apos;t there yet. Empty lists use it.</div>
  ),
};
