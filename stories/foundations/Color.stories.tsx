import { useSyncExternalStore } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

/** Re-read token values when the theme attribute on <html> changes. */
const subscribeTheme = (onChange: () => void) => {
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => mo.disconnect();
};

/** The token as hex (plus opacity), which is what design tools want to paste. */
function readHex(token: string) {
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!ctx) return "";
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(token);
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  // Canvas stores see-through colours rounded; close enough for a label
  const hex = `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
  return a === 255 ? hex : `${hex} at ${Math.round((a / 255) * 100)}%`;
}

/** One token: a swatch, its CSS name, what it's for, and the live value. */
function Swatch({ token, use }: { token: string; use: string }) {
  const value = useSyncExternalStore(
    subscribeTheme,
    () => readHex(token),
    () => "",
  );
  return (
    <li className="flex items-center gap-4 border-b border-line py-3 last:border-0">
      <span
        className="h-11 w-11 shrink-0 rounded-[var(--radius-sm)] border border-line-strong sm:w-20"
        style={{ background: `var(${token})` }}
        aria-hidden
      />
      <span className="min-w-0 flex-1">
        <code className="block text-[15px] text-ink">{token}</code>
        <span className="block text-[15px] text-ink-2">{use}</span>
      </span>
      <code className="hidden shrink-0 text-[14.5px] text-ink-3 sm:block">{value}</code>
    </li>
  );
}

function Ramp({ tokens }: { tokens: [token: string, use: string][] }) {
  return (
    <ul className="mx-auto w-full max-w-2xl">
      {tokens.map(([token, use]) => (
        <Swatch key={token} token={token} use={use} />
      ))}
    </ul>
  );
}

const meta: Meta = {
  title: "Design Foundations/Color",
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component: "The board comes in black, red or white. Red says what matters, copper marks what you can touch. Switch the board colour above to see each value change.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

export const __namedExportsOrder = ["Surfaces", "InkAndLines", "Signal", "Copper", "Plate", "Status"];

export const Surfaces: Story = {
  parameters: { code: '<div className="bg-surface-1 hover:bg-surface-2" />' },
  render: () => (
    <Ramp
      tokens={[
        ["--surface-0", "The page itself"],
        ["--surface-1", "Cards and panels"],
        ["--surface-2", "Inputs, chips and hover"],
        ["--surface-3", "Pressed and selected"],
      ]}
    />
  ),
};

export const InkAndLines: Story = {
  parameters: { code: '<p className="border-b border-line text-ink-2" />' },
  render: () => (
    <Ramp
      tokens={[
        ["--ink-1", "Titles and values"],
        ["--ink-2", "Body text"],
        ["--ink-3", "Hints and metadata"],
        ["--line", "Hairlines between things"],
        ["--line-strong", "Hairlines that respond to hover"],
      ]}
    />
  ),
};

export const Signal: Story = {
  parameters: { code: '<span className="bg-signal-soft text-signal" />' },
  render: () => (
    <Ramp
      tokens={[
        ["--signal", "What matters now, and anything late"],
        ["--signal-fill", "Main buttons"],
        ["--signal-strong", "Hover on main buttons"],
        ["--signal-soft", "Tint behind selected items"],
        ["--signal-ink", "Text on red"],
      ]}
    />
  ),
};

export const Copper: Story = {
  parameters: { code: '<span className="pad" data-filled="true" />' },
  render: () => (
    <Ramp
      tokens={[
        ["--gold", "Contacts: pads, pins, the tab you're on"],
        ["--gold-deep", "Contacts at rest"],
        ["--trace", "The board behind every page"],
      ]}
    />
  ),
};

export const Plate: Story = {
  parameters: { code: '<section className="plate p-6">…</section>' },
  render: () => (
    <Ramp
      tokens={[
        ["--plate", "The one red plate on a page"],
        ["--plate-2", "Parts set into it"],
        ["--plate-ink", "Text on it"],
        ["--plate-ink-2", "Quieter text on it"],
      ]}
    />
  ),
};

export const Status: Story = {
  parameters: { code: '<span className="text-success" />' },
  render: () => (
    <Ramp
      tokens={[
        ["--success", "Done, online"],
        ["--warning", "Needs a look"],
        ["--info", "Neutral notices"],
      ]}
    />
  ),
};
