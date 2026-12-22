import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const meta: Meta = {
  title: "Design Foundations/Shape and Depth",
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component: "Corners stay sharp and grow with the object. Depth comes from hairlines first, tinted shadows second.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

export const __namedExportsOrder = ["Radius", "Panels", "Glass"];

export const Radius: Story = {
  parameters: { code: '<div className="rounded-[var(--radius-md)]" />' },
  render: () => (
    <ul className="mx-auto grid max-w-3xl grid-cols-2 gap-6 sm:grid-cols-4">
      {[
        ["--radius-xs", "3px", "Chips and keys"],
        ["--radius-sm", "5px", "Buttons and fields"],
        ["--radius-md", "8px", "Cards and panels"],
        ["--radius-lg", "12px", "Dialogs"],
      ].map(([token, px, use]) => (
        <li key={token}>
          {/* Only one corner is drawn, enlarged, so the difference is readable */}
          <div className="h-24 overflow-hidden rounded-[var(--radius-md)] bg-surface-1">
            <div
              className="ml-6 mt-6 h-40 w-80 border border-signal bg-signal-soft"
              style={{ borderRadius: `calc(var(${token}) * 3)` }}
            />
          </div>
          <code className="mt-3 block text-[13px] text-ink">{token}</code>
          <span className="block text-[13px] text-ink-2">
            {px}. {use}
          </span>
        </li>
      ))}
    </ul>
  ),
};

export const Panels: Story = {
  parameters: { code: '<div className="panel p-6">…</div>\n<div className="panel-raised p-6">…</div>' },
  render: () => (
    <div className="mx-auto grid max-w-3xl gap-5 sm:grid-cols-2">
      <div className="panel p-6">
        <code className="text-[13px] text-ink">.panel</code>
        <p className="mt-2 text-sm text-ink-2">The default surface. A hairline and a faint lit top edge.</p>
      </div>
      <div className="panel-raised p-6">
        <code className="text-[13px] text-ink">.panel-raised</code>
        <p className="mt-2 text-sm text-ink-2">For the one thing on a screen that should sit closer.</p>
      </div>
    </div>
  ),
};

export const Glass: Story = {
  parameters: { code: '<div className="material rounded-[var(--radius-lg)] p-6">…</div>' },
  render: () => (
    <div className="relative mx-auto grid min-h-72 max-w-3xl place-items-center overflow-hidden rounded-[var(--radius-md)] border border-line p-6">
      {/* Something with detail behind the glass, so the blur has work to do */}
      <div className="grid-pattern absolute inset-0" aria-hidden />
      <p className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center font-mono text-[15vw] font-semibold leading-none text-signal sm:text-8xl" aria-hidden>
        NEXUS
      </p>
      <div className="material max-w-xs rounded-[var(--radius-lg)] p-6">
        <code className="text-[13px] text-ink">.material</code>
        <p className="mt-2 text-sm text-ink-2">
          Smoked glass for things that float: dialogs, menus and the command bar.
        </p>
      </div>
    </div>
  ),
};
